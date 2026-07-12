import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useOutletContext } from "react-router-dom";
import { getClinician, getMothers, updateMother } from "../services/api";
import "./StaffDashboard.css";
import "./ClinicianDetails.css";

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

export default function ClinicianDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const canManage = user?.role === "admin" || user?.role === "super_admin";

  const [clinician, setClinician] = useState(null);
  const [mothers,   setMothers]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState("");
  const [showAssign, setShowAssign] = useState(false);
  const [busyId,    setBusyId]    = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [cRes, mRes] = await Promise.all([getClinician(id), getMothers()]);
        if (!mounted) return;
        setClinician(cRes.data);
        setMothers(mRes.data || []);
      } catch (err) {
        if (mounted) setError(err?.response?.data?.message || "Unable to load clinician.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [id]);

  const assignedMothers = useMemo(
    () => mothers.filter((m) => m.assignedClinician?.phone && clinician && m.assignedClinician.phone === clinician.phone),
    [mothers, clinician]
  );

  async function handleAssign(mother) {
    if (!clinician) return;
    const motherId = mother._id || mother.id;
    setBusyId(motherId);
    try {
      await updateMother(motherId, { assignedClinician: { name: clinician.name, phone: clinician.phone } });
      setMothers((prev) => prev.map((m) => ((m._id || m.id) === motherId
        ? { ...m, assignedClinician: { name: clinician.name, phone: clinician.phone } }
        : m)));
      setShowAssign(false);
    } catch (err) {
      alert(err?.response?.data?.message || "Failed to assign mother.");
    } finally {
      setBusyId("");
    }
  }

  async function handleUnassign(mother) {
    const motherId = mother._id || mother.id;
    if (!window.confirm(`Remove ${mother.name} from this clinician's caseload?`)) return;
    setBusyId(motherId);
    try {
      await updateMother(motherId, { assignedClinician: { name: "", phone: "" } });
      setMothers((prev) => prev.map((m) => ((m._id || m.id) === motherId
        ? { ...m, assignedClinician: { name: "", phone: "" } }
        : m)));
    } catch (err) {
      alert(err?.response?.data?.message || "Failed to unassign mother.");
    } finally {
      setBusyId("");
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading clinician...</p>
      </div>
    );
  }

  if (error || !clinician) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{error || "Clinician not found."}</p>
        <button className="cd-back-btn" onClick={() => navigate("/dashboard/staff/clinicians")}>
          Back to Clinicians
        </button>
      </div>
    );
  }

  return (
    <div className="sd">
      <button className="cd-back" onClick={() => navigate("/dashboard/staff/clinicians")}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back to Clinicians
      </button>

      <div className="cd-header">
        <div className="cd-avatar">{getInitials(clinician.name)}</div>
        <div className="cd-header__info">
          <h1>{clinician.name}</h1>
          <p>{clinician.specialty} &middot; {clinician.department}</p>
          <p className="cd-header__phone">{clinician.phone} &middot; ID {clinician.nationalId || "---"}</p>
        </div>
        <span className={"sd-status sd-status--" + (clinician.status === "Active" ? "stable" : "unmonitored")}>
          {clinician.status}
        </span>
      </div>

      <div className="sd-card">
        <div className="cd-section-head">
          <div>
            <h2>Assigned Mothers</h2>
            <p>{assignedMothers.length} {assignedMothers.length === 1 ? "mother" : "mothers"} in this clinician's caseload</p>
          </div>
          {canManage && (
            <button className="sd-register-btn" type="button" onClick={() => setShowAssign(true)}>
              + Assign Mother
            </button>
          )}
        </div>

        {assignedMothers.length === 0 ? (
          <p className="cd-empty">No mothers assigned yet.</p>
        ) : (
          <div className="sd-table-wrap">
            <table className="sd-table">
              <thead>
                <tr>
                  <th>Full Name</th>
                  <th>Week</th>
                  <th>Age</th>
                  <th>County</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {assignedMothers.map((m) => {
                  const motherId = m._id || m.id;
                  return (
                    <tr key={motherId} className="sd-row" onClick={() => navigate("/dashboard/patients/" + motherId)}>
                      <td>
                        <div className="sd-name-cell">
                          <span className="sd-avatar">{getInitials(m.name)}</span>
                          {m.name}
                        </div>
                      </td>
                      <td>{m.weekOfPregnancy ? "Wk " + m.weekOfPregnancy : "---"}</td>
                      <td>{m.age ?? "---"}</td>
                      <td>{m.county || "---"}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="sd-actions">
                          <button
                            className="sd-action-btn"
                            title="Open profile"
                            onClick={() => navigate("/dashboard/patients/" + motherId)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                              <circle cx="12" cy="12" r="3"/>
                            </svg>
                          </button>
                          {canManage && (
                            <button
                              className="sd-action-btn"
                              title="Remove from caseload"
                              disabled={busyId === motherId}
                              onClick={() => handleUnassign(m)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAssign && (
        <AssignMotherModal
          mothers={mothers}
          assignedPhone={clinician.phone}
          busyId={busyId}
          onClose={() => setShowAssign(false)}
          onAssign={handleAssign}
        />
      )}
    </div>
  );
}

/* ════════════════ AssignMotherModal ════════════════ */

function AssignMotherModal({ mothers, assignedPhone, busyId, onClose, onAssign }) {
  const [query, setQuery] = useState("");

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mothers
      .filter((m) => m.assignedClinician?.phone !== assignedPhone)
      .filter((m) => !q || (m.name || "").toLowerCase().includes(q))
      .slice(0, 50);
  }, [mothers, query, assignedPhone]);

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">Assign Mother</h2>
            <p className="reg-modal__sub">Add a mother to this clinician's caseload.</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <div className="reg-form">
          <input
            type="text"
            className="cd-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search mother by name..."
            autoFocus
          />
          <div className="cd-candidate-list">
            {candidates.length === 0 ? (
              <p className="cd-empty">No matching mothers.</p>
            ) : (
              candidates.map((m) => {
                const motherId = m._id || m.id;
                return (
                  <button
                    type="button"
                    key={motherId}
                    className="cd-candidate"
                    disabled={busyId === motherId}
                    onClick={() => onAssign(m)}
                  >
                    <div>
                      <strong>{m.name}</strong>
                      <span>{m.subCounty || m.county || "---"}</span>
                    </div>
                    {m.assignedClinician?.name && <span className="cd-candidate__note">Currently: {m.assignedClinician.name}</span>}
                  </button>
                );
              })
            )}
          </div>
          <div className="reg-actions">
            <button type="button" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}
