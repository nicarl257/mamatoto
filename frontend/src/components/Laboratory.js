import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { createLabVisit, fulfillLabVisit, getAllLabVisits, getMothers } from "../services/api";
import { LAB_TEST_CATALOG, LAB_STATUSES, evaluateLabResult } from "../data/labTests";
import "./StaffDashboard.css";
import "./MotherDetails.css";
import "./Laboratory.css";

const PAGE_SIZE = 8;

// Any test outside its normal range — abnormal, elevated, or low — is
// treated as equally urgent here. Direction (elevated vs low) still shows
// on the individual test row; this is just the one-badge visit summary.
function getVisitFlag(tests) {
  if (!tests || !tests.length) return "pending";
  if (tests.some((t) => t.status === "abnormal" || t.status === "elevated" || t.status === "low")) return "abnormal";
  if (tests.some((t) => t.status === "pending")) return "pending";
  return "normal";
}

const FLAG_LABELS = { normal: "Normal", abnormal: "Abnormal", pending: "Pending" };

function summarizeTests(tests) {
  if (!tests || !tests.length) return "No tests recorded";
  const names = tests.map((t) => t.name);
  if (names.length <= 2) return names.join(", ");
  return names.slice(0, 2).join(", ") + ` +${names.length - 2} more`;
}

