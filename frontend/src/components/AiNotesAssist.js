import { useState } from "react";
import "./AiNotesAssist.css";

// Free-text -> structured visit fields, backed by a locally-run Ollama model
// (backend/services/visitNotesAI.js). Dumb on purpose: it doesn't know which
// portal it's in or what the form fields are called - the caller passes its
// own API function and decides how to merge the result into its own form
// state via onApply. Nothing is saved here; the clinician still reviews and
// hits the form's own Save button.
export default function AiNotesAssist({ structureVisitNotes, onApply, placeholder }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null); // { fieldsFound } from the last successful call

  async function handleStructure() {
    if (!text.trim() || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await structureVisitNotes(text.trim());
      onApply(res.data);
      setResult(res.data);
    } catch (err) {
      setError(err?.response?.data?.message || "AI assist is unavailable right now. Is Ollama running?");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="ai-assist">
      <div className="ai-assist__head">
        <span className="ai-assist__badge">AI Assist &middot; local</span>
        <span className="ai-assist__hint">Type what you observed - it'll fill blank fields below for you to check before saving.</span>
      </div>
      <textarea
        className="ai-assist__textarea"
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder || "e.g. BP 140/95, weight 68kg. Reports headache. Gave TT2 and a net. Review in 2 weeks."}
        disabled={loading}
      />
      {error && <p className="ai-assist__error">{error}</p>}
      {result && !error && (
        <p className="ai-assist__success">
          {result.fieldsFound > 0
            ? `Filled ${result.fieldsFound} field${result.fieldsFound === 1 ? "" : "s"} below from your note - please review before saving.`
            : "Didn't recognize any structured fields in that note - nothing below was changed."}
        </p>
      )}
      <button type="button" className="ai-assist__btn" onClick={handleStructure} disabled={loading || !text.trim()}>
        {loading ? "Reading note..." : "Structure with AI"}
      </button>
    </div>
  );
}
