import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { getMother, getLatestReading, getReadings, notifyMother } from "../services/api";
import "./MotherDetails.css";

function getStatus(reading) {
  if (!reading) return "monitor";
  if (reading.alerts?.some((a) => a.severity === "high")) return "urgent";
  if (reading.alerts?.length) return "monitor";
  if (reading.heartRate > 100 || reading.bloodOxygen < 95 || reading.bodyTemperature >= 38 || reading.stressLevel >= 65)
    return "urgent";
  return "stable";
}

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function getTrimester(week) {
  const w = Number(week);
  if (w <= 12) return { label: "1st Trimester", weeks: "Wks 1–12" };
  if (w <= 27) return { label: "2nd Trimester", weeks: "Wks 13–27" };
  return { label: "3rd Trimester", weeks: "Wks 28–42" };
}

function getDaysUntilDue(dueDate) {
  if (!dueDate) return null;
  return Math.ceil((new Date(dueDate) - Date.now()) / (1000 * 60 * 60 * 24));
}

function calcAge(dob) {
  if (!dob) return null;
  return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
}

const STATUS_LABELS  = { stable: "Stable", monitor: "Monitor", urgent: "Urgent" };
const RISK_MAP       = { stable: "Low", monitor: "Medium", urgent: "High" };
const RISK_CSS       = { stable: "low", monitor: "medium", urgent: "high" };

function buildAlerts(reading, mother) {
  const alerts = [];
  if (!reading) {
    alerts.push({ tone: "monitor", title: "Awaiting first reading", detail: "No health data has been recorded yet." });
    return alerts;
  }
  const [sys, dia] = String(reading.bloodPressure || "").split("/").map(Number);
  if (sys >= 140 || dia >= 90)
    alerts.push({ tone: "urgent", title: "Elevated blood pressure", detail: sys + "/" + dia + " mmHg exceeds pregnancy-safe threshold." });
  if (reading.bloodOxygen && reading.bloodOxygen < 95)
    alerts.push({ tone: "urgent", title: "Low oxygen saturation", detail: reading.bloodOxygen + "% SpO2 needs immediate confirmation." });
  if (reading.bodyTemperature && reading.bodyTemperature >= 38)
    alerts.push({ tone: "urgent", title: "Fever range temperature", detail: reading.bodyTemperature.toFixed(1) + "°C may indicate infection." });
  if (reading.heartRate && reading.heartRate > 100)
    alerts.push({ tone: "monitor", title: "Tachycardia watch", detail: reading.heartRate + " bpm above target band." });
  if (reading.stressLevel && reading.stressLevel >= 65)
    alerts.push({ tone: "monitor", title: "Stress index elevated", detail: "Score " + reading.stressLevel + "/100. Consider rest and follow-up." });
  if (reading.alerts?.length) {
    reading.alerts.forEach((a) =>
      alerts.push({ tone: a.severity === "high" ? "urgent" : "monitor", title: a.type?.replace(/_/g," ") || "Device alert", detail: a.message || "Review reading." })
    );
  }
  if (!alerts.length)
    alerts.push({ tone: "stable", title: "No active alerts", detail: "All vitals within current monitoring bands." });
  return alerts;
}

function generateClinicalNote(mother, reading, status) {
  if (!mother) return "";
  const week  = mother.weekOfPregnancy;
  const tri   = week ? getTrimester(week).label : "unknown trimester";
  const age   = mother.age || calcAge(mother.dateOfBirth) || "unknown";
  const hr    = reading?.heartRate  || "---";
  const spo2  = reading?.bloodOxygen || "---";
  const bp    = reading?.bloodPressure || "---/---";
  const daysLeft = getDaysUntilDue(mother.dueDate);
  return (
    "Patient " + mother.name + " is " + (week ? "at " + week + " weeks gestation" : "at unknown gestation") +
    " (" + tri + "), age " + age + ". " +
    "Latest vitals: HR " + hr + " bpm, SpO₂ " + spo2 + "%, BP " + bp + ". " +
    "Current monitoring status: " + STATUS_LABELS[status] + ". " +
    (daysLeft !== null ? (daysLeft > 0 ? "Due in " + daysLeft + " day" + (daysLeft === 1 ? "" : "s") + "." : "Overdue by " + Math.abs(daysLeft) + " day" + (Math.abs(daysLeft) === 1 ? "" : "s") + ".") : "") +
    (status === "urgent" ? " Recommend: confirm readings manually, left lateral rest, repeat BP in 15 min, escalate to obstetric clinician." :
     status === "monitor" ? " Recommend: continue monitoring, encourage hydration and rest, recheck trending metrics next round." :
     " Continue routine care and scheduled antenatal visits.")
  );
}