export default function Laboratory() {
  const navigate = useNavigate();
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const canLog = user?.role === "super_admin";

  const [visits, setVisits]           = useState([]);
  const [mothers, setMothers]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState("");
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);
  const [showLog, setShowLog]         = useState(false);
  const [isCreating, setIsCreating]   = useState(false);
  const [createError, setCreateError] = useState("");
  const [fulfilling, setFulfilling]     = useState(null);
  const [isFulfilling, setIsFulfilling] = useState(false);
  const [fulfillError, setFulfillError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [visitsRes, mothersRes] = await Promise.all([getAllLabVisits(), getMothers()]);
        if (!mounted) return;
        setVisits(visitsRes.data || []);
        setMothers(mothersRes.data || []);
      } catch (err) {
        if (mounted) setLoadError(err?.response?.data?.message || "Failed to load lab visits.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  // Keep the list fresh as doctors order tests and other lab staff post
  // results, without disturbing the current page/search or an open modal.
  useEffect(() => {
    const interval = setInterval(() => {
      getAllLabVisits()
        .then((res) => setVisits(res.data || []))
        .catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const pendingVisits = useMemo(() => visits.filter((v) => v.status === "ordered"), [visits]);

  const rows = useMemo(() =>
    visits.filter((v) => v.status !== "ordered").map((v) => {
      const motherId = v.mother?._id || v.mother?.id || v.mother;
      return {
        id: v._id || v.id,
        motherId,
        motherName: v.mother?.name || "Unknown mother",
        motherLocation: [v.mother?.subCounty, v.mother?.county].filter(Boolean).join(", "),
        visitDate: v.visitDate ? new Date(v.visitDate).toISOString().split("T")[0] : "---",
        testsSummary: summarizeTests(v.tests),
        testCount: v.tests?.length || 0,
        flag: getVisitFlag(v.tests),
        recordedBy: v.recordedBy?.name || v.recordedByLabScientist?.name || "---",
      };
    }),
    [visits]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.motherName.toLowerCase().includes(q));
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search]);

  const motherCoverage = useMemo(
    () => new Set(visits.map((v) => v.mother?._id || v.mother?.id || v.mother).filter(Boolean)).size,
    [visits]
  );

  async function handleLog(payload) {
    setIsCreating(true);
    setCreateError("");
    try {
      const res = await createLabVisit(payload);
      const motherObj = mothers.find((m) => (m._id || m.id) === payload.mother);
      setVisits((prev) => [
        { ...res.data, mother: motherObj, recordedBy: { name: user?.name } },
        ...prev,
      ]);
      setShowLog(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || "Unable to log lab visit.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleFulfill(payload) {
    setIsFulfilling(true);
    setFulfillError("");
    try {
      const id = fulfilling._id || fulfilling.id;
      const res = await fulfillLabVisit(id, payload);
      setVisits((prev) => prev.map((v) => ((v._id || v.id) === id ? { ...v, ...res.data, mother: v.mother } : v)));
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
        <p>Loading laboratory records...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{loadError}</p>
        <button onClick={() => window.location.reload()}>Retry</button>
      </div>
    );
  }

  return (
    <div className="sd">
      {/* Header */}
      <div className="sd-header">
        <div>
          <h1>Laboratory</h1>
          <p>{visits.length} lab {visits.length === 1 ? "visit" : "visits"} logged across {motherCoverage} {motherCoverage === 1 ? "mother" : "mothers"}</p>
        </div>
        {canLog && (
          <button className="sd-register-btn" type="button" onClick={() => { setCreateError(""); setShowLog(true); }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v11l-5 5h16l-5-5V3"/>
            </svg>
            Log Lab Visit
          </button>
        )}
      </div>

      {/* Pending lab orders — requested by doctors, awaiting results */}
      {pendingVisits.length > 0 && (
        <div className="sd-card lab-pending-card">
          <div className="sd-header lab-pending-card__head">
            <div>
              <h2>Pending Lab Orders</h2>
              <p>{pendingVisits.length} {pendingVisits.length === 1 ? "order" : "orders"} awaiting results</p>
            </div>
          </div>
          <div className="lab-pending-list">
            {pendingVisits.map((v) => {
              const motherId = v.mother?._id || v.mother?.id || v.mother;
              return (
                <div key={v._id || v.id} className="lab-pending-row">
                  <div className="lab-pending-row__info">
                    <div className="sd-name-cell">
                      <span className="sd-avatar">{(v.mother?.name || "?").slice(0, 1).toUpperCase()}</span>
                      <div>
                        <div>{v.mother?.name || "Unknown mother"}</div>
                        <div className="lab-mother-sub">
                          {v.tests.map((t) => t.name).join(", ")}
                        </div>
                      </div>
                    </div>
                    <div className="lab-pending-row__meta">
                      Ordered by {v.orderedBy?.name || "a clinician"} &middot; {v.visitDate ? new Date(v.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "---"}
                    </div>
                  </div>
                  <div className="lab-pending-row__actions">
                    {motherId && (
                      <button
                        className="sd-action-btn"
                        title="View mother profile"
                        onClick={() => navigate("/dashboard/patients/" + motherId)}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                      </button>
                    )}
                    {canLog && (
                      <button
                        type="button"
                        className="sd-register-btn lab-pending-row__enter-btn"
                        onClick={() => { setFulfillError(""); setFulfilling(v); }}
                      >
                        Enter Results
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search */}
      <div className="sd-search-bar">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          type="text"
          className="sd-search-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by mother name"
        />
      </div>

      {/* Table */}
      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Mother</th>
                <th>Visit Date</th>
                <th>Tests</th>
                <th>Flag</th>
                <th>Recorded By</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan="6" className="sd-empty">
                    {search ? "No lab visits match your search." : "No lab visits logged yet."}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr
                    key={row.id}
                    className="sd-row"
                    onClick={() => row.motherId && navigate("/dashboard/patients/" + row.motherId)}
                  >
                    <td>
                      <div className="sd-name-cell">
                        <span className="sd-avatar">{row.motherName.slice(0, 1).toUpperCase()}</span>
                        <div>
                          <div>{row.motherName}</div>
                          {row.motherLocation && <div className="lab-mother-sub">{row.motherLocation}</div>}
                        </div>
                      </div>
                    </td>
                    <td>{row.visitDate}</td>
                    <td>{row.testsSummary}</td>
                    <td>
                      <span className={"lab-flag lab-flag--" + row.flag}>{FLAG_LABELS[row.flag]}</span>
                    </td>
                    <td>{row.recordedBy}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="sd-actions">
                        <button
                          className="sd-action-btn"
                          title="View mother profile"
                          onClick={() => row.motherId && navigate("/dashboard/patients/" + row.motherId)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="sd-pagination">
          <span>Page {page} of {totalPages} &middot; {filtered.length} results</span>
          <div className="sd-pagination__btns">
            <button className="sd-page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
              Prev
            </button>
            <button className="sd-page-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Log visit modal */}
      {showLog && canLog && (
        <LogLabVisitModal
          mothers={mothers}
          error={createError}
          isSubmitting={isCreating}
          onClose={() => { setCreateError(""); setShowLog(false); }}
          onSubmit={handleLog}
        />
      )}

      {/* Enter results for a pending order */}
      {fulfilling && canLog && (
        <FulfillLabOrderModal
          visit={fulfilling}
          error={fulfillError}
          isSubmitting={isFulfilling}
          onClose={() => { setFulfillError(""); setFulfilling(null); }}
          onSubmit={handleFulfill}
        />
      )}
    </div>
  );
}

/* ════════════════ LogLabVisitModal ════════════════ */

function fmtDateInput(date) {
  return date.toISOString().slice(0, 10);
}

function LogLabVisitModal({ mothers, onClose, error, isSubmitting, onSubmit }) {
  const [motherId, setMotherId] = useState("");
  const [motherQuery, setMotherQuery] = useState("");
  const [motherDropdownOpen, setMotherDropdownOpen] = useState(false);
  const [visitDate, setVisitDate] = useState(fmtDateInput(new Date()));
  const [tests, setTests] = useState([{ name: "", result: "", normalRange: "", status: "pending" }]);
  const [notes, setNotes] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  const sortedMothers = useMemo(
    () => [...mothers].sort((a, b) => (a.name || "").localeCompare(b.name || "")),
    [mothers]
  );

  const selectedMother = useMemo(
    () => sortedMothers.find((m) => (m._id || m.id) === motherId),
    [sortedMothers, motherId]
  );

  const matchingMothers = useMemo(() => {
    const q = motherQuery.trim().toLowerCase();
    const pool = q ? sortedMothers.filter((m) => (m.name || "").toLowerCase().includes(q)) : sortedMothers;
    return pool.slice(0, 50);
  }, [sortedMothers, motherQuery]);

  function selectMother(m) {
    setMotherId(m._id || m.id);
    setMotherQuery("");
    setMotherDropdownOpen(false);
  }

  function clearMother() {
    setMotherId("");
    setMotherQuery("");
  }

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

  const isReady = motherId && cleanTests.length > 0 && notes.trim().length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({ mother: motherId, visitDate, tests: cleanTests, notes: notes.trim() });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">Log Lab Visit</h2>
            <p className="reg-modal__sub">Record a completed laboratory visit for a mother.</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={"reg-field" + (showErrors && !motherId ? " reg-field--error" : "")}>
              <span>Mother <em>*</em></span>
              <div className="mother-picker">
                {selectedMother ? (
                  <div className="mother-picker__selected">
                    <div>
                      <strong>{selectedMother.name}</strong>
                      {selectedMother.subCounty && <span> — {selectedMother.subCounty}</span>}
                    </div>
                    <button type="button" onClick={clearMother}>Change</button>
                  </div>
                ) : (
                  <>
                    <input
                      type="text"
                      value={motherQuery}
                      onChange={(e) => { setMotherQuery(e.target.value); setMotherDropdownOpen(true); }}
                      onFocus={() => setMotherDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setMotherDropdownOpen(false), 120)}
                      placeholder="Search mother by name..."
                      autoComplete="off"
                    />
                    {motherDropdownOpen && (
                      <div className="mother-picker__list">
                        {matchingMothers.length === 0 ? (
                          <div className="mother-picker__empty">No mothers match "{motherQuery}"</div>
                        ) : (
                          matchingMothers.map((m) => (
                            <button
                              type="button"
                              key={m._id || m.id}
                              className="mother-picker__option"
                              onMouseDown={() => selectMother(m)}
                            >
                              <strong>{m.name}</strong>
                              {m.subCounty && <span>{m.subCounty}</span>}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </label>
            <label className="reg-field">
              <span>Visit Date</span>
              <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
            </label>
          </div>

          <datalist id="labTestCatalogGlobal">
            {LAB_TEST_CATALOG.map((n) => <option key={n} value={n} />)}
          </datalist>

          <div className="md-lab-form-rows lab-form-rows-spaced">
            {tests.map((t, i) => (
              <div key={i} className="md-lab-form-row">
                <input
                  className="md-lab-form-row__name"
                  list="labTestCatalogGlobal"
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
              Select a mother, add at least one test with a name and result, and include a note.
            </p>
          )}
          {error && <p className="reg-error" role="alert">{error}</p>}

          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Visit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ════════════════ FulfillLabOrderModal ════════════════ */

function FulfillLabOrderModal({ visit, onClose, error, isSubmitting, onSubmit }) {
  const [tests, setTests] = useState(
    visit.tests.map((t) => ({ name: t.name, result: t.result || "", normalRange: t.normalRange || "", status: t.status || "pending" }))
  );
  const [notes, setNotes] = useState(visit.notes || "");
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
              For {visit.mother?.name || "this mother"} — requested by {visit.orderedBy?.name || "a clinician"}.
            </p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <datalist id="labTestCatalogFulfill">
            {LAB_TEST_CATALOG.map((n) => <option key={n} value={n} />)}
          </datalist>

          <div className="md-lab-form-rows lab-form-rows-spaced">
            {tests.map((t, i) => (
              <div key={i} className="md-lab-form-row">
                <input
                  className="md-lab-form-row__name"
                  list="labTestCatalogFulfill"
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
