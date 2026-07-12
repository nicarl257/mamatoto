import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { createLabScientist, getLabScientists, updateLabScientist } from "../services/api";
import "./StaffDashboard.css";

const COUNTRY_CODES = [
  { code: "+254", label: "KE +254" },
  { code: "+256", label: "UG +256" },
  { code: "+255", label: "TZ +255" },
  { code: "+250", label: "RW +250" },
  { code: "+251", label: "ET +251" },
  { code: "+211", label: "SS +211" },
  { code: "+257", label: "BI +257" },
  { code: "+243", label: "CD +243" },
  { code: "+1",   label: "US +1"   },
  { code: "+44",  label: "GB +44"  },
];

const QUALIFICATIONS = [
  "Medical Lab Scientist",
  "Lab Technologist",
  "Lab Technician",
  "Phlebotomist",
  "Lab Assistant",
];

const DEPARTMENTS = ["Hematology", "Chemistry", "Microbiology", "Serology", "Blood Bank", "General"];

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function stripCountryCode(phone) {
  if (!phone) return { code: "+254", digits: "" };
  for (const { code } of COUNTRY_CODES) {
    if (phone.startsWith(code)) return { code, digits: phone.slice(code.length) };
  }
  return { code: "+254", digits: phone };
}

const PAGE_SIZE = 5;

