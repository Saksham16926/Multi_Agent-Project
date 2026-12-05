from agents import build_reader_agent, build_search_agent, writer_chain, critic_chain
from langchain_core.output_parsers import StrOutputParser


def _extract_web_search_results(messages):
    tool_messages = [
        message
        for message in messages
        if getattr(message, "type", None) == "tool"
        and getattr(message, "name", None) == "web_search"
    ]

    if not tool_messages:
        raise RuntimeError("Search agent did not return any web_search results.")

    failed_messages = [
        message
        for message in tool_messages
        if getattr(message, "status", "success") == "error"
    ]
    if failed_messages:
        raise RuntimeError(f"web_search failed: {failed_messages[-1].content}")

    return "\n\n".join(message.content for message in tool_messages)


def run_research_pipeline(topic : str)->dict:
    state = {}

    print("\n"+" ="*50)
    print("step 1 - search agent is working ...")
    print("="*50)

    search_agent = build_search_agent()
    search_result = search_agent.invoke({
        "messages" : [("user", f"Find recent, reliable and detailed information about: {topic}")]
    })

    state["search_results"] = _extract_web_search_results(search_result["messages"])
    print("\n search result ",state['search_results'])

    print("\n"+" ="*50)
    print("step 2 - Reader agent is scraping top resources ...")
    print("="*50)

    reader_agent = build_reader_agent()
    reader_result = reader_agent.invoke({
        "messages": [("user",
            f"Based on the following search results about '{topic}', "
            f"pick the most relevant URL and scrape it for deeper content.\n\n"
            f"Search Results:\n{state['search_results']}"
        )]
    })

    state['scraped_content'] = reader_result['messages'][-1].content

    print("\nscraped content: \n", state['scraped_content'])

    print("\n"+" ="*50)
    print("step 3 - Writer is drafting the report ...")
    print("="*50)

    research_combined = (
        f"SEARCH RESULTS : \n {state['search_results']} \n\n"
        f"DETAILED SCRAPED CONTENT : \n {state['scraped_content']}"
    )

    state["report"] = writer_chain.invoke({
        "topic" : topic,
        "research" : research_combined
    })

    print("\n Final Report\n",state['report'])

    #critic report

    print("\n"+" ="*50)
    print("step 4 - critic is reviewing the report ")
    print("="*50)

    state["feedback"] = critic_chain.invoke({
        "report":state['report']
    })

    print("\n critic report \n", state['feedback'])

    return state



if __name__ == "__main__":
    topic = input("\n Enter a research topic : ")
    run_research_pipeline(topic)