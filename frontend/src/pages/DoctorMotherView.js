import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  getMyMother,
  getMyMotherReadings,
  getMyMotherLatestReading,
  getMyMotherLabs,
  orderMyLabTest,
  getMyMotherRadiology,
  orderMyUltrasound,
  getMyMotherVisits,
  createMyVisit,
  updateMyVisit,
  getMyMotherPrescriptions,
  createMyPrescription,
  structureVisitNotes,
  summarizeMotherVitals,
} from "../services/api_clinician";
import { LAB_TEST_CATALOG } from "../data/labTests";
import { UltrasoundReportRows } from "./RadiologistDashboard";
import { SEVERE_FEATURE_LABELS, DIAGNOSTIC_CRITERIA_LABELS, CLASSIFICATION_LABELS, emptyPreeclampsiaAssessment } from "../data/preeclampsia";
import VisitVitalsForm, {
  VisitNotesForm, NewVisitModal,
  initialVitalsState, initialPreventiveCareState, initialSymptomsState,
  vitalsPayload, preventiveCarePayload,
} from "../components/VisitVitalsForm";
import AiNotesAssist from "../components/AiNotesAssist";
import "../components/StaffDashboard.css";
import "../components/MotherDetails.css";
import { getStatus, STATUS_LABELS } from "../data/monitoringStatus";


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

