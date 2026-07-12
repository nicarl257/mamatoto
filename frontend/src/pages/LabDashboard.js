import { useEffect, useState } from "react";
import { getPendingOrders, getCompletedOrders, fulfillOrder } from "../services/api_labscientist";
import { LAB_TEST_CATALOG, LAB_STATUSES, evaluateLabResult } from "../data/labTests";
import "../components/StaffDashboard.css";
import "../components/MotherDetails.css";
import "../components/ClinicianDetails.css";
import "../components/Laboratory.css";

export default function LabDashboard() {
  const [pending, setPending]     = useState([]);
  const [completed, setCompleted] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState("");
  const [fulfilling, setFulfilling]     = useState(null);
  const [isFulfilling, setIsFulfilling] = useState(false);
  const [fulfillError, setFulfillError] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([getPendingOrders(), getCompletedOrders()])
      .then(([pRes, cRes]) => {
        if (!mounted) return;
        setPending(pRes.data || []);
        setCompleted(cRes.data || []);
      })
      .catch((err) => { if (mounted) setError(err?.response?.data?.message || "Unable to load lab orders."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  async function handleFulfill(payload) {
    setIsFulfilling(true);
    setFulfillError("");
    try {
      const id = fulfilling._id || fulfilling.id;
      const res = await fulfillOrder(id, payload);
      setPending((prev) => prev.filter((o) => (o._id || o.id) !== id));
      setCompleted((prev) => [{ ...res.data, mother: fulfilling.mother, orderedBy: fulfilling.orderedBy }, ...prev]);
      setFulfilling(null);
    } catch (err) {
      setFulfillError(err?.response?.data?.message || "Unable to save results.");
    } finally {
      setIsFulfilling(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading lab orders...</p>
      </div>
    );
  }

  return (
    <div className="sd">
      <div className="sd-header">
        <div>
          <h1>Pending Lab Orders</h1>
          <p>{pending.length} {pending.length === 1 ? "order" : "orders"} awaiting results</p>
        </div>
      </div>

      {error && <p style={{ color: "#C0392B", fontSize: 13.5 }}>{error}</p>}

      <div className="sd-card">
        {pending.length === 0 ? (
          <p className="cd-empty" style={{ textAlign: "center", padding: "40px 20px" }}>
            No pending lab orders right now.
          </p>
        ) : (
          <div className="lab-pending-list" style={{ padding: "18px 20px" }}>
            {pending.map((v) => (
              <div key={v._id || v.id} className="lab-pending-row">
                <div className="lab-pending-row__info">
                  <div className="sd-name-cell">
                    <span className="sd-avatar">{(v.mother?.name || "?").slice(0, 1).toUpperCase()}</span>
                    <div>
                      <div>{v.mother?.name || "Unknown mother"}</div>
                      <div className="lab-mother-sub">{v.tests.map((t) => t.name).join(", ")}</div>
                    </div>
                  </div>
                  <div className="lab-pending-row__meta">
                    Ordered by {v.orderedBy?.name || "a clinician"} &middot; {v.visitDate ? new Date(v.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "---"}
                  </div>
                </div>
                <div className="lab-pending-row__actions">
                  <button
                    type="button"
                    className="sd-register-btn lab-pending-row__enter-btn"
                    onClick={() => { setFulfillError(""); setFulfilling(v); }}
                  >
                    Enter Results
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sd-card" style={{ marginTop: 20, padding: "18px 20px" }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: "#0D1F3C", margin: "0 0 14px" }}>Recently Fulfilled</h2>
        {completed.length === 0 ? (
          <p className="cd-empty" style={{ textAlign: "center", padding: "10px 0" }}>
            Nothing fulfilled yet.
          </p>
        ) : (
          <div className="md-lab-visits">
            {completed.slice(0, 20).map((v) => (
              <div key={v._id || v.id} className="md-lab-visit">
                <div className="md-lab-visit__date">
                  {v.mother?.name || "Unknown mother"} &middot; {v.visitDate ? new Date(v.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "---"}
                </div>
                {v.tests.map((t, i) => (
                  <div key={i} className="md-lab-test-row">
                    <span className="md-lab-test-row__name">{t.name}</span>
                    <span className="md-lab-test-row__result">
                      {t.result}
                      {t.normalRange ? <span className="md-lab-test-row__range"> · {t.normalRange}</span> : null}
                    </span>
                    <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + t.status}>{t.status}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {fulfilling && (
        <FulfillOrderModal
          order={fulfilling}
          error={fulfillError}
          isSubmitting={isFulfilling}
          onClose={() => { setFulfillError(""); setFulfilling(null); }}
          onSubmit={handleFulfill}
        />
      )}
    </div>
  );
}

/* ════════════════ FulfillOrderModal ════════════════ */

function FulfillOrderModal({ order, onClose, error, isSubmitting, onSubmit }) {
  const [tests, setTests] = useState(
    order.tests.map((t) => ({ name: t.name, result: t.result || "", normalRange: t.normalRange || "", status: t.status || "pending" }))
  );
  const [notes, setNotes] = useState(order.notes || "");
  const [showErrors, setShowErrors] = useState(false);

  function updateTest(i, field, value) {
    setTests((prev) => prev.map((t, idx) => {
      if (idx !== i) return t;
      const next = { ...t, [field]: value };
      if (field === "name" || field === "result") {
        const suggestion = evaluateLabResult(next.name, next.result);
        if (suggestion) Object.assign(next, suggestion);
      }
      return next;
    }));
  }
  function addTestRow() {
    setTests((prev) => [...prev, { name: "", result: "", normalRange: "", status: "pending" }]);
  }
  function removeTestRow(i) {
    setTests((prev) => prev.filter((_, idx) => idx !== i));
  }

  const cleanTests = tests
    .map((t) => ({ ...t, name: t.name.trim(), result: t.result.trim(), normalRange: t.normalRange.trim() }))
    .filter((t) => t.name && t.result);

  const isReady = cleanTests.length > 0 && notes.trim().length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({ tests: cleanTests, notes: notes.trim() });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">Enter Lab Results</h2>
            <p className="reg-modal__sub">
              For {order.mother?.name || "this mother"} — requested by {order.orderedBy?.name || "a clinician"}.
            </p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <datalist id="labTestCatalogLabDashboard">
            {LAB_TEST_CATALOG.map((n) => <option key={n} value={n} />)}
          </datalist>

          <div className="md-lab-form-rows lab-form-rows-spaced">
            {tests.map((t, i) => (
              <div key={i} className="md-lab-form-row">
                <input
                  className="md-lab-form-row__name"
                  list="labTestCatalogLabDashboard"
                  value={t.name}
                  onChange={(e) => updateTest(i, "name", e.target.value)}
                  placeholder="Test name"
                />
                <input
                  className="md-lab-form-row__result"
                  value={t.result}
                  onChange={(e) => updateTest(i, "result", e.target.value)}
                  placeholder="Result"
                />
                <input
                  className="md-lab-form-row__range"
                  value={t.normalRange}
                  onChange={(e) => updateTest(i, "normalRange", e.target.value)}
                  placeholder="Normal range"
                />
                <select
                  className="md-lab-form-row__status"
                  value={t.status}
                  onChange={(e) => updateTest(i, "status", e.target.value)}
                >
                  {LAB_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button
                  type="button"
                  className="md-lab-form-row__remove"
                  onClick={() => removeTestRow(i)}
                  disabled={tests.length === 1}
                  aria-label="Remove test"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>

          <button type="button" className="md-lab-form-add" onClick={addTestRow}>
            + Add another test
          </button>

          <p className="md-lab-form-hint">
            Normal range and status are suggested automatically from standard reference values for known tests — adjust them if needed.
          </p>

          <label className={"reg-field reg-field--full lab-notes-field" + (showErrors && !notes.trim() ? " reg-field--error" : "")}>
            <span>Notes <em>*</em></span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clinical notes for this visit" required />
          </label>

          {showErrors && !isReady && (
            <p className="reg-error" role="alert">
              Add at least one test with a name and result, and include a note.
            </p>
          )}
          {error && <p className="reg-error" role="alert">{error}</p>}

          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? "Posting..." : "Post Results"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
