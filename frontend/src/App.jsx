import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";
const STORE_KEY = "multi-agent-chats-v1";

const SUGGESTIONS = [
  "Latest breakthroughs in quantum computing",
  "Impact of AI on healthcare in 2026",
  "State of electric vehicles in India",
];

const uid = () => Math.random().toString(36).slice(2, 10);
const newChat = () => ({ id: uid(), title: "New chat", messages: [] });

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {}
  return [newChat()];
}

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="icon-btn"
      title="Copy"
      onClick={() => {
        navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function Message({ m }) {
  const isUser = m.role === "user";
  return (
    <div className={`msg ${isUser ? "user" : "bot"}`}>
      {!isUser && <div className="avatar" aria-hidden>AI</div>}
      <div className="bubble-wrap">
        <div className={`bubble ${m.error ? "error" : ""}`}>
          {isUser ? (
            <p>{m.content}</p>
          ) : (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
          )}
        </div>
        {!isUser && !m.error && <CopyButton text={m.content} />}
      </div>
    </div>
  );
}

export default function App() {
  const [chats, setChats] = useState(loadChats);
  const [activeId, setActiveId] = useState(() => loadChats()[0].id);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const abortRef = useRef(null);
  const endRef = useRef(null);
  const taRef = useRef(null);

  const active = useMemo(
    () => chats.find((c) => c.id === activeId) || chats[0],
    [chats, activeId]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(chats));
    } catch {}
  }, [chats]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active.messages.length, loading]);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [input]);

  const patchChat = (id, fn) =>
    setChats((cs) => cs.map((c) => (c.id === id ? fn(c) : c)));

  const startNew = () => {
    if (active.messages.length === 0) return setSidebarOpen(false);
    const c = newChat();
    setChats((cs) => [c, ...cs]);
    setActiveId(c.id);
    setSidebarOpen(false);
  };

  const removeChat = (id) => {
    setChats((cs) => {
      const rest = cs.filter((c) => c.id !== id);
      if (rest.length === 0) {
        const c = newChat();
        setActiveId(c.id);
        return [c];
      }
      if (id === activeId) setActiveId(rest[0].id);
      return rest;
    });
  };

  const send = async (text) => {
    const query = (text ?? input).trim();
    if (!query || loading) return;
    const chatId = active.id;
    const history = active.messages
      .filter((m) => !m.error)
      .map(({ role, content }) => ({ role, content }));

    patchChat(chatId, (c) => ({
      ...c,
      title: c.messages.length === 0 ? query.slice(0, 40) : c.title,
      messages: [...c.messages, { id: uid(), role: "user", content: query }],
    }));
    setInput("");
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(`${API}/api/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, history }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Server error (${res.status})`);
      const data = await res.json();
      patchChat(chatId, (c) => ({
        ...c,
        messages: [
          ...c.messages,
          { id: uid(), role: "assistant", content: String(data.result) },
        ],
      }));
    } catch (e) {
      if (e.name === "AbortError") {
        patchChat(chatId, (c) => ({
          ...c,
          messages: [
            ...c.messages,
            { id: uid(), role: "assistant", content: "Stopped.", error: true },
          ],
        }));
      } else {
        patchChat(chatId, (c) => ({
          ...c,
          messages: [
            ...c.messages,
            {
              id: uid(),
              role: "assistant",
              error: true,
              content: `Could not reach the agents: ${e.message}. Check that the backend is running at ${API}.`,
            },
          ],
        }));
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const empty = active.messages.length === 0;

  return (
    <div className="app">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <button className="new-chat" onClick={startNew}>
          + New chat
        </button>
        <nav className="history" aria-label="Chat history">
          {chats.map((c) => (
            <div
              key={c.id}
              className={`history-item ${c.id === active.id ? "active" : ""}`}
            >
              <button
                className="history-title"
                onClick={() => {
                  setActiveId(c.id);
                  setSidebarOpen(false);
                }}
              >
                {c.title}
              </button>
              <button
                className="history-del"
                aria-label={`Delete ${c.title}`}
                onClick={() => removeChat(c.id)}
              >
                ×
              </button>
            </div>
          ))}
        </nav>
      </aside>
      {sidebarOpen && (
        <div className="scrim" onClick={() => setSidebarOpen(false)} />
      )}

      <main className="main">
        <header className="topbar">
          <button
            className="menu-btn"
            aria-label="Open chat list"
            onClick={() => setSidebarOpen(true)}
          >
            ☰
          </button>
          <span className="brand">Multi-Agent Assistant</span>
        </header>

        <div className="scroll">
          {empty ? (
            <div className="empty">
              <h1>What can the agents help with?</h1>
              <div className="chips">
                {SUGGESTIONS.map((s) => (
                  <button key={s} className="chip" onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="thread">
              {active.messages.map((m) => (
                <Message key={m.id} m={m} />
              ))}
              {loading && (
                <div className="msg bot">
                  <div className="avatar" aria-hidden>AI</div>
                  <div className="bubble-wrap">
                    <div className="bubble thinking" role="status">
                      <span className="dot" />
                      <span className="dot" />
                      <span className="dot" />
                      <span className="sr">Agents are working</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <div className="composer-wrap">
          <div className="composer">
            <textarea
              ref={taRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Message the agents"
              aria-label="Message"
            />
            {loading ? (
              <button
                className="send stop"
                onClick={() => abortRef.current?.abort()}
                aria-label="Stop"
              >
                ■
              </button>
            ) : (
              <button
                className="send"
                onClick={() => send()}
                disabled={!input.trim()}
                aria-label="Send"
              >
                ↑
              </button>
            )}
          </div>
          <p className="hint">Enter to send, Shift+Enter for a new line</p>
        </div>
      </main>
    </div>
  );
}
