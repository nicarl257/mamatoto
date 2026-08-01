import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { getMothers, createMother, getMissedVisitAlerts, getCHWs, getLatestReadingsBatch } from "../services/api";
import { AddMotherModal } from "../components/StaffDashboard";
import { MissedVisitsCard } from "../components/MissedVisitsCard";
import DashboardOverview from "../components/DashboardOverview";
import "../components/StaffDashboard.css";
import "../components/ClinicianDetails.css";

const CHW_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
);

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function MotherTable({ mothers, emptyText, navigate }) {
  if (mothers.length === 0) {
    return (
      <p className="cd-empty" style={{ textAlign: "center", padding: "40px 20px" }}>
        {emptyText}
      </p>
    );
  }
  return (
    <div className="sd-table-wrap">
      <table className="sd-table">
        <thead>
          <tr>
            <th>Full Name</th>
            <th>Week</th>
            <th>Age</th>
            <th>County</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {mothers.map((m) => {
            const motherId = m._id || m.id;
            return (
              <tr
                key={motherId}
                className="sd-row"
                onClick={() => navigate("/nurse/mothers/" + motherId)}
              >
                <td>
                  <div className="sd-name-cell">
                    <span className="sd-avatar">{getInitials(m.name)}</span>
                    {m.name}
                  </div>
                </td>
                <td>{m.weekOfPregnancy ? "Wk " + m.weekOfPregnancy : "---"}</td>
                <td>{m.age ?? "---"}</td>
                <td>{m.county || "---"}</td>
                <td>&rsaquo;</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function NurseDashboard() {
  const navigate = useNavigate();
  const { nurse } = useOutletContext() || {};
  const missedVisitsRef = useRef(null);
  const [mothers, setMothers] = useState([]);
  const [readings, setReadings] = useState({});
  const [chwCount, setChwCount] = useState(0);
  const [missedVisits, setMissedVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [mothersRes, chwRes] = await Promise.all([getMothers(), getCHWs()]);
        const allMothers = mothersRes.data || [];
        if (!mounted) return;
        setMothers(allMothers);
        setChwCount(chwRes.data?.length || 0);
        const ids = allMothers.map((m) => m._id || m.id);
        const readingsRes = await getLatestReadingsBatch(ids);
        if (mounted) setReadings(readingsRes.data || {});
      } catch (err) {
        if (!mounted) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem("mamatoto_nurse_token");
          navigate("/login");
          return;
        }
        setError(err?.response?.data?.message || "Unable to load mothers.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [navigate]);

  useEffect(() => {
    let mounted = true;
    getMissedVisitAlerts()
      .then((res) => { if (mounted) setMissedVisits(res.data || []); })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  const filteredMothers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mothers;
    return mothers.filter((m) => (m.name || "").toLowerCase().includes(q));
  }, [mothers, search]);

  async function handleCreate(payload) {
    setIsCreating(true);
    setCreateError("");
    try {
      const res = await createMother(payload);
      setMothers((prev) => [res.data, ...prev]);
      setShowAdd(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || "Unable to register mother.");
    } finally {
      setIsCreating(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading mothers...</p>
      </div>
    );
  }

  return (
    <div className="sd">
      <DashboardOverview
        mothers={mothers}
        readings={readings}
        loading={false}
        title="Dashboard"
        subtitle={`Welcome back, ${(nurse?.name || "").split(" ")[0] || "there"}. Here is today's maternal monitoring summary.`}
        extraCard={{ label: "CHWs Registered", value: chwCount, sub: "community health workers", accent: "navy", icon: CHW_ICON }}
        missedVisitsCount={missedVisits.length}
        onOpenMother={(id) => navigate("/nurse/mothers/" + id)}
        onMissedVisitsClick={() => missedVisitsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
      />

      <div className="sd-header" style={{ marginTop: 8 }}>
        <div>
          <h1>Mothers</h1>
          <p>{filteredMothers.length} {filteredMothers.length === 1 ? "mother" : "mothers"} at your facility</p>
        </div>
        <button type="button" className="md-notify-btn" onClick={() => setShowAdd(true)}>
          + Register Mother
        </button>
      </div>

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

      {error && <p style={{ color: "#C0392B", fontSize: 13.5 }}>{error}</p>}

      <div ref={missedVisitsRef}>
        <MissedVisitsCard alerts={missedVisits} onSelect={(id) => navigate("/nurse/mothers/" + id)} />
      </div>

      <div className="sd-card">
        <MotherTable
          mothers={filteredMothers}
          navigate={navigate}
          emptyText={search ? "No mothers match your search." : "No mothers registered yet."}
        />
      </div>

      {showAdd && (
        <AddMotherModal
          error={createError}
          isSubmitting={isCreating}
          onClose={() => { setCreateError(""); setShowAdd(false); }}
          onSubmit={handleCreate}
        />
      )}
    </div>
  );
}
