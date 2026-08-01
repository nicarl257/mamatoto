import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { getMyMothers, getMyMissedVisitAlerts, getMyLatestReadingsBatch } from "../services/api_clinician";
import { MissedVisitsCard } from "../components/MissedVisitsCard";
import DashboardOverview from "../components/DashboardOverview";
import "../components/StaffDashboard.css";
import "../components/ClinicianDetails.css";

const PAST_PATIENTS_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></svg>
);

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function PatientTable({ mothers, emptyText, navigate }) {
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
                onClick={() => navigate("/doctor/mothers/" + motherId)}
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

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const { clinician } = useOutletContext() || {};
  const missedVisitsRef = useRef(null);
  const [mothers, setMothers] = useState([]);
  const [readings, setReadings] = useState({});
  const [missedVisits, setMissedVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [mothersRes, readingsRes] = await Promise.all([getMyMothers(), getMyLatestReadingsBatch()]);
        if (!mounted) return;
        setMothers(mothersRes.data || []);
        setReadings(readingsRes.data || {});
      } catch (err) {
        if (!mounted) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem("mamatoto_clinician_token");
          navigate("/login");
          return;
        }
        setError(err?.response?.data?.message || "Unable to load your dashboard.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [navigate]);

  useEffect(() => {
    let mounted = true;
    getMyMissedVisitAlerts()
      .then((res) => { if (mounted) setMissedVisits(res.data || []); })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  const filteredMothers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mothers;
    return mothers.filter((m) => (m.name || "").toLowerCase().includes(q));
  }, [mothers, search]);

  const currentPatients = useMemo(() => filteredMothers.filter((m) => !m.hasClosedVisit), [filteredMothers]);
  const pastPatients     = useMemo(() => filteredMothers.filter((m) => m.hasClosedVisit), [filteredMothers]);

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading your dashboard...</p>
      </div>
    );
  }

  return (
    <div className="sd">
      <DashboardOverview
        mothers={currentPatients}
        readings={readings}
        loading={false}
        title="Dashboard"
        subtitle={`Welcome back, Dr. ${(clinician?.name || "").split(" ").pop() || ""}. Here is today's maternal monitoring summary.`}
        activeLabel="My Patients"
        extraCard={{ label: "Past Patients", value: pastPatients.length, sub: "closed visits", accent: "navy", icon: PAST_PATIENTS_ICON }}
        missedVisitsCount={missedVisits.length}
        onOpenMother={(id) => navigate("/doctor/mothers/" + id)}
        onMissedVisitsClick={() => missedVisitsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
      />

      <div className="sd-header" style={{ marginTop: 8 }}>
        <div>
          <h1>My Patients</h1>
          <p>
            {currentPatients.length} {currentPatients.length === 1 ? "mother" : "mothers"} assigned to your care
            {clinician?.specialty ? ` · ${clinician.specialty}` : ""}
          </p>
        </div>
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
        <MissedVisitsCard alerts={missedVisits} onSelect={(id) => navigate("/doctor/mothers/" + id)} />
      </div>

      <div className="sd-card">
        <PatientTable
          mothers={currentPatients}
          navigate={navigate}
          emptyText={search ? "No mothers match your search." : "No mothers are currently assigned to you."}
        />
      </div>

      <div className="sd-header" style={{ marginTop: 8 }}>
        <div>
          <h1 style={{ fontSize: 18 }}>Past Patients</h1>
          <p>{pastPatients.length} {pastPatients.length === 1 ? "mother" : "mothers"} you've completed a visit with</p>
        </div>
      </div>

      <div className="sd-card">
        <PatientTable
          mothers={pastPatients}
          navigate={navigate}
          emptyText={search ? "No mothers match your search." : "No past patients yet - they'll appear here once you close a visit."}
        />
      </div>
    </div>
  );
}
