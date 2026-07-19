import { useEffect, useState } from "react";
import { getPendingScans, getCompletedScans, fulfillScan } from "../services/api_radiologist";
import {
  AMNIOTIC_FLUID_OPTIONS,
  PLACENTA_POSITION_OPTIONS,
  FETAL_PRESENTATION_OPTIONS,
  fetalHeartRateLabel,
  formatGestationalAge,
} from "../data/radiology";
import "../components/StaffDashboard.css";
import "../components/MotherDetails.css";
import "../components/ClinicianDetails.css";
import "../components/Laboratory.css";

export default function RadiologistDashboard() {
  const [pending, setPending]     = useState([]);
  const [completed, setCompleted] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState("");
  const [reporting, setReporting]     = useState(null);
  const [isReporting, setIsReporting] = useState(false);
  const [reportError, setReportError] = useState("");

  useEffect(() => {
    let mounted = true;
    Promise.all([getPendingScans(), getCompletedScans()])
      .then(([pRes, cRes]) => {
        if (!mounted) return;
        setPending(pRes.data || []);
        setCompleted(cRes.data || []);
      })
      .catch((err) => { if (mounted) setError(err?.response?.data?.message || "Unable to load scan requests."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  // New requests arrive from doctors while this screen is open - keep the
  // queue fresh without disturbing an open report modal.
  useEffect(() => {
    const interval = setInterval(() => {
      getPendingScans()
        .then((res) => setPending(res.data || []))
        .catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  async function handleReport(payload) {
    setIsReporting(true);
    setReportError("");
    try {
      const id = reporting._id || reporting.id;
      const res = await fulfillScan(id, payload);
      setPending((prev) => prev.filter((o) => (o._id || o.id) !== id));
      setCompleted((prev) => [{ ...res.data, mother: reporting.mother, orderedBy: reporting.orderedBy }, ...prev]);
      setReporting(null);
    } catch (err) {
      setReportError(err?.response?.data?.message || "Unable to save the report.");
    } finally {
      setIsReporting(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading scan requests...</p>
      </div>
    );
  }

  return (
    <div className="sd">
      <div className="sd-header">
        <div>
          <h1>Pending Scan Requests</h1>
          <p>{pending.length} {pending.length === 1 ? "request" : "requests"} awaiting a report</p>
        </div>
      </div>

      {error && <p style={{ color: "#C0392B", fontSize: 13.5 }}>{error}</p>}

      <div className="sd-card">
        {pending.length === 0 ? (
          <p className="cd-empty" style={{ textAlign: "center", padding: "40px 20px" }}>
            No pending scan requests right now.
          </p>
        ) : (
          <div className="lab-pending-list" style={{ padding: "18px 20px" }}>
            {pending.map((o) => (
              <div key={o._id || o.id} className="lab-pending-row">
                <div className="lab-pending-row__info">
                  <div className="sd-name-cell">
                    <span className="sd-avatar">{(o.mother?.name || "?").slice(0, 1).toUpperCase()}</span>
                    <div>
                      <div>
                        {o.mother?.name || "Unknown mother"}
                        {o.mother?.weekOfPregnancy != null ? ` — week ${o.mother.weekOfPregnancy}` : ""}
                      </div>
                      <div className="lab-mother-sub">
                        {o.scanType || "Obstetric Ultrasound"}
                        {o.indication ? ` — ${o.indication}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="lab-pending-row__meta">
                    Requested by {o.orderedBy?.name || "a clinician"} &middot; {o.requestDate ? new Date(o.requestDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "---"}
                  </div>
                </div>
                <div className="lab-pending-row__actions">
                  <button
                    type="button"
                    className="sd-register-btn lab-pending-row__enter-btn"
                    onClick={() => { setReportError(""); setReporting(o); }}
                  >
                    Enter Report
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="sd-card" style={{ marginTop: 20, padding: "18px 20px" }}>
        <h2 style={{ fontSize: 15, fontWeight: 700, color: "#0D1F3C", margin: "0 0 14px" }}>Recently Reported</h2>
        {completed.length === 0 ? (
          <p className="cd-empty" style={{ textAlign: "center", padding: "10px 0" }}>
            Nothing reported yet.
          </p>
        ) : (
          <div className="md-lab-visits">
            {completed.slice(0, 20).map((o) => (
              <div key={o._id || o.id} className="md-lab-visit">
                <div className="md-lab-visit__date">
                  {o.mother?.name || "Unknown mother"} &middot; {o.scanType || "Obstetric Ultrasound"} &middot; {o.reportedAt ? new Date(o.reportedAt).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "---"}
                </div>
                {o.report && <UltrasoundReportRows report={o.report} />}
              </div>
            ))}
          </div>
        )}
      </div>

      {reporting && (
        <ReportScanModal
          order={reporting}
          error={reportError}
          isSubmitting={isReporting}
          onClose={() => { setReportError(""); setReporting(null); }}
          onSubmit={handleReport}
        />
      )}
    </div>
  );
}

// Shared read-only rendering of a completed report, in the same row idiom
// the lab results use so the two portals read alike.
export function UltrasoundReportRows({ report }) {
  const fhrState = fetalHeartRateLabel(report.fetalHeartRate);
  return (
    <>
      <div className="md-lab-test-row">
        <span className="md-lab-test-row__name">Gestational Age</span>
        <span className="md-lab-test-row__result">{formatGestationalAge(report)}</span>
      </div>
      <div className="md-lab-test-row">
        <span className="md-lab-test-row__name">Fetal Heart Rate</span>
        <span className="md-lab-test-row__result">
          {report.fetalHeartRate != null ? `${report.fetalHeartRate} bpm` : "---"}
        </span>
        {fhrState && (
          <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + (fhrState === "Normal" ? "normal" : "abnormal")}>
            {fhrState.toLowerCase()}
          </span>
        )}
      </div>
      <div className="md-lab-test-row">
        <span className="md-lab-test-row__name">Amniotic Fluid</span>
        <span className="md-lab-test-row__result">{report.amnioticFluid || "---"}</span>
      </div>
      <div className="md-lab-test-row">
        <span className="md-lab-test-row__name">Placenta Position</span>
        <span className="md-lab-test-row__result">{report.placentaPosition || "---"}</span>
      </div>
      <div className="md-lab-test-row">
        <span className="md-lab-test-row__name">Fetal Presentation</span>
        <span className="md-lab-test-row__result">{report.fetalPresentation || "---"}</span>
      </div>
      {report.iugrSuspected && (
        <div className="md-lab-test-row">
          <span className="md-lab-test-row__name">IUGR suspected</span>
          <span className="md-lab-test-row__result">Growth restriction seen on scan</span>
          <span className="md-lab-test-row__flag md-lab-test-row__flag--abnormal">abnormal</span>
        </div>
      )}
      {report.conclusion && <p className="md-lab-visit__notes">{report.conclusion}</p>}
    </>
  );
}

/* ReportScanModal - the structured obstetric ultrasound report form */

function ReportScanModal({ order, onClose, error, isSubmitting, onSubmit }) {
  const [form, setForm] = useState({
    gestationalAgeWeeks: order.mother?.weekOfPregnancy != null ? String(order.mother.weekOfPregnancy) : "",
    gestationalAgeDays: "0",
    fetalHeartRate: "",
    amnioticFluid: AMNIOTIC_FLUID_OPTIONS[0],
    placentaPosition: PLACENTA_POSITION_OPTIONS[0],
    fetalPresentation: FETAL_PRESENTATION_OPTIONS[0],
    iugrSuspected: false,
    conclusion: "",
  });
  const [showErrors, setShowErrors] = useState(false);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  const weeks = parseFloat(form.gestationalAgeWeeks);
  const fhr = parseFloat(form.fetalHeartRate);
  const fhrState = fetalHeartRateLabel(fhr);
  const isReady =
    Number.isFinite(weeks) && weeks >= 4 && weeks <= 45 &&
    Number.isFinite(fhr) && fhr > 0 &&
    form.conclusion.trim().length > 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({
      report: {
        gestationalAgeWeeks: weeks,
        gestationalAgeDays: form.gestationalAgeDays === "" ? 0 : parseInt(form.gestationalAgeDays, 10),
        fetalHeartRate: fhr,
        amnioticFluid: form.amnioticFluid,
        placentaPosition: form.placentaPosition,
        fetalPresentation: form.fetalPresentation,
        iugrSuspected: form.iugrSuspected,
        conclusion: form.conclusion.trim(),
      },
    });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">Obstetric Ultrasound Report</h2>
            <p className="reg-modal__sub">
              For {order.mother?.name || "this mother"} - requested by {order.orderedBy?.name || "a clinician"}.
              {order.indication ? ` Indication: ${order.indication}` : ""}
            </p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={"reg-field" + (showErrors && !(Number.isFinite(weeks) && weeks >= 4 && weeks <= 45) ? " reg-field--error" : "")}>
              <span>Gestational Age — weeks <em>*</em></span>
              <input type="number" min="4" max="45" value={form.gestationalAgeWeeks}
                onChange={(e) => update("gestationalAgeWeeks", e.target.value)} placeholder="e.g. 22" />
            </label>
            <label className="reg-field">
              <span>Gestational Age — days</span>
              <input type="number" min="0" max="6" value={form.gestationalAgeDays}
                onChange={(e) => update("gestationalAgeDays", e.target.value)} placeholder="0–6" />
            </label>
            <label className={"reg-field" + (showErrors && !(Number.isFinite(fhr) && fhr > 0) ? " reg-field--error" : "")}>
              <span>Fetal Heart Rate (bpm) <em>*</em>{fhrState ? ` — ${fhrState}` : ""}</span>
              <input type="number" min="0" max="300" value={form.fetalHeartRate}
                onChange={(e) => update("fetalHeartRate", e.target.value)} placeholder="e.g. 145" />
            </label>
            <label className="reg-field">
              <span>Amniotic Fluid <em>*</em></span>
              <select value={form.amnioticFluid} onChange={(e) => update("amnioticFluid", e.target.value)}>
                {AMNIOTIC_FLUID_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
            <label className="reg-field">
              <span>Placenta Position <em>*</em></span>
              <select value={form.placentaPosition} onChange={(e) => update("placentaPosition", e.target.value)}>
                {PLACENTA_POSITION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
            <label className="reg-field">
              <span>Fetal Presentation <em>*</em></span>
              <select value={form.fetalPresentation} onChange={(e) => update("fetalPresentation", e.target.value)}>
                {FETAL_PRESENTATION_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          </div>

          {/* Findings that feed the doctor's pre-eclampsia assessment.
              Oligohydramnios needs no checkbox - it is captured by the
              Amniotic Fluid "Low (oligohydramnios)" option above. */}
          <label className="md-checkbox-row" style={{ margin: "4px 0 10px" }}>
            <input type="checkbox" checked={form.iugrSuspected}
              onChange={(e) => update("iugrSuspected", e.target.checked)} />
            <span>IUGR suspected (intrauterine growth restriction)</span>
          </label>

          <label className={"reg-field reg-field--full lab-notes-field" + (showErrors && !form.conclusion.trim() ? " reg-field--error" : "")}>
            <span>Conclusion <em>*</em></span>
            <textarea rows={3} value={form.conclusion} onChange={(e) => update("conclusion", e.target.value)}
              placeholder='e.g. "Single active fetus. Normal growth and fluid levels for gestational age."' required />
          </label>

          {showErrors && !isReady && (
            <p className="reg-error" role="alert">
              Enter the gestational age (4–45 weeks), fetal heart rate and a conclusion.
            </p>
          )}
          {error && <p className="reg-error" role="alert">{error}</p>}

          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? "Sending..." : "Send Report to Doctor"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
