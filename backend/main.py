import os
from typing import List, Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()
from pipeline import run_research_pipeline

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

class Turn(BaseModel):
    role: str
    content: str

class Query(BaseModel):
    query: str
    history: Optional[List[Turn]] = []

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/api/run")
def run(body: Query):
    try:
        state = run_research_pipeline(body.query)
    except Exception as e:
        # Shows up in the chat as an error message
        raise HTTPException(status_code=500, detail=str(e))

    result = (
        f"{state['report']}\n\n"
        f"---\n\n"
        f"### Critic's review\n\n"
        f"{state['feedback']}"
    )
    return {"result": result}