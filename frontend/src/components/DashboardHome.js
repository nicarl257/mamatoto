import { useEffect, useMemo, useState } from "react";
import { useOutletContext, useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from "recharts";
import { getCHWs, getLatestReading, getMothers } from "../services/api";
import "./DashboardHome.css";

function getStatus(reading) {
  if (!reading) return "unmonitored";
  if (reading.alerts?.some((a) => a.severity === "high")) return "urgent";
  if (reading.alerts?.length) return "monitor";
  if (reading.heartRate > 100 || reading.bloodOxygen < 95 || reading.bodyTemperature >= 38) return "urgent";
  return "stable";
}

function getTrimester(week) {
  const w = Number(week);
  if (w <= 12) return "First";
  if (w <= 27) return "Second";
  return "Third";
}

function isDueThisMonth(dueDate) {
  if (!dueDate) return false;
  const due = new Date(dueDate);
  const now = new Date();
  return due.getFullYear() === now.getFullYear() && due.getMonth() === now.getMonth();
}

function isDueSoon(dueDate) {
  if (!dueDate) return false;
  const diffDays = (new Date(dueDate) - Date.now()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= 28;
}

const STATUS_COLORS = { unmonitored: "#8aa2b0", stable: "#1A7A4A", monitor: "#E67E22", urgent: "#C0392B" };
const STATUS_LABELS = { unmonitored: "No Device Data", stable: "Stable", monitor: "Monitor", urgent: "Urgent" };
const TRIMESTER_COLORS = ["#35b6ba", "#2c5282", "#1a3a52"];

function StatCard({ label, value, sub, accent, icon, onClick }) {
  return (
    <div className={`dh-stat-card dh-stat-card--${accent}${onClick ? " dh-stat-card--link" : ""}`} onClick={onClick} role={onClick ? "button" : undefined} tabIndex={onClick ? 0 : undefined}>
      <div className="dh-stat-card__icon">{icon}</div>
      <div className="dh-stat-card__body">
        <span className="dh-stat-card__label">{label}</span>
        <span className="dh-stat-card__value">{value}</span>
        {sub && <span className="dh-stat-card__sub">{sub}</span>}
      </div>
    </div>
  );
}

export default function DashboardHome() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [mothers, setMothers]         = useState([]);
  const [readings, setReadings]       = useState({});
  const [chwCount, setChwCount]       = useState(0);
  const [loading, setLoading]         = useState(true);
  const [trendPeriod, setTrendPeriod] = useState("monthly");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [mothersRes, chwRes] = await Promise.all([getMothers(), getCHWs()]);
        const allMothers = mothersRes.data || [];
        if (!mounted) return;
        setMothers(allMothers);
        setChwCount(chwRes.data?.length || 0);
        const pairs = await Promise.all(
          allMothers.map(async (m) => {
            const id = m._id || m.id;
            try { const r = await getLatestReading(id); return [id, r.data]; }
            catch { return [id, null]; }
          })
        );
        if (mounted) setReadings(Object.fromEntries(pairs));
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  const stats = useMemo(() => {
    const total    = mothers.length;
    const urgent   = mothers.filter((m) => getStatus(readings[m._id || m.id]) === "urgent").length;
    const dueMonth = mothers.filter((m) => isDueThisMonth(m.dueDate)).length;
    return { total, urgent, dueMonth };
  }, [mothers, readings]);

  const trimesterData = useMemo(() => {
    const counts = { First: 0, Second: 0, Third: 0 };
    mothers.forEach((m) => { counts[getTrimester(m.weekOfPregnancy)]++; });
    return [
      { name: "1st Trimester (Wks 1-12)",  count: counts.First,  fill: TRIMESTER_COLORS[0] },
      { name: "2nd Trimester (Wks 13-27)", count: counts.Second, fill: TRIMESTER_COLORS[1] },
      { name: "3rd Trimester (Wks 28-42)", count: counts.Third,  fill: TRIMESTER_COLORS[2] },
    ];
  }, [mothers]);

  const statusData = useMemo(() => {
    const counts = { unmonitored: 0, stable: 0, monitor: 0, urgent: 0 };
    mothers.forEach((m) => { counts[getStatus(readings[m._id || m.id])]++; });
    return [
      { name: "Stable",         value: counts.stable,      fill: STATUS_COLORS.stable },
      { name: "Monitor",        value: counts.monitor,     fill: STATUS_COLORS.monitor },
      { name: "Urgent",         value: counts.urgent,      fill: STATUS_COLORS.urgent },
      { name: "No Device Data", value: counts.unmonitored, fill: STATUS_COLORS.unmonitored },
    ].filter((d) => d.value > 0);
  }, [mothers, readings]);

  const recentMothers = useMemo(() =>
    [...mothers].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 8),
    [mothers]
  );

  const dueSoon = useMemo(() =>
    mothers
      .filter((m) => isDueSoon(m.dueDate))
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
      .slice(0, 6),
    [mothers]
  );

  const trendData = useMemo(() => {
    const now = new Date();
    if (trendPeriod === "monthly") {
      const result = [];
      for (let i = 11; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end   = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        const count = mothers.filter((m) => {
          if (!m.createdAt) return false;
          const d = new Date(m.createdAt);
          return d >= start && d < end;
        }).length;
        result.push({ label: start.toLocaleDateString("en-KE", { month: "short", year: "2-digit" }), count });
      }
      return result;
    }
    if (trendPeriod === "weekly") {
      const result = [];
      for (let i = 7; i >= 0; i--) {
        const end   = new Date(now); end.setDate(now.getDate() - i * 7);
        const start = new Date(end); start.setDate(end.getDate() - 7);
        const count = mothers.filter((m) => {
          if (!m.createdAt) return false;
          const d = new Date(m.createdAt);
          return d >= start && d < end;
        }).length;
        result.push({ label: i === 0 ? "This wk" : i + "w ago", count });
      }
      return result;
    }
    // daily: last 14 days
    const result = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now); d.setDate(now.getDate() - i); d.setHours(0, 0, 0, 0);
      const next = new Date(d); next.setDate(d.getDate() + 1);
      const count = mothers.filter((m) => {
        if (!m.createdAt) return false;
        const cd = new Date(m.createdAt);
        return cd >= d && cd < next;
      }).length;
      result.push({ label: d.toLocaleDateString("en-KE", { day: "numeric", month: "short" }), count });
    }
    return result;
  }, [mothers, trendPeriod]);

  const firstName = user?.name?.split(" ")[0] || "there";

  if (loading) {
    return (
      <div className="dh-loading">
        <div className="dh-loading__spinner" />
        <p>Loading dashboard data...</p>
      </div>
    );
  }

  return (
    <div className="dh">
      <div className="dh-heading">
        <div>
          <h1>Dashboard</h1>
          <p>Welcome back, {firstName}. Here is today&#39;s maternal monitoring summary.</p>
        </div>
      </div>

      <div className="dh-stats">
        <StatCard label="Active Mothers" value={stats.total} sub="registered patients" accent="teal" onClick={() => navigate("/dashboard/patients")}
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></svg>}
        />
        <StatCard label="Urgent Now" value={stats.urgent} sub="need immediate attention" accent="red" onClick={() => navigate("/dashboard/patients")}
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>}
        />
        <StatCard label="Due This Month" value={stats.dueMonth} sub="approaching delivery" accent="amber"
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>}
        />
        <StatCard label="CHWs Registered" value={chwCount} sub="community health workers" accent="navy"
          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>}
        />
      </div>

      {/* Charts row */}
      <div className="dh-charts">
        <div className="dh-panel">
          <div className="dh-panel__head">
            <h2>Mothers by Trimester</h2>
            <span>{mothers.length} total</span>
          </div>
          <div className="dh-chart-frame">
            {mothers.length === 0 ? (
              <div className="dh-empty">No mothers registered yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trimesterData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid stroke="#e8eef4" strokeDasharray="4 8" vertical={false} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 12 }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ border: "1px solid #dde6ed", borderRadius: 8, fontSize: 13 }} formatter={(v) => [v, "Mothers"]} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {trimesterData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="dh-panel dh-panel--narrow">
          <div className="dh-panel__head">
            <h2>Current Status</h2>
            <span>All patients</span>
          </div>
          <div className="dh-chart-frame">
            {mothers.length === 0 ? (
              <div className="dh-empty">No data yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} cx="50%" cy="48%" innerRadius="55%" outerRadius="80%" paddingAngle={3} dataKey="value">
                    {statusData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Pie>
                  <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Tooltip formatter={(v, n) => [v, n]} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Active Mothers Trend + Due in Next 4 Weeks */}
      <div className="dh-trend">
        <div className="dh-panel">
          <div className="dh-panel__head">
            <h2>Active Mothers Trend</h2>
            <div className="dh-period-toggle">
              {["daily", "weekly", "monthly"].map((p) => (
                <button
                  key={p}
                  type="button"
                  className={"dh-period-btn" + (trendPeriod === p ? " dh-period-btn--active" : "")}
                  onClick={() => setTrendPeriod(p)}
                >
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="dh-chart-frame dh-chart-frame--tall">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 12, right: 16, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#35b6ba" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#35b6ba" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#e8eef4" strokeDasharray="4 8" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 11 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 11 }} allowDecimals={false} domain={[0, (max) => Math.max(max + Math.ceil(max * 0.25) + 1, 10)]} />
                <Tooltip
                  contentStyle={{ border: "1px solid #dde6ed", borderRadius: 8, fontSize: 13 }}
                  formatter={(v) => [v, "New registrations"]}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#35b6ba"
                  strokeWidth={2.5}
                  fill="url(#trendFill)"
                  dot={{ fill: "#35b6ba", r: 3, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: "#35b6ba" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="dh-panel dh-panel--narrow">
          <div className="dh-panel__head">
            <h2>Due in Next 4 Weeks</h2>
            <span>{dueSoon.length} mothers</span>
          </div>
          {dueSoon.length === 0 ? (
            <div className="dh-empty dh-empty--padded">No deliveries due in the next 4 weeks</div>
          ) : (
            <div className="dh-due-list">
              {dueSoon.map((m) => {
                const daysLeft = Math.ceil((new Date(m.dueDate) - Date.now()) / (1000 * 60 * 60 * 24));
                const initials = m.name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
                const id = m._id || m.id;
                const status = getStatus(readings[id]);
                return (
                  <div key={id} className="dh-due-row dh-due-row--clickable" onClick={() => navigate("/dashboard/patients/" + id)}>
                    <span className="dh-avatar">{initials}</span>
                    <div className="dh-due-info">
                      <strong>{m.name}</strong>
                      <span>Wk {m.weekOfPregnancy} &middot; {m.subCounty || m.county || "---"}</span>
                    </div>
                    <div className="dh-due-right">
                      <span className={"dh-days-badge" + (daysLeft <= 7 ? " urgent" : "")}>{daysLeft}d</span>
                      <span className={"dh-status-dot dh-status-dot--" + status} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recently Registered - full width */}
      <div className="dh-panel">
        <div className="dh-panel__head">
          <h2>Recently Registered</h2>
          <span>{recentMothers.length} shown</span>
        </div>
        {recentMothers.length === 0 ? (
          <div className="dh-empty dh-empty--padded">No mothers registered yet</div>
        ) : (
          <div className="dh-table-wrap">
            <table className="dh-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Week</th>
                  <th>Sub-County</th>
                  <th>Status</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {recentMothers.map((m) => {
                  const id = m._id || m.id;
                  const status = getStatus(readings[id]);
                  const initials = m.name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
                  return (
                    <tr key={id} className="dh-tr--clickable" onClick={() => navigate("/dashboard/patients/" + id)}>
                      <td>
                        <div className="dh-name-cell">
                          <span className="dh-avatar">{initials}</span>
                          {m.name}
                        </div>
                      </td>
                      <td>{m.weekOfPregnancy ? "Wk " + m.weekOfPregnancy : "---"}</td>
                      <td>{m.subCounty || "---"}</td>
                      <td>
                        <span className={"dh-status-badge dh-status-badge--" + status}>
                          {STATUS_LABELS[status]}
                        </span>
                      </td>
                      <td className="dh-muted">
                        {m.createdAt ? formatDistanceToNow(new Date(m.createdAt), { addSuffix: true }) : "---"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