export default function DoctorMotherView() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [mother, setMother] = useState(null);
  const [reading, setReading] = useState(null);
  const [history, setHistory] = useState([]);
  const [labVisits, setLabVisits] = useState([]);
  const [radiologyOrders, setRadiologyOrders] = useState([]);
  const [visits, setVisits] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [vitalsSummary, setVitalsSummary] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showNewVisit, setShowNewVisit] = useState(false);
  const [isCreatingVisit, setIsCreatingVisit] = useState(false);
  const [newVisitError, setNewVisitError] = useState("");
  const [viewingVisit, setViewingVisit] = useState(null);
  const [isSavingVisit, setIsSavingVisit] = useState(false);
  const [visitSaveError, setVisitSaveError] = useState("");
  const [showNewRx, setShowNewRx] = useState(false);
  const [isCreatingRx, setIsCreatingRx] = useState(false);
  const [newRxError, setNewRxError] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getMyMother(id),
      getMyMotherLatestReading(id).catch(() => ({ data: null })),
      getMyMotherReadings(id, { limit: 20 }).catch(() => ({ data: [] })),
      getMyMotherLabs(id).catch(() => ({ data: [] })),
      getMyMotherRadiology(id).catch(() => ({ data: [] })),
      getMyMotherVisits(id).catch(() => ({ data: [] })),
      getMyMotherPrescriptions(id).catch(() => ({ data: [] })),
    ])
      .then(([mRes, rRes, hRes, lRes, radRes, vRes, pRes]) => {
        if (!mounted) return;
        setMother(mRes.data);
        setReading(rRes.data);
        setHistory(hRes.data || []);
        setLabVisits(lRes.data || []);
        setRadiologyOrders(radRes.data || []);
        setVisits(vRes.data || []);
        setPrescriptions(pRes.data || []);
      })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401) {
          localStorage.removeItem("mamatoto_clinician_token");
          navigate("/login");
          return;
        }
        setError(err?.response?.data?.message || "Unable to load this mother's profile.");
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id, navigate]);

  // Keep lab orders and scan requests fresh so a result the lab or the
  // radiologist just posted shows up here (including inside an open visit's
  // orders sections) without a reload.
  useEffect(() => {
    const interval = setInterval(() => {
      getMyMotherLabs(id)
        .then((res) => setLabVisits(res.data || []))
        .catch(() => {});
      getMyMotherRadiology(id)
        .then((res) => setRadiologyOrders(res.data || []))
        .catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, [id]);

  async function handleCreateVisit(payload) {
    setIsCreatingVisit(true);
    setNewVisitError("");
    try {
      const res = await createMyVisit(id, payload);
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
      const res = await updateMyVisit(id, visitId, payload);
      setVisits((prev) => prev.map((v) => (v._id === visitId ? res.data : v)));
      setViewingVisit(payload.close ? null : res.data);
    } catch (err) {
      setVisitSaveError(err?.response?.data?.message || "Unable to save visit.");
    } finally {
      setIsSavingVisit(false);
    }
  }

  async function handleSummary() {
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

  async function handleOrderLab(visitId, testNames) {
    const res = await orderMyLabTest(id, {
      tests: testNames.map((name) => ({ name })),
      visit: visitId,
    });
    setLabVisits((prev) => [res.data, ...prev]);
  }

  async function handleOrderUltrasound(visitId, indication) {
    const res = await orderMyUltrasound(id, { visit: visitId, indication });
    setRadiologyOrders((prev) => [res.data, ...prev]);
  }

  async function handleCreatePrescription(payload) {
    setIsCreatingRx(true);
    setNewRxError("");
    try {
      const res = await createMyPrescription(id, payload);
      setPrescriptions((prev) => [res.data, ...prev]);
      setShowNewRx(false);
    } catch (err) {
      setNewRxError(err?.response?.data?.message || "Unable to save prescription.");
    } finally {
      setIsCreatingRx(false);
    }
  }

  async function handlePrescribeInVisit(visitId, drugs, notes) {
    const res = await createMyPrescription(id, { drugs, notes, visit: visitId });
    setPrescriptions((prev) => [res.data, ...prev]);
  }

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
        <button className="md-back-btn" onClick={() => navigate("/doctor/dashboard")}>
          Back to My Patients
        </button>
      </div>
    );
  }

  const age = mother.age || calcAge(mother.dateOfBirth);
  const status = getStatus(reading);
  const summaryData = vitalsSummary?.data;
  const summaryWindow = summaryData?.from && summaryData?.to
    ? `${new Date(summaryData.from).toLocaleString()} to ${new Date(summaryData.to).toLocaleString()}`
    : null;
  // visits is sorted newest-first by the API - the wearable has no BP sensor,
  // so pre-eclampsia is computed from the latest visit's clinician-entered
  // vitals/labs/symptoms (backend/services/preeclampsia.js), not reading.
  const latestVisit = visits[0];
  const preeclampsia = latestVisit?.preeclampsia || emptyPreeclampsiaAssessment();
  const labVisitTarget = preeclampsia.classification !== "none" ? 11 : 8;
  const completedVisits = new Set(
    labVisits.map((v) => new Date(v.visitDate).toISOString().slice(0, 10))
  ).size;

  const vitals = [
    {
      label: "Heart Rate",
      value: reading?.heartRate ? reading.heartRate + " bpm" : "---",
      accent: "coral",
      state: reading?.heartRate > 100 ? "High" : reading?.heartRate ? "Normal" : null,
    },
    {
      label: "Blood Oxygen",
      value: reading?.bloodOxygen ? reading.bloodOxygen + " %" : "---",
      accent: "sky",
      state: reading?.bloodOxygen < 95 ? "Low" : reading?.bloodOxygen ? "Normal" : null,
    },
    {
      label: "Blood Pressure",
      value: reading?.bloodPressure || "---/---",
      accent: "amber",
      state: (() => {
        const [s, d] = String(reading?.bloodPressure || "").split("/").map(Number);
        if (!s) return null;
        return s >= 140 || d >= 90 ? "High" : "Normal";
      })(),
    },
  ];

  return (
    <div className="md">
          <button className="md-back" onClick={() => navigate("/doctor/dashboard")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
            Back to My Patients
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
              {reading?.createdAt && (
                <p className="md-last-reading">
                  Last reading {formatDistanceToNow(new Date(reading.createdAt || reading.timestamp), { addSuffix: true })}
                </p>
              )}
            </div>
          </div>

          <div className="md-vitals">
            {vitals.map((v) => (
              <div key={v.label} className={"md-vital md-vital--" + v.accent}>
                <div className="md-vital__body">
                  <span className="md-vital__label">{v.label}</span>
                  <span className="md-vital__value">{v.value}</span>
                  {v.state && (
                    <span className={"md-vital__state " + (v.state === "Normal" ? "good" : "warn")}>{v.state}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <section className="md-card md-ai-summary" aria-live="polite">
            <div className="md-card__head">
              <h2 className="md-card__title">Bracelet Vitals Summary</h2>
              <button
                type="button"
                className="md-ai-summary__button"
                onClick={handleSummary}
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
                  <InfoRow label="Marital Status" value={mother.maritalStatus || "---"} />
                  <InfoRow label="Education Level" value={mother.educationLevel || "---"} />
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

              <div className="md-card">
                <h2 className="md-card__title">Vitals History</h2>
                {history.length > 0 ? (
                  <div className="md-lab-visits">
                    {history.slice(0, 12).map((r) => (
                      <div key={r._id} className="md-lab-test-row">
                        <span className="md-lab-test-row__name">
                          {new Date(r.timestamp || r.createdAt).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </span>
                        <span className="md-lab-test-row__result">
                          {r.heartRate != null ? r.heartRate + " bpm" : "---"}
                          <span className="md-lab-test-row__range"> · SpO₂ {r.bloodOxygen ?? "---"}%</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="md-lab-empty">No vitals recorded yet for this mother.</p>
                )}
              </div>

            </div>

            <div className="md-col-right">

              <div className="md-card">
                <h2 className="md-card__title">Laboratory Visits</h2>
                {labVisits.length > 0 ? (
                  <div className="md-lab-visits">
                    {labVisits.map((lv) => (
                      <div key={lv._id} className="md-lab-visit">
                        <div className="md-lab-visit__date">
                          {new Date(lv.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                        </div>
                        {lv.tests.map((t, i) => (
                          <div key={i} className="md-lab-test-row">
                            <span className="md-lab-test-row__name">{t.name}</span>
                            <span className="md-lab-test-row__result">
                              {t.result}
                              {t.normalRange ? <span className="md-lab-test-row__range"> · {t.normalRange}</span> : null}
                            </span>
                            <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + t.status}>{t.status}</span>
                          </div>
                        ))}
                        {lv.notes && <p className="md-lab-visit__notes">{lv.notes}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="md-lab-empty">No lab results recorded yet.</p>
                )}
              </div>

              <div className="md-card">
                <h2 className="md-card__title">Ultrasound Reports</h2>
                {radiologyOrders.length > 0 ? (
                  <div className="md-lab-visits">
                    {radiologyOrders.map((o) => (
                      <div key={o._id} className="md-lab-visit">
                        <div className="md-lab-visit__date">
                          {o.scanType || "Obstetric Ultrasound"} &middot; {new Date(o.requestDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                          {o.status === "completed" && o.reportedBy?.name ? ` - ${o.reportedBy.name}` : ""}
                        </div>
                        {o.status === "completed" && o.report ? (
                          <UltrasoundReportRows report={o.report} />
                        ) : (
                          <div className="md-lab-test-row">
                            <span className="md-lab-test-row__name">{o.indication || "Awaiting radiologist"}</span>
                            <span className="md-lab-test-row__result">Sent to radiology</span>
                            <span className="md-lab-test-row__flag md-lab-test-row__flag--pending">pending</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="md-lab-empty">No ultrasound scans requested yet. Request one from an open visit.</p>
                )}
              </div>

              <div className="md-card">
                <div className="md-card__head">
                  <h2 className="md-card__title">Prescriptions</h2>
                  <button
                    type="button"
                    className="md-lab-add-btn"
                    onClick={() => { setNewRxError(""); setShowNewRx(true); }}
                  >
                    + Prescribe
                  </button>
                </div>
                {prescriptions.length > 0 ? (
                  <div className="md-lab-visits">
                    {prescriptions.map((p) => (
                      <div key={p._id} className="md-lab-visit">
                        <div className="md-lab-visit__date">
                          {new Date(p.date).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                          {(p.prescribedBy?.name || p.prescribedByClinician?.name) ? ` - ${p.prescribedBy?.name || p.prescribedByClinician?.name}` : ""}
                        </div>
                        {p.drugs.map((d, i) => (
                          <div key={i} className="md-lab-test-row">
                            <span className="md-lab-test-row__name">{d.name}</span>
                            <span className="md-lab-test-row__result">
                              {d.dosage}
                              {d.quantity ? <span className="md-lab-test-row__range"> · {d.quantity}</span> : null}
                            </span>
                          </div>
                        ))}
                        {p.notes && <p className="md-lab-visit__notes">{p.notes}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="md-lab-empty">No medicines prescribed yet.</p>
                )}
              </div>

              <div className="md-card">
                <div className="md-card__head">
                  <h2 className="md-card__title">Visit</h2>
                  <button
                    type="button"
                    className="md-lab-add-btn"
                    onClick={() => { setNewVisitError(""); setShowNewVisit(true); }}
                  >
                    + New Visit
                  </button>
                </div>

                <div className="md-lab-stats">
                  <div className="md-lab-stat">
                    <span className="md-lab-stat__value">{labVisitTarget}</span>
                    <span className="md-lab-stat__label">Recommended visits</span>
                  </div>
                  <div className="md-lab-stat">
                    <span className={"md-lab-stat__value" + (completedVisits === 0 ? " md-lab-stat__value--muted" : "")}>
                      {completedVisits}
                    </span>
                    <span className="md-lab-stat__label">Completed</span>
                  </div>
                </div>

                <p className="md-lab-basis">
                  Based on <strong>{CLASSIFICATION_LABELS[preeclampsia.classification]}</strong> - {labVisitTarget} visits recommended across the pregnancy.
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

                <div className="md-lab-dots">
                  {Array.from({ length: labVisitTarget }).map((_, i) => (
                    <span key={i} className={"md-lab-dot" + (i < completedVisits ? " md-lab-dot--done" : "")} title={"Visit " + (i + 1)} />
                  ))}
                </div>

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
        <VisitDetailModal
          visit={viewingVisit}
          labOrders={labVisits.filter((lv) => lv.visit === viewingVisit._id)}
          radiologyOrders={radiologyOrders.filter((o) => o.visit === viewingVisit._id)}
          visitPrescriptions={prescriptions.filter((p) => p.visit === viewingVisit._id)}
          error={visitSaveError}
          isSubmitting={isSavingVisit}
          onClose={() => { setVisitSaveError(""); setViewingVisit(null); }}
          onSave={(payload) => handleSaveVisit(viewingVisit._id, payload)}
          onOrderLab={(testNames) => handleOrderLab(viewingVisit._id, testNames)}
          onOrderUltrasound={(indication) => handleOrderUltrasound(viewingVisit._id, indication)}
          onPrescribe={(drugs, notes) => handlePrescribeInVisit(viewingVisit._id, drugs, notes)}
        />
      )}

      {showNewRx && (
        <NewPrescriptionModal
          error={newRxError}
          isSubmitting={isCreatingRx}
          onClose={() => { setNewRxError(""); setShowNewRx(false); }}
          onSubmit={handleCreatePrescription}
        />
      )}
    </div>
  );
}


function VisitDetailModal({ visit, labOrders, radiologyOrders, visitPrescriptions, onClose, onSave, onOrderLab, onOrderUltrasound, onPrescribe, error, isSubmitting }) {
  const isOpen = visit.status === "open";
  const [isProcessing, setIsProcessing] = useState(false);
  const busy = isSubmitting || isProcessing;
  const [notes, setNotes] = useState(visit.notes || "");
  const [nextVisitDate, setNextVisitDate] = useState(visit.nextVisitDate ? visit.nextVisitDate.slice(0, 10) : "");
  const [rxDrugs, setRxDrugs] = useState([{ name: "", dosage: "", quantity: "" }]);
  const [rxNotes, setRxNotes] = useState("");
  const [closeError, setCloseError] = useState("");
  const [vitals, setVitals] = useState(initialVitalsState(visit));
  const [preventiveCare, setPreventiveCare] = useState(initialPreventiveCareState(visit));
  const [symptoms, setSymptoms] = useState(initialSymptomsState(visit));
  const [showOrderLab, setShowOrderLab] = useState(false);
  const [orderTests, setOrderTests] = useState([""]);
  const [orderError, setOrderError] = useState("");
  const [isOrdering, setIsOrdering] = useState(false);
  const [showOrderScan, setShowOrderScan] = useState(false);
  const [scanIndication, setScanIndication] = useState("");
  const [scanError, setScanError] = useState("");
  const [isOrderingScan, setIsOrderingScan] = useState(false);

  async function handleSaveDraft(e) {
    e.preventDefault();
    if (busy) return;
    setIsProcessing(true);
    try {
      // fetalAssessment is deliberately not sent: the radiologist's report
      // writes it server-side, and re-sending a stale copy from this modal
      // would overwrite findings posted while the modal was open.
      await onSave({ notes, vitals: vitalsPayload(vitals), preventiveCare: preventiveCarePayload(preventiveCare), symptoms, nextVisitDate: nextVisitDate || null });
    } finally {
      setIsProcessing(false);
    }
  }

  function updateRxDrug(i, field, value) {
    setRxDrugs((prev) => prev.map((d, idx) => (idx === i ? { ...d, [field]: value } : d)));
  }
  function addRxDrugRow() {
    setRxDrugs((prev) => [...prev, { name: "", dosage: "", quantity: "" }]);
  }
  function removeRxDrugRow(i) {
    setRxDrugs((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleClose(e) {
    e.preventDefault();
    if (busy) return;
    setIsProcessing(true);
    setCloseError("");

    try {
      const cleanDrugs = rxDrugs
        .map((d) => ({ ...d, name: d.name.trim(), dosage: d.dosage.trim(), quantity: d.quantity.trim() }))
        .filter((d) => d.name);

      if (cleanDrugs.length) {
        try {
          await onPrescribe(cleanDrugs, rxNotes.trim());
        } catch (err) {
          setCloseError(err?.response?.data?.message || "Unable to save the prescription.");
          return;
        }
      }

      await onSave({ notes, vitals: vitalsPayload(vitals), preventiveCare: preventiveCarePayload(preventiveCare), symptoms, nextVisitDate: nextVisitDate || null, close: true });
    } finally {
      setIsProcessing(false);
    }
  }

  function updateOrderTest(i, value) {
    setOrderTests((prev) => prev.map((t, idx) => (idx === i ? value : t)));
  }
  function addOrderTestRow() {
    setOrderTests((prev) => [...prev, ""]);
  }
  function removeOrderTestRow(i) {
    setOrderTests((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleOrderSubmit(e) {
    e.preventDefault();
    const names = orderTests.map((t) => t.trim()).filter(Boolean);
    if (!names.length) { setOrderError("Add at least one test to request."); return; }
    setOrderError("");
    setIsOrdering(true);
    try {
      await onOrderLab(names);
      setOrderTests([""]);
      setShowOrderLab(false);
    } catch (err) {
      setOrderError(err?.response?.data?.message || "Unable to request lab test.");
    } finally {
      setIsOrdering(false);
    }
  }

  async function handleOrderScanSubmit() {
    setScanError("");
    setIsOrderingScan(true);
    try {
      await onOrderUltrasound(scanIndication.trim());
      setScanIndication("");
      setShowOrderScan(false);
    } catch (err) {
      setScanError(err?.response?.data?.message || "Unable to request the ultrasound.");
    } finally {
      setIsOrderingScan(false);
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
        <form className="md-modal__body" onSubmit={isOpen ? handleClose : (e) => e.preventDefault()}>
          {(error || closeError) && <p className="md-modal__error">{error || closeError}</p>}

          <div className="md-info-grid">
            <InfoRow label="Date" value={new Date(visit.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })} />
            <InfoRow label="Status" value={visit.status === "closed" ? "Closed" : "Open"} />
            {visit.closedAt && (
              <InfoRow label="Closed" value={new Date(visit.closedAt).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })} />
            )}
          </div>

          {isOpen && (
            <AiNotesAssist
              structureVisitNotes={structureVisitNotes}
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
                setSymptoms((s) => {
                  const next = { ...s };
                  for (const [key, val] of Object.entries(result.symptoms)) if (val) next[key] = true;
                  return next;
                });
                setPreventiveCare((p) => ({
                  ...p,
                  ttDose: p.ttDose || result.preventiveCare.ttDose || p.ttDose,
                  iptpDose: p.iptpDose || result.preventiveCare.iptpDose || p.iptpDose,
                  itnGiven: p.itnGiven || result.preventiveCare.itnGiven,
                }));
                setNotes((n) => (n.trim() ? n : result.notes));
              }}
            />
          )}

          <VisitVitalsForm
            visit={visit}
            isOpen={isOpen}
            vitals={vitals}
            setVitals={setVitals}
            preventiveCare={preventiveCare}
            setPreventiveCare={setPreventiveCare}
            symptoms={symptoms}
            setSymptoms={setSymptoms}
          />

          <p className="md-modal__section">Lab Orders</p>
          {labOrders && labOrders.length > 0 ? (
            <div className="md-lab-visits">
              {labOrders.map((lv) => (
                <div key={lv._id} className="md-lab-visit">
                  {lv.tests.map((t, i) => (
                    <div key={i} className="md-lab-test-row">
                      <span className="md-lab-test-row__name">{t.name}</span>
                      <span className="md-lab-test-row__result">
                        {lv.status === "ordered" ? "Awaiting result" : t.result}
                        {t.normalRange ? <span className="md-lab-test-row__range"> · {t.normalRange}</span> : null}
                      </span>
                      <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + (lv.status === "ordered" ? "pending" : t.status)}>
                        {lv.status === "ordered" ? "pending" : t.status}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="md-lab-empty">No labs requested for this visit yet.</p>
          )}

          {isOpen && !showOrderLab && (
            <button type="button" className="md-lab-form-add" onClick={() => setShowOrderLab(true)}>
              + Request Lab Test
            </button>
          )}

          {isOpen && showOrderLab && (
            <div className="md-edit-field md-edit-field--full">
              {orderError && <p className="md-modal__error">{orderError}</p>}
              <datalist id="visitLabTestCatalog">
                {LAB_TEST_CATALOG.map((n) => <option key={n} value={n} />)}
              </datalist>
              <div className="md-lab-form-rows">
                {orderTests.map((t, i) => (
                  <div key={i} className="md-rx-form-row" style={{ gridTemplateColumns: "1fr auto" }}>
                    <input
                      list="visitLabTestCatalog"
                      value={t}
                      onChange={(e) => updateOrderTest(i, e.target.value)}
                      placeholder="Test name"
                    />
                    <button
                      type="button"
                      className="md-lab-form-row__remove"
                      onClick={() => removeOrderTestRow(i)}
                      disabled={orderTests.length === 1}
                      aria-label="Remove test"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="md-lab-form-add" onClick={addOrderTestRow}>
                + Add another test
              </button>
              <div className="md-modal__actions">
                <button type="button" className="md-modal__cancel" onClick={() => { setShowOrderLab(false); setOrderError(""); }} disabled={isOrdering}>
                  Cancel
                </button>
                <button type="button" className="md-modal__save" onClick={handleOrderSubmit} disabled={isOrdering}>
                  {isOrdering ? "Requesting..." : "Send to Laboratory"}
                </button>
              </div>
            </div>
          )}

          <p className="md-modal__section">Radiology</p>
          {radiologyOrders && radiologyOrders.length > 0 ? (
            <div className="md-lab-visits">
              {radiologyOrders.map((o) => (
                <div key={o._id} className="md-lab-visit">
                  {o.status === "completed" && o.report ? (
                    <UltrasoundReportRows report={o.report} />
                  ) : (
                    <div className="md-lab-test-row">
                      <span className="md-lab-test-row__name">{o.scanType || "Obstetric Ultrasound"}</span>
                      <span className="md-lab-test-row__result">
                        {o.indication ? o.indication + " · " : ""}Awaiting the radiologist's report
                      </span>
                      <span className="md-lab-test-row__flag md-lab-test-row__flag--pending">pending</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="md-lab-empty">No scans requested for this visit yet.</p>
          )}

          {isOpen && !showOrderScan && (
            <button type="button" className="md-lab-form-add" onClick={() => setShowOrderScan(true)}>
              + Request Obstetric Ultrasound
            </button>
          )}

          {isOpen && showOrderScan && (
            <div className="md-edit-field md-edit-field--full">
              {scanError && <p className="md-modal__error">{scanError}</p>}
              <label className="md-edit-field md-edit-field--full">
                <span>Indication (optional)</span>
                <textarea
                  rows={2}
                  value={scanIndication}
                  onChange={(e) => setScanIndication(e.target.value)}
                  placeholder="Reason for the scan, e.g. growth assessment at 22 weeks"
                />
              </label>
              <div className="md-modal__actions">
                <button type="button" className="md-modal__cancel" onClick={() => { setShowOrderScan(false); setScanError(""); }} disabled={isOrderingScan}>
                  Cancel
                </button>
                <button type="button" className="md-modal__save" onClick={handleOrderScanSubmit} disabled={isOrderingScan}>
                  {isOrderingScan ? "Requesting..." : "Send to Radiology"}
                </button>
              </div>
            </div>
          )}

          <p className="md-modal__section">Prescriptions</p>
          {isOpen ? (
            <>
              <div className="md-lab-form-rows">
                {rxDrugs.map((d, i) => (
                  <div key={i} className="md-rx-form-row">
                    <input
                      value={d.name}
                      onChange={(e) => updateRxDrug(i, "name", e.target.value)}
                      placeholder="Drug name"
                    />
                    <input
                      value={d.dosage}
                      onChange={(e) => updateRxDrug(i, "dosage", e.target.value)}
                      placeholder="Dosage (e.g. 500mg twice daily)"
                    />
                    <input
                      value={d.quantity}
                      onChange={(e) => updateRxDrug(i, "quantity", e.target.value)}
                      placeholder="Quantity"
                    />
                    <button
                      type="button"
                      className="md-lab-form-row__remove"
                      onClick={() => removeRxDrugRow(i)}
                      disabled={rxDrugs.length === 1}
                      aria-label="Remove drug"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="md-lab-form-add" onClick={addRxDrugRow}>
                + Add another drug
              </button>
              <label className="md-edit-field md-edit-field--full">
                <span>Prescription Notes</span>
                <textarea rows={2} value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} placeholder="Instructions for the mother (optional)" />
              </label>
              <p className="md-lab-form-hint">
                Drugs listed here are sent to the Prescriptions card when you close this visit.
              </p>
            </>
          ) : visitPrescriptions && visitPrescriptions.length > 0 ? (
            <div className="md-lab-visits">
              {visitPrescriptions.map((p) => (
                <div key={p._id} className="md-lab-visit">
                  {p.drugs.map((d, i) => (
                    <div key={i} className="md-lab-test-row">
                      <span className="md-lab-test-row__name">{d.name}</span>
                      <span className="md-lab-test-row__result">
                        {d.dosage}
                        {d.quantity ? <span className="md-lab-test-row__range"> · {d.quantity}</span> : null}
                      </span>
                    </div>
                  ))}
                  {p.notes && <p className="md-lab-visit__notes">{p.notes}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="md-lab-empty">No medicines were prescribed during this visit.</p>
          )}

          <VisitNotesForm
            visit={visit}
            isOpen={isOpen}
            notes={notes}
            setNotes={setNotes}
            nextVisitDate={nextVisitDate}
            setNextVisitDate={setNextVisitDate}
          />

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={busy}>
              {isOpen ? "Cancel" : "Close"}
            </button>
            {isOpen && (
              <>
                <button type="button" className="md-modal__cancel" onClick={handleSaveDraft} disabled={busy}>
                  {busy ? "Saving..." : "Save Notes"}
                </button>
                <button type="submit" className="md-modal__save" disabled={busy}>
                  {busy ? "Closing..." : "Close Visit"}
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

function NewPrescriptionModal({ onClose, error, isSubmitting, onSubmit }) {
  const [drugs, setDrugs] = useState([{ name: "", dosage: "", quantity: "" }]);
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState("");

  function updateDrug(i, field, value) {
    setDrugs((prev) => prev.map((d, idx) => (idx === i ? { ...d, [field]: value } : d)));
  }
  function addDrugRow() {
    setDrugs((prev) => [...prev, { name: "", dosage: "", quantity: "" }]);
  }
  function removeDrugRow(i) {
    setDrugs((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError("");
    const cleanDrugs = drugs
      .map((d) => ({ ...d, name: d.name.trim(), dosage: d.dosage.trim(), quantity: d.quantity.trim() }))
      .filter((d) => d.name);
    if (!cleanDrugs.length) {
      setLocalError("Add at least one drug with a name.");
      return;
    }
    await onSubmit({ drugs: cleanDrugs, notes: notes.trim() });
  }

  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal">
        <div className="md-modal__head">
          <h2>New Prescription</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form className="md-modal__body" onSubmit={handleSubmit}>
          {(localError || error) && <p className="md-modal__error">{localError || error}</p>}

          <div className="md-lab-form-rows">
            {drugs.map((d, i) => (
              <div key={i} className="md-rx-form-row">
                <input
                  value={d.name}
                  onChange={(e) => updateDrug(i, "name", e.target.value)}
                  placeholder="Drug name"
                />
                <input
                  value={d.dosage}
                  onChange={(e) => updateDrug(i, "dosage", e.target.value)}
                  placeholder="Dosage (e.g. 500mg twice daily)"
                />
                <input
                  value={d.quantity}
                  onChange={(e) => updateDrug(i, "quantity", e.target.value)}
                  placeholder="Quantity"
                />
                <button
                  type="button"
                  className="md-lab-form-row__remove"
                  onClick={() => removeDrugRow(i)}
                  disabled={drugs.length === 1}
                  aria-label="Remove drug"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>

          <button type="button" className="md-lab-form-add" onClick={addDrugRow}>
            + Add another drug
          </button>

          <label className="md-edit-field md-edit-field--full">
            <span>Notes</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Instructions or clinical notes (optional)" />
          </label>

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={isSubmitting}>Cancel</button>
            <button type="submit" className="md-modal__save" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Prescription"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
