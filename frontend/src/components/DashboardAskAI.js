import { useEffect, useRef, useState } from "react";
import { askDashboardAI } from "../services/api";
import "./DashboardAskAI.css";

const SUGGESTIONS = [
  "How many mothers are urgent right now?",
  "Who is overdue for a visit?",
  "How many mothers are due this month?",
];

// Floating natural-language Q&A widget over the dashboard's own data
// (backend/services/dashboardAI.js), answered by a locally-run Ollama model
// so nothing leaves the facility's own server. Every number the model can
// state is pre-computed server-side before the model ever sees the
// question - it only phrases the answer, it doesn't count anything itself.
export default function DashboardAskAI() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState([]); // [{ question, answer?, error? }]
  const [loading, setLoading] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [history, loading]);

  async function ask(preset) {
    const text = (preset ?? question).trim();
    if (!text || loading) return;
    setQuestion("");
    setLoading(true);
    setHistory((h) => [...h, { question: text }]);
    try {
      const res = await askDashboardAI(text);
      setHistory((h) => h.map((item, i) => (i === h.length - 1 ? { ...item, answer: res.data.answer } : item)));
    } catch (err) {
      const msg = err?.response?.data?.message || "AI assist is unavailable right now. Is Ollama running?";
      setHistory((h) => h.map((item, i) => (i === h.length - 1 ? { ...item, error: msg } : item)));
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="dai-fab" onClick={() => setOpen(true)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        Ask AI
      </button>
    );
  }

  return (
    <div className="dai-panel">
      <div className="dai-panel__head">
        <span>Ask about your dashboard</span>
        <button type="button" className="dai-panel__close" onClick={() => setOpen(false)} aria-label="Close">
          &times;
        </button>
      </div>

      <div className="dai-panel__body" ref={listRef}>
        {history.length === 0 && (
          <div className="dai-empty">
            <p>Ask a question about your mothers - answered from this facility's own data, running locally.</p>
            <div className="dai-suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="dai-chip" onClick={() => ask(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {history.map((item, i) => (
          <div key={i} className="dai-turn">
            <p className="dai-q">{item.question}</p>
            {item.error ? (
              <p className="dai-a dai-a--error">{item.error}</p>
            ) : item.answer ? (
              <p className="dai-a">{item.answer}</p>
            ) : (
              <p className="dai-a dai-a--loading">Thinking...</p>
            )}
          </div>
        ))}
      </div>

      <form className="dai-panel__form" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a question..."
          disabled={loading}
        />
        <button type="submit" disabled={loading || !question.trim()}>Ask</button>
      </form>
    </div>
  );
}
