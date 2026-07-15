import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  getMotherMe,
  getMyLatestReading,
  getMyReadings,
  getMyLabs,
  getMyVisits,
  getMyPrescriptions,
} from "../services/api_mother";
import { useOraimoWatch } from "../services/bluetooth";
import "../components/StaffDashboard.css";
import "../components/MotherDetails.css";

const RISK_MAP = { unmonitored: "Unknown", stable: "Low", monitor: "Medium", urgent: "High" };

function getStatus(reading) {
  if (!reading) return "unmonitored";
  if (reading.alerts?.some((a) => a.severity === "high")) return "urgent";
  if (reading.alerts?.length) return "monitor";
  if (reading.heartRate > 100 || reading.bloodOxygen < 95 || reading.bodyTemperature >= 38 || reading.stressLevel >= 65)
    return "urgent";
  return "stable";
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

export default function MotherDashboard() {
  const navigate = useNavigate();

  const [mother, setMother] = useState(null);
  const [reading, setReading] = useState(null);
  const [history, setHistory] = useState([]);
  const [labVisits, setLabVisits] = useState([]);
  const [visits, setVisits] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewingVisit, setViewingVisit] = useState(null);

  const watch = useOraimoWatch(mother?._id);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      getMotherMe(),
      getMyLatestReading().catch(() => ({ data: null })),
      getMyReadings({ limit: 20 }).catch(() => ({ data: [] })),
      getMyLabs().catch(() => ({ data: [] })),
      getMyVisits().catch(() => ({ data: [] })),
      getMyPrescriptions().catch(() => ({ data: [] })),
    ])
      .then(([mRes, rRes, hRes, lRes, vRes, pRes]) => {
        if (!mounted) return;
        setMother(mRes.data);
        setReading(rRes.data);
        setHistory(hRes.data || []);
        setLabVisits(lRes.data || []);
        setVisits(vRes.data || []);
        setPrescriptions(pRes.data || []);
      })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401) {
          localStorage.removeItem("mamatoto_mother_token");
          navigate("/login");
          return;
        }
        setError(err?.response?.data?.message || "Unable to load your dashboard.");
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [navigate]);

  // Keep lab results fresh so a result the lab just posted shows up without a reload.
  useEffect(() => {
    const interval = setInterval(() => {
      getMyLabs().then((res) => setLabVisits(res.data || [])).catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading your dashboard...</p>
      </div>
    );
  }

  if (error || !mother) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{error || "We couldn't find your profile."}</p>
      </div>
    );
  }

  const age = mother.age || calcAge(mother.dateOfBirth);
  const status = getStatus(reading);
  const labVisitTarget = (status === "monitor" || status === "urgent") ? 11 : 8;
  const completedVisits = new Set(
    labVisits.map((v) => new Date(v.visitDate).toISOString().slice(0, 10))
  ).size;

  const vitals = [
    {
      label: "Heart Rate",
      value: (watch.liveVitals?.heartRate ?? reading?.heartRate) ? (watch.liveVitals?.heartRate ?? reading.heartRate) + " bpm" : "---",
      accent: "coral",
      state: reading?.heartRate > 100 ? "High" : reading?.heartRate ? "Normal" : null,
    },
    {
      label: "Blood Oxygen",
      value: (watch.liveVitals?.bloodOxygen ?? reading?.bloodOxygen) ? (watch.liveVitals?.bloodOxygen ?? reading.bloodOxygen) + " %" : "---",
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
    {
      label: "Stress Index",
      value: reading?.stressLevel != null ? reading.stressLevel + " /100" : "---",
      accent: "violet",
      state: reading?.stressLevel >= 65 ? "High" : reading?.stressLevel != null ? "Normal" : null,
    },
  ];

  return (
    <div className="md">
      <div className="md-profile-header">
        <div className="md-avatar">{mother.name ? mother.name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() : "M"}</div>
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
        <div className="md-header-actions">
          {watch.status === "connected" ? (
            <button className="md-notify-btn" onClick={watch.disconnect}>Disconnect Watch</button>
          ) : (
            <button className="md-notify-btn" onClick={watch.connect} disabled={watch.status === "connecting"}>
              {watch.status === "connecting" ? "Connecting…" : "Connect Watch"}
            </button>
          )}
        </div>
      </div>

      {watch.error && <p className="md-modal__error" style={{ margin: "0 0 16px" }}>{watch.error}</p>}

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

      <div className="md-content">
        <div className="md-col-left">

          <div className="md-card">
            <h2 className="md-card__title">My Details</h2>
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
            <h2 className="md-card__title">Care Team</h2>
            <div className="md-info-grid">
              <InfoRow label="Community Health Worker" value={mother.assignedCHW?.name || "Not assigned"} />
              <InfoRow label="CHW Phone"      value={mother.assignedCHW?.phone || "---"} mono />
              <InfoRow label="Doctor"         value={mother.assignedClinician?.name || "Not assigned"} />
              <InfoRow label="Doctor Phone"   value={mother.assignedClinician?.phone || "---"} mono />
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
              <p className="md-lab-empty">No vitals recorded yet. Connect your watch to start tracking.</p>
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
                          {lv.status === "ordered" ? "Awaiting result" : t.result}
                          {t.normalRange ? <span className="md-lab-test-row__range"> · {t.normalRange}</span> : null}
                        </span>
                        <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + (lv.status === "ordered" ? "pending" : t.status)}>
                          {lv.status === "ordered" ? "pending" : t.status}
                        </span>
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
            <h2 className="md-card__title">Prescriptions</h2>
            {prescriptions.length > 0 ? (
              <div className="md-lab-visits">
                {prescriptions.map((p) => (
                  <div key={p._id} className="md-lab-visit">
                    <div className="md-lab-visit__date">
                      {new Date(p.date).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                      {(p.prescribedBy?.name || p.prescribedByClinician?.name) ? ` — ${p.prescribedBy?.name || p.prescribedByClinician?.name}` : ""}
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
            <h2 className="md-card__title">Visit</h2>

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
              Based on <strong>{RISK_MAP[status]} preeclampsia risk</strong> — {labVisitTarget} visits recommended across the pregnancy.
            </p>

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
                    onClick={() => setViewingVisit(v)}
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
              <p className="md-lab-empty">No visits recorded yet.</p>
            )}
          </div>

        </div>
      </div>

      {viewingVisit && (
        <VisitSummaryModal visit={viewingVisit} onClose={() => setViewingVisit(null)} />
      )}
    </div>
  );
}

function VisitSummaryModal({ visit, onClose }) {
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
        <div className="md-modal__body">
          <div className="md-info-grid">
            <InfoRow label="Date" value={new Date(visit.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })} />
            <InfoRow label="Status" value={visit.status === "closed" ? "Closed" : "Open"} />
            {visit.closedAt && (
              <InfoRow label="Closed" value={new Date(visit.closedAt).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })} />
            )}
          </div>

          <p className="md-modal__section">Vitals &amp; Fetal Tracking</p>
          <div className="md-info-grid">
            <InfoRow label="Blood Pressure" value={visit.vitals?.systolicBP ? `${visit.vitals.systolicBP}/${visit.vitals.diastolicBP || "--"} mmHg` : "---"} />
            <InfoRow label="Weight" value={visit.vitals?.weight ? `${visit.vitals.weight} kg` : "---"} />
            <InfoRow label="Fundal Height" value={visit.vitals?.fundalHeight ? `${visit.vitals.fundalHeight} cm` : "---"} />
            <InfoRow label="Fetal Heart Rate" value={visit.vitals?.fetalHeartRate ? `${visit.vitals.fetalHeartRate} bpm` : "---"} />
            <InfoRow label="Presentation" value={visit.vitals?.presentation || "---"} />
          </div>

          <p className="md-modal__section">Preventive Care</p>
          <div className="md-info-grid">
            <InfoRow label="TT Dose"  value={visit.preventiveCare?.ttDose || "---"} />
            <InfoRow label="IFAS"     value={visit.preventiveCare?.ifasTablets ? `${visit.preventiveCare.ifasTablets} tablets` : "---"} />
            <InfoRow label="IPTp Dose" value={visit.preventiveCare?.iptpDose || "---"} />
            <InfoRow label="ITN Given" value={visit.preventiveCare?.itnGiven ? "Yes" : "No"} />
          </div>

          <p className="md-modal__section">What We Discussed</p>
          <p className="md-lab-visit__notes">{visit.notes || "No notes were recorded for this visit."}</p>

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