export default function LabScientists() {
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const canManage = user?.role === "admin" || user?.role === "super_admin";

  const [labScientistList, setLabScientistList] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState("");
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);
  const [showAdd, setShowAdd]         = useState(false);
  const [isCreating, setIsCreating]   = useState(false);
  const [createError, setCreateError] = useState("");
  const [editingLabScientist, setEditingLabScientist] = useState(null);
  const [isUpdating, setIsUpdating]   = useState(false);
  const [updateError, setUpdateError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await getLabScientists();
        if (!mounted) return;
        setLabScientistList(res.data || []);
      } catch (err) {
        if (mounted) setLoadError(err?.response?.data?.message || "Failed to load lab scientists.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  const rows = useMemo(() =>
    labScientistList.map((s) => {
      const id = s._id || s.id;
      return {
        id,
        raw:           s,
        name:          s.name || "Unnamed",
        initials:      getInitials(s.name),
        nationalId:    s.nationalId || "---",
        qualification: s.qualification || "---",
        department:    s.department || "---",
        phone:         s.phone || "---",
        status:        s.status || "Active",
      };
    }),
    [labScientistList]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.qualification.toLowerCase().includes(q) || r.department.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search]);

  async function handleCreate(payload) {
    setIsCreating(true);
    setCreateError("");
    try {
      const res = await createLabScientist(payload);
      setLabScientistList((prev) => [res.data, ...prev]);
      setShowAdd(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || "Unable to register lab scientist.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleUpdate(payload) {
    const id = editingLabScientist._id || editingLabScientist.id;
    setIsUpdating(true);
    setUpdateError("");
    try {
      const res = await updateLabScientist(id, payload);
      setLabScientistList((prev) => prev.map((s) => ((s._id || s.id) === id ? res.data : s)));
      setEditingLabScientist(null);
    } catch (err) {
      setUpdateError(err?.response?.data?.message || "Unable to update lab scientist.");
    } finally {
      setIsUpdating(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading lab scientists...</p>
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
          <h1>Lab Scientists</h1>
          <p>{labScientistList.length} registered {labScientistList.length === 1 ? "lab scientist" : "lab scientists"}</p>
        </div>
        <button
          className="sd-register-btn"
          type="button"
          onClick={() => { setCreateError(""); setShowAdd(true); }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="8.5" cy="7" r="4"/>
            <line x1="20" y1="8" x2="20" y2="14"/>
            <line x1="23" y1="11" x2="17" y2="11"/>
          </svg>
          Register New Lab Scientist
        </button>
      </div>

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
          placeholder="Search by name, qualification, or department"
        />
      </div>

      {/* Table */}
      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>ID Number</th>
                <th>Name</th>
                <th>Qualification</th>
                <th>Department</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan="7" className="sd-empty">
                    {search ? "No lab scientists match your search." : "No lab scientists registered yet."}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr key={row.id} className="sd-row">
                    <td className="sd-mono">{row.nationalId}</td>
                    <td>
                      <div className="sd-name-cell">
                        <span className="sd-avatar">{row.initials}</span>
                        {row.name}
                      </div>
                    </td>
                    <td>{row.qualification}</td>
                    <td>{row.department}</td>
                    <td className="sd-mono">{row.phone}</td>
                    <td>
                      <span className={"sd-status sd-status--" + (row.status === "Active" ? "stable" : "unmonitored")}>
                        {row.status}
                      </span>
                    </td>
                    <td>
                      <div className="sd-actions">
                        {canManage && (
                          <button
                            className="sd-action-btn"
                            title="Edit"
                            onClick={() => { setUpdateError(""); setEditingLabScientist(row.raw); }}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                          </button>
                        )}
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
            <button
              className="sd-page-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
              Prev
            </button>
            <button
              className="sd-page-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Register modal */}
      {showAdd && (
        <LabScientistFormModal
          error={createError}
          isSubmitting={isCreating}
          onClose={() => { setCreateError(""); setShowAdd(false); }}
          onSubmit={handleCreate}
        />
      )}

      {/* Edit modal */}
      {editingLabScientist && (
        <LabScientistFormModal
          labScientist={editingLabScientist}
          error={updateError}
          isSubmitting={isUpdating}
          onClose={() => { setUpdateError(""); setEditingLabScientist(null); }}
          onSubmit={handleUpdate}
        />
      )}
    </div>
  );
}

/* ════════════════ LabScientistFormModal (shared by register + edit) ════════════════ */

function LabScientistFormModal({ labScientist, onClose, error, isSubmitting, onSubmit }) {
  const initialPhone = stripCountryCode(labScientist?.phone);
  const [form, setForm] = useState({
    name:          labScientist?.name || "",
    nationalId:    labScientist?.nationalId || "",
    qualification: labScientist?.qualification || QUALIFICATIONS[0],
    department:    labScientist?.department || DEPARTMENTS[0],
    countryCode:   initialPhone.code,
    phoneDigits:   initialPhone.digits,
  });
  const [showErrors, setShowErrors] = useState(false);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  const isReady =
    form.name.trim() && form.nationalId.trim() && form.qualification && form.department && form.phoneDigits.trim();

  const fe = showErrors ? {
    name:        !form.name.trim(),
    nationalId:  !form.nationalId.trim(),
    phoneDigits: !form.phoneDigits.trim(),
  } : {};

  function err(f) { return fe[f] ? " reg-field--error" : ""; }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({
      name:          form.name.trim(),
      nationalId:    form.nationalId.trim(),
      qualification: form.qualification,
      department:    form.department,
      phone:         form.countryCode + form.phoneDigits,
    });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">{labScientist ? "Edit Lab Scientist" : "Register New Lab Scientist"}</h2>
            <p className="reg-modal__sub">{labScientist ? "Update this lab scientist's details." : "Add a lab scientist to the staff directory."}</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={"reg-field" + err("name")}>
              <span>Full Name <em>*</em></span>
              <input type="text" value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Grace Mwangi" />
            </label>
            <label className={"reg-field" + err("nationalId")}>
              <span>ID Number <em>*</em></span>
              <input type="text" inputMode="numeric" value={form.nationalId} onChange={(e) => update("nationalId", e.target.value.replace(/\D/g,""))} placeholder="e.g. 12345678" />
            </label>
            <label className="reg-field">
              <span>Qualification <em>*</em></span>
              <select value={form.qualification} onChange={(e) => update("qualification", e.target.value)}>
                {QUALIFICATIONS.map((q) => <option key={q} value={q}>{q}</option>)}
              </select>
            </label>
            <label className="reg-field">
              <span>Department <em>*</em></span>
              <select value={form.department} onChange={(e) => update("department", e.target.value)}>
                {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className={"reg-field" + err("phoneDigits")}>
              <span>Phone Number <em>*</em></span>
              <div className="reg-prefixed">
                <select className="reg-country-select" value={form.countryCode} onChange={(e) => update("countryCode", e.target.value)}>
                  {COUNTRY_CODES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
                <input type="tel" inputMode="numeric" value={form.phoneDigits} onChange={(e) => update("phoneDigits", e.target.value.replace(/\D/g,""))} placeholder="712 345 678" />
              </div>
            </label>
          </div>
          {showErrors && !isReady && <p className="reg-error" role="alert">Please fill in all required fields highlighted in red.</p>}
          {error && <p className="reg-error" role="alert">{error}</p>}
          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : labScientist ? "Save Changes" : "Save Lab Scientist"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