export default function MotherDetails() {
  const { id }   = useParams();
  const navigate = useNavigate();

  const [mother,   setMother]   = useState(null);
  const [reading,  setReading]  = useState(null);
  const [history,  setHistory]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState("");
  const [notifySt, setNotifySt] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [mRes, rRes, hRes] = await Promise.all([
          getMother(id),
          getLatestReading(id).catch(() => ({ data: null })),
          getReadings(id, { limit: 24 }).catch(() => ({ data: [] })),
        ]);
        if (!mounted) return;
        setMother(mRes.data);
        setReading(rRes.data);
        setHistory((hRes.data || []).slice().reverse());
      } catch (err) {
        if (mounted) setError(err?.response?.data?.message || "Unable to load mother profile.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [id]);

  const status = getStatus(reading);
  const alerts = useMemo(() => buildAlerts(reading, mother), [reading, mother]);

  const chartData = useMemo(() =>
    history.map((r) => {
      const d = r.timestamp || r.createdAt;
      const t = d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "---";
      return { time: t, hr: r.heartRate || 0, spo2: r.bloodOxygen || 0 };
    }),
    [history]
  );

  async function handleNotify() {
    if (!id) return;
    setNotifySt("sending");
    try {
      const res = await notifyMother(id);
      setNotifySt("Sent to " + res.data.sent + " contact" + (res.data.sent !== 1 ? "s" : ""));
    } catch {
      setNotifySt("Failed to send");
    } finally {
      setTimeout(() => setNotifySt(""), 4000);
    }
  }

  if (loading) {
    return (
      <div className="md-loader">
        <div className="md-loader__spinner" />
        <p>Loading mother profile...</p>
      </div>
    );
  }

  if (error || !mother) {
    return (
      <div className="md-loader">
        <p style={{ color: "#C0392B" }}>{error || "Mother not found."}</p>
        <button className="md-back-btn" onClick={() => navigate("/dashboard/patients")}>
          Back to Mothers
        </button>
      </div>
    );
  }

  const initials   = getInitials(mother.name);
  const tri        = mother.weekOfPregnancy ? getTrimester(mother.weekOfPregnancy) : null;
  const daysLeft   = getDaysUntilDue(mother.dueDate);
  const age        = mother.age || calcAge(mother.dateOfBirth);
  const clinicalNote = generateClinicalNote(mother, reading, status);

  const vitals = [
    {
      label: "Heart Rate",
      value: reading?.heartRate  ? reading.heartRate + " bpm"  : "---",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
        </svg>
      ),
      accent: "coral",
      state: reading?.heartRate > 100 ? "High" : reading?.heartRate ? "Normal" : null,
    },
    {
      label: "Blood Oxygen",
      value: reading?.bloodOxygen ? reading.bloodOxygen + " %" : "---",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>
        </svg>
      ),
      accent: "sky",
      state: reading?.bloodOxygen < 95 ? "Low" : reading?.bloodOxygen ? "Normal" : null,
    },
    {
      label: "Blood Pressure",
      value: reading?.bloodPressure || "---/---",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
        </svg>
      ),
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
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <path d="M8 15s1.5-2 4-2 4 2 4 2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>
        </svg>
      ),
      accent: "violet",
      state: reading?.stressLevel >= 65 ? "High" : reading?.stressLevel != null ? "Normal" : null,
    },
  ];

  return (
    <div className="md">
      {/* Back */}
      <button className="md-back" onClick={() => navigate("/dashboard/patients")}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back to Mothers
      </button>

      {/* Profile header */}
      <div className="md-profile-header">
        <div className="md-avatar">{initials}</div>
        <div className="md-profile-info">
          <div className="md-profile-title">
            <h1>{mother.name}</h1>
            <span className={"md-status-badge md-status-badge--" + status}>{STATUS_LABELS[status]}</span>
            <span className={"md-risk-badge md-risk-badge--" + RISK_CSS[status]}>{RISK_MAP[status]} Risk</span>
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
          <button
            className="md-notify-btn"
            onClick={handleNotify}
            disabled={notifySt === "sending"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            {notifySt || "Notify Contacts"}
          </button>
        </div>
      </div>

      {/* Vitals row */}
      <div className="md-vitals">
        {vitals.map((v) => (
          <div key={v.label} className={"md-vital md-vital--" + v.accent}>
            <div className="md-vital__icon">{v.icon}</div>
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

      {/* Main content grid */}
      <div className="md-content">
        {/* Left column */}
        <div className="md-col-left">

          {/* Demographics */}
          <div className="md-card">
            <h2 className="md-card__title">Demographics</h2>
            <div className="md-info-grid">
              <InfoRow label="Full Name"      value={mother.name} />
              <InfoRow label="National ID"    value={mother.nationalId || "---"} mono />
              <InfoRow label="Date of Birth"  value={mother.dateOfBirth ? new Date(mother.dateOfBirth).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" }) : "---"} />
              <InfoRow label="Age"            value={age ? age + " years" : "---"} />
              <InfoRow label="Phone"          value={mother.phoneNumber || "---"} mono />
              <InfoRow label="NHIF Number"    value={mother.nhifNumber || "---"} mono />
              <InfoRow label="Blood Group"    value={mother.bloodType || "---"} />
              <InfoRow label="County"         value={mother.county || "---"} />
              <InfoRow label="Sub-County"     value={mother.subCounty || "---"} />
            </div>
          </div>

          {/* Pregnancy */}
          <div className="md-card">
            <h2 className="md-card__title">Pregnancy Details</h2>
            <div className="md-info-grid">
              <InfoRow label="Gestational Week" value={mother.weekOfPregnancy ? "Week " + mother.weekOfPregnancy : "---"} />
              <InfoRow label="Trimester"         value={tri ? tri.label + " (" + tri.weeks + ")" : "---"} />
              <InfoRow label="Due Date"          value={mother.dueDate ? new Date(mother.dueDate).toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "---"} />
              <InfoRow label="Days Until Due"    value={daysLeft !== null ? (daysLeft > 0 ? daysLeft + " days" : daysLeft === 0 ? "Today" : "Overdue " + Math.abs(daysLeft) + " days") : "---"} />
            </div>
          </div>

          {/* Emergency contacts */}
          <div className="md-card">
            <h2 className="md-card__title">Emergency Contacts</h2>
            <div className="md-info-grid">
              <InfoRow label="Next of Kin"       value={mother.nextOfKinName || "---"} />
              <InfoRow label="NOK Phone"         value={mother.nextOfKinPhone || "---"} mono />
            </div>
          </div>

          {/* CHW + Device */}
          <div className="md-card">
            <h2 className="md-card__title">Care Assignment</h2>
            <div className="md-info-grid">
              <InfoRow label="Assigned CHW"   value={mother.assignedCHW?.name || "Not assigned"} />
              <InfoRow label="CHW Phone"      value={mother.assignedCHW?.phone || "---"} mono />
              <InfoRow label="Device ID"      value={mother.deviceId || "No device"} mono />
              <InfoRow label="Registered"     value={mother.createdAt ? formatDistanceToNow(new Date(mother.createdAt), { addSuffix: true }) : "---"} />
            </div>
          </div>

        </div>

        {/* Right column */}
        <div className="md-col-right">

          {/* Chart */}
          <div className="md-card md-card--chart">
            <div className="md-card__head">
              <h2 className="md-card__title">Heart Rate History</h2>
              <span className="md-card__sub">{history.length} readings</span>
            </div>
            <div className="md-chart-frame">
              {chartData.length === 0 ? (
                <div className="md-chart-empty">No readings recorded yet</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mdHrFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor="#ef6f6c" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#ef6f6c" stopOpacity={0.02}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#e8eef4" strokeDasharray="4 8"/>
                    <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 11 }}/>
                    <YAxis domain={[40, (max) => Math.max(max + 10, 120)]} tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 11 }} allowDecimals={false}/>
                    <Tooltip
                      contentStyle={{ border: "1px solid #dde6ed", borderRadius: 8, fontSize: 13 }}
                      formatter={(v) => [v + " bpm", "Heart Rate"]}
                    />
                    <Area type="monotone" dataKey="hr" stroke="#ef6f6c" strokeWidth={2.5} fill="url(#mdHrFill)" dot={{ fill: "#ef6f6c", r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }}/>
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Alerts */}
          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Active Alerts</h2>
              <span className="md-card__sub">{alerts.length} item{alerts.length !== 1 ? "s" : ""}</span>
            </div>
            <div className="md-alerts">
              {alerts.map((a, i) => (
                <div key={i} className={"md-alert md-alert--" + a.tone}>
                  <div className="md-alert__dot"/>
                  <div>
                    <strong>{a.title}</strong>
                    <p>{a.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Clinical note */}
          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">AI Clinical Summary</h2>
              <span className="md-card__badge">Auto-generated</span>
            </div>
            <p className="md-clinical-note">{clinicalNote}</p>
            <button className="md-copy-btn" onClick={() => navigator.clipboard?.writeText(clinicalNote)}>
              Copy to clipboard
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, mono }) {
  return (
    <div className="md-info-row">
      <span className="md-info-label">{label}</span>
      <span className={"md-info-value" + (mono ? " mono" : "")}>{value}</span>
    </div>
  );
}
