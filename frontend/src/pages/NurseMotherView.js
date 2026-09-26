import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getMother, getVisits, createVisit, updateVisit, structureVisitNotes } from "../services/api";
import { summarizeMotherVitals } from "../services/api_clinician";
import { CLASSIFICATION_LABELS, SEVERE_FEATURE_LABELS, DIAGNOSTIC_CRITERIA_LABELS, emptyPreeclampsiaAssessment } from "../data/preeclampsia";
import { NurseVitalsForm, NewVisitModal, initialVitalsState, vitalsPayload } from "../components/VisitVitalsForm";
import AiNotesAssist from "../components/AiNotesAssist";
import "../components/StaffDashboard.css";
import "../components/MotherDetails.css";

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function calcAge(dob) {
  if (!dob) return null;
  return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
}

function InfoRow({ label, value, mono }) {
  return (
    <div className="md-info-row">
      <span className="md-info-label">{label}</span>
      <span className={"md-info-value" + (mono ? " mono" : "")}>{value}</span>
    </div>
  );
}

// Vitals-entry only - general nursing vitals (BP, weight/height/BMI, temp,
// pulse, respiration, fundal height). Fetal heart rate, presentation, urine
// output, pre-eclampsia symptoms/fetal findings, preventive care, notes, and
// next-visit scheduling are doctor-only and don't appear here at all. Saved
// vitals show up automatically when the doctor opens this same Visit
// document later, since preeclampsia.js recomputes from whatever the latest
// visit holds regardless of who wrote it — and since vitals is still seeded
// from the full initialVitalsState(visit), any doctor-entered fields this
// form doesn't show (fetal heart rate, etc.) pass through unchanged.
function NurseVisitModal({ visit, onClose, onSave, error, isSubmitting }) {
  const isOpen = visit.status === "open";
  const [isProcessing, setIsProcessing] = useState(false);
  const busy = isSubmitting || isProcessing;
  const [vitals, setVitals] = useState(initialVitalsState(visit));

  async function handleSave() {
    if (busy) return;
    setIsProcessing(true);
    try {
      await onSave({ vitals: vitalsPayload(vitals) });
    } finally {
      setIsProcessing(false);
    }
  }

  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal">
        <div className="md-modal__head">
          <h2>{visit.type} Visit · #{visit.visitNumber}</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form className="md-modal__body" onSubmit={(e) => e.preventDefault()}>
          {error && <p className="md-modal__error">{error}</p>}

          <div className="md-info-grid">
            <InfoRow label="Date" value={new Date(visit.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })} />
            <InfoRow label="Status" value={visit.status === "closed" ? "Closed" : "Open"} />
          </div>

          {isOpen && (
            <AiNotesAssist
              structureVisitNotes={structureVisitNotes}
              placeholder="e.g. BP 130/85, weight 68kg, height 160cm, temp 36.8, pulse 82, fundal height 30cm"
              onApply={(result) => {
                setVitals((v) => {
                  const next = { ...v };
                  for (const key of Object.keys(result.vitals)) {
                    if (result.vitals[key] != null && (next[key] === "" || next[key] == null)) {
                      next[key] = String(result.vitals[key]);
                    }
                  }
                  return next;
                });
              }}
            />
          )}

          <NurseVitalsForm
            visit={visit}
            isOpen={isOpen}
            vitals={vitals}
            setVitals={setVitals}
          />

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={busy}>
              {isOpen ? "Cancel" : "Close"}
            </button>
            {isOpen && (
              // Nurses save vitals into the visit but don't close it - closing
              // is the doctor's clinical decision, made from the Doctor Portal
              // after reviewing what the nurse recorded here.
              <button type="button" className="md-modal__save" onClick={handleSave} disabled={busy}>
                {busy ? "Saving..." : "Save Vitals"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default function NurseMotherView() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [mother, setMother] = useState(null);
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showNewVisit, setShowNewVisit] = useState(false);
  const [isCreatingVisit, setIsCreatingVisit] = useState(false);
  const [newVisitError, setNewVisitError] = useState("");
  const [viewingVisit, setViewingVisit] = useState(null);
  const [vitalsSummary, setVitalsSummary] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [isSavingVisit, setIsSavingVisit] = useState(false);
  const [visitSaveError, setVisitSaveError] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getMother(id),
      getVisits(id).catch(() => ({ data: [] })),
    ])
      .then(([mRes, vRes]) => {
        if (!mounted) return;
        setMother(mRes.data);
        setVisits(vRes.data || []);
      })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem("mamatoto_nurse_token");
          navigate("/login");
          return;
        }
        setError(err?.response?.data?.message || "Unable to load this mother's profile.");
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id, navigate]);

  async function handleCreateVisit(payload) {
    setIsCreatingVisit(true);
    setNewVisitError("");
    try {
      const res = await createVisit({ mother: id, ...payload });
      setVisits((prev) => [res.data, ...prev]);
      setShowNewVisit(false);
    } catch (err) {
      setNewVisitError(err?.response?.data?.message || "Unable to start visit.");
    } finally {
      setIsCreatingVisit(false);
    }
  }

  async function handleSaveVisit(visitId, payload) {
    setIsSavingVisit(true);
    setVisitSaveError("");
    try {
      const res = await updateVisit(visitId, payload);
      setVisits((prev) => prev.map((v) => (v._id === visitId ? res.data : v)));
      setViewingVisit(payload.close ? null : res.data);
    } catch (err) {
      setVisitSaveError(err?.response?.data?.message || "Unable to save visit.");
    } finally {
      setIsSavingVisit(false);
    }
  }

  async function handleSummarizeVitals() {
    if (summaryLoading) return;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const res = await summarizeMotherVitals(id);
      setVitalsSummary(res.data);
    } catch (err) {
      setSummaryError(err?.response?.data?.message || "AI summary is unavailable. Check that local Ollama is running.");
    } finally {
      setSummaryLoading(false);
    }
  }

  useEffect(() => {
    if (loading) return undefined;
    let mounted = true;
    setSummaryLoading(true);
    summarizeMotherVitals(id)
      .then((res) => { if (mounted) setVitalsSummary(res.data); })
      .catch((err) => {
        if (mounted) setSummaryError(err?.response?.data?.message || "AI summary is unavailable. Check that local Ollama is running.");
      })
      .finally(() => { if (mounted) setSummaryLoading(false); });
    return () => { mounted = false; };
  }, [id, loading]);

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading mother's profile...</p>
      </div>
    );
  }

  if (error || !mother) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{error || "Mother not found."}</p>
        <button className="md-back-btn" onClick={() => navigate("/nurse/dashboard")}>
          Back to Mothers
        </button>
      </div>
    );
  }

  const age = mother.age || calcAge(mother.dateOfBirth);
  const summaryData = vitalsSummary?.data;
  const summaryWindow = summaryData?.from && summaryData?.to
    ? `${new Date(summaryData.from).toLocaleString()} to ${new Date(summaryData.to).toLocaleString()}`
    : null;
  // visits is sorted newest-first by the API.
  const latestVisit = visits[0];
  const preeclampsia = latestVisit?.preeclampsia || emptyPreeclampsiaAssessment();

  return (
    <div className="md">
      <button className="md-back" onClick={() => navigate("/nurse/dashboard")}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back to Mothers
      </button>

      <div className="md-profile-header">
        <div className="md-avatar">{getInitials(mother.name)}</div>
        <div className="md-profile-info">
          <div className="md-profile-title">
            <h1>{mother.name}</h1>
          </div>
          <p className="md-profile-sub">
            {mother.weekOfPregnancy ? "Week " + mother.weekOfPregnancy : null}
            {mother.weekOfPregnancy && age ? " · " : null}
            {age ? "Age " + age : null}
            {(mother.weekOfPregnancy || age) && mother.county ? " · " : null}
            {mother.county}
            {mother.subCounty ? ", " + mother.subCounty : null}
          </p>
        </div>
      </div>

      <section className="md-card md-ai-summary" aria-live="polite">
        <div className="md-card__head">
          <h2 className="md-card__title">Bracelet Vitals Summary</h2>
          <button
            type="button"
            className="md-ai-summary__button"
            onClick={handleSummarizeVitals}
            disabled={summaryLoading}
          >
            {summaryLoading ? "Summarizing..." : vitalsSummary ? "Refresh summary" : "Generate summary"}
          </button>
        </div>
        <p className="md-ai-summary__scope">
          Uses up to the latest 24 bracelet readings only. PE Risk Screening, visits, labs, and medications are separate. 
          {summaryData?.latestReadingAge?.isStale
            ? `Historical data: newest reading was recorded ${summaryData.latestReadingAge.label} ago${summaryData.to ? ` (${new Date(summaryData.to).toLocaleString()})` : ""}. It does not show her current condition. `
            : summaryWindow ? `Bracelet readings span ${summaryWindow}. ` : ""}
          Review aid only, not a diagnosis or emergency alert.
        </p>
        {summaryError ? (
          <p className="md-ai-summary__message md-ai-summary__message--error">{summaryError}</p>
        ) : vitalsSummary?.summary ? (
          <p className="md-ai-summary__message">{vitalsSummary.summary}</p>
        ) : (
          <p className="md-ai-summary__empty">{summaryLoading ? "Preparing a summary of bracelet vital readings..." : "A summary of bracelet vital readings and recorded alert patterns will appear here."}</p>
        )}
      </section>

      <div className="md-content">
        <div className="md-col-left">
          <div className="md-card">
            <h2 className="md-card__title">Demographics</h2>
            <div className="md-info-grid">
              <InfoRow label="Full Name"     value={mother.name} />
              <InfoRow label="National ID"   value={mother.nationalId || "---"} mono />
              <InfoRow label="Age"           value={age ? age + " years" : "---"} />
              <InfoRow label="Phone"         value={mother.phoneNumber || "---"} mono />
              <InfoRow label="Blood Group"   value={mother.bloodType || "---"} />
              <InfoRow label="Allergies"     value={mother.allergies || "None recorded"} />
              <InfoRow label="Gestational Week" value={mother.weekOfPregnancy ? "Week " + mother.weekOfPregnancy : "---"} />
              <InfoRow label="Due Date"      value={mother.dueDate ? new Date(mother.dueDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" }) : "---"} />
            </div>
          </div>

          <div className="md-card">
            <h2 className="md-card__title">Emergency Contacts</h2>
            <div className="md-info-grid">
              <InfoRow label="Next of Kin" value={mother.nextOfKinName || "---"} />
              <InfoRow label="NOK Phone"   value={mother.nextOfKinPhone || "---"} mono />
            </div>
          </div>
        </div>

        <div className="md-col-right">
          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Visit</h2>
              <button
                type="button"
                className="md-lab-add-btn"
                onClick={() => { setNewVisitError(""); setShowNewVisit(true); }}
              >
                + Start Visit
              </button>
            </div>

            <p className="md-lab-basis">
              Pre-eclampsia status: <strong>{CLASSIFICATION_LABELS[preeclampsia.classification]}</strong>
            </p>

            {(preeclampsia.severeFeatures.length > 0 || preeclampsia.diagnosticCriteria.length > 0) && (
              <ul className="md-preeclampsia-flags">
                {preeclampsia.severeFeatures.map((code) => (
                  <li key={code} className="md-preeclampsia-flags__item md-preeclampsia-flags__item--severe">
                    {SEVERE_FEATURE_LABELS[code] || code}
                  </li>
                ))}
                {preeclampsia.diagnosticCriteria.map((code) => (
                  <li key={code} className="md-preeclampsia-flags__item">
                    {DIAGNOSTIC_CRITERIA_LABELS[code] || code}
                  </li>
                ))}
              </ul>
            )}

            {visits.length > 0 ? (
              <div className="md-lab-visits">
                {visits.map((v) => (
                  <div
                    key={v._id}
                    className="md-lab-test-row md-lab-test-row--clickable"
                    onClick={() => { setVisitSaveError(""); setViewingVisit(v); }}
                  >
                    <span className="md-lab-test-row__name">{v.type} · #{v.visitNumber}</span>
                    <span className="md-lab-test-row__result">
                      {new Date(v.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                    <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + (v.status === "closed" ? "normal" : "pending")}>{v.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="md-lab-empty">No visits recorded yet. Start a visit to begin tracking this mother's care.</p>
            )}
          </div>
        </div>
      </div>

      {showNewVisit && (
        <NewVisitModal
          error={newVisitError}
          isSubmitting={isCreatingVisit}
          onClose={() => { setNewVisitError(""); setShowNewVisit(false); }}
          onSubmit={handleCreateVisit}
        />
      )}

      {viewingVisit && (
        <NurseVisitModal
          visit={viewingVisit}
          error={visitSaveError}
          isSubmitting={isSavingVisit}
          onClose={() => { setVisitSaveError(""); setViewingVisit(null); }}
          onSave={(payload) => handleSaveVisit(viewingVisit._id, payload)}
        />
      )}
    </div>
  );
}
