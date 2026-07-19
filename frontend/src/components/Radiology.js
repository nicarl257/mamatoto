import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { createRadiologist, getRadiologists, updateRadiologist, getAllRadiologyOrders } from "../services/api";
import { formatGestationalAge } from "../data/radiology";
import "./StaffDashboard.css";
import "./MotherDetails.css";
import "./Laboratory.css";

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
  "Radiologist",
  "Sonographer",
  "Radiographer",
  "Imaging Technician",
];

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

const PAGE_SIZE = 8;

export default function Radiology() {
  const navigate = useNavigate();
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const canManage = user?.role === "admin" || user?.role === "super_admin";

  const [orders, setOrders]           = useState([]);
  const [radiologists, setRadiologists] = useState([]);
  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState("");
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);
  const [showAdd, setShowAdd]         = useState(false);
  const [isCreating, setIsCreating]   = useState(false);
  const [createError, setCreateError] = useState("");
  const [editingRadiologist, setEditingRadiologist] = useState(null);
  const [isUpdating, setIsUpdating]   = useState(false);
  const [updateError, setUpdateError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [ordersRes, radiologistsRes] = await Promise.all([getAllRadiologyOrders(), getRadiologists()]);
        if (!mounted) return;
        setOrders(ordersRes.data || []);
        setRadiologists(radiologistsRes.data || []);
      } catch (err) {
        if (mounted) setLoadError(err?.response?.data?.message || "Failed to load radiology records.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  // Keep the scan list fresh as doctors send requests and radiologists post
  // reports, without disturbing the current page/search or an open modal.
  useEffect(() => {
    const interval = setInterval(() => {
      getAllRadiologyOrders()
        .then((res) => setOrders(res.data || []))
        .catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, []);

  const pendingOrders = useMemo(() => orders.filter((o) => o.status === "requested"), [orders]);

  const rows = useMemo(() =>
    orders.filter((o) => o.status === "completed").map((o) => {
      const motherId = o.mother?._id || o.mother?.id || o.mother;
      return {
        id: o._id || o.id,
        motherId,
        motherName: o.mother?.name || "Unknown mother",
        motherLocation: [o.mother?.subCounty, o.mother?.county].filter(Boolean).join(", "),
        reportDate: o.reportedAt ? new Date(o.reportedAt).toISOString().split("T")[0] : "---",
        scanType: o.scanType || "Obstetric Ultrasound",
        gestationalAge: formatGestationalAge(o.report),
        presentation: o.report?.fetalPresentation || "---",
        placenta: o.report?.placentaPosition || "---",
        reportedBy: o.reportedBy?.name || "---",
      };
    }),
    [orders]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.motherName.toLowerCase().includes(q));
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search]);

  async function handleCreate(payload) {
    setIsCreating(true);
    setCreateError("");
    try {
      const res = await createRadiologist(payload);
      setRadiologists((prev) => [res.data, ...prev]);
      setShowAdd(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || "Unable to register radiologist.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleUpdate(payload) {
    const id = editingRadiologist._id || editingRadiologist.id;
    setIsUpdating(true);
    setUpdateError("");
    try {
      const res = await updateRadiologist(id, payload);
      setRadiologists((prev) => prev.map((r) => ((r._id || r.id) === id ? res.data : r)));
      setEditingRadiologist(null);
    } catch (err) {
      setUpdateError(err?.response?.data?.message || "Unable to update radiologist.");
    } finally {
      setIsUpdating(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading radiology records...</p>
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
          <h1>Radiology</h1>
          <p>
            {orders.length} scan {orders.length === 1 ? "request" : "requests"} &middot; {radiologists.length} registered {radiologists.length === 1 ? "radiologist" : "radiologists"}
          </p>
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
          Register New Radiologist
        </button>
      </div>

      {/* Pending scan requests - sent by doctors, awaiting the radiologist's
          report. Reports are entered on the radiologist portal, so this list
          is informational for admins. */}
      {pendingOrders.length > 0 && (
        <div className="sd-card lab-pending-card">
          <div className="sd-header lab-pending-card__head">
            <div>
              <h2>Pending Scan Requests</h2>
              <p>{pendingOrders.length} {pendingOrders.length === 1 ? "request" : "requests"} awaiting a report</p>
            </div>
          </div>
          <div className="lab-pending-list">
            {pendingOrders.map((o) => {
              const motherId = o.mother?._id || o.mother?.id || o.mother;
              return (
                <div key={o._id || o.id} className="lab-pending-row">
                  <div className="lab-pending-row__info">
                    <div className="sd-name-cell">
                      <span className="sd-avatar">{(o.mother?.name || "?").slice(0, 1).toUpperCase()}</span>
                      <div>
                        <div>{o.mother?.name || "Unknown mother"}</div>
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
                    {motherId && (
                      <button
                        className="sd-action-btn"
                        title="View mother profile"
                        onClick={() => navigate("/dashboard/patients/" + motherId)}
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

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
          placeholder="Search reports by mother name"
        />
      </div>

      {/* Completed reports table */}
      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Mother</th>
                <th>Report Date</th>
                <th>Scan</th>
                <th>Gestational Age</th>
                <th>Presentation</th>
                <th>Placenta</th>
                <th>Reported By</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan="8" className="sd-empty">
                    {search ? "No reports match your search." : "No ultrasound reports posted yet."}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr
                    key={row.id}
                    className="sd-row"
                    onClick={() => row.motherId && navigate("/dashboard/patients/" + row.motherId)}
                  >
                    <td>
                      <div className="sd-name-cell">
                        <span className="sd-avatar">{row.motherName.slice(0, 1).toUpperCase()}</span>
                        <div>
                          <div>{row.motherName}</div>
                          {row.motherLocation && <div className="lab-mother-sub">{row.motherLocation}</div>}
                        </div>
                      </div>
                    </td>
                    <td>{row.reportDate}</td>
                    <td>{row.scanType}</td>
                    <td>{row.gestationalAge}</td>
                    <td>{row.presentation}</td>
                    <td>{row.placenta}</td>
                    <td>{row.reportedBy}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="sd-actions">
                        <button
                          className="sd-action-btn"
                          title="View mother profile"
                          onClick={() => row.motherId && navigate("/dashboard/patients/" + row.motherId)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        </button>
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
            <button className="sd-page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
              Prev
            </button>
            <button className="sd-page-btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Radiologists roster */}
      <div className="sd-card" style={{ marginTop: 20 }}>
        <div className="sd-header lab-pending-card__head" style={{ padding: "18px 20px 0" }}>
          <div>
            <h2>Radiologists</h2>
            <p>{radiologists.length} registered {radiologists.length === 1 ? "radiologist" : "radiologists"}</p>
          </div>
        </div>
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>ID Number</th>
                <th>Name</th>
                <th>Qualification</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {radiologists.length === 0 ? (
                <tr>
                  <td colSpan="6" className="sd-empty">No radiologists registered yet.</td>
                </tr>
              ) : (
                radiologists.map((r) => {
                  const id = r._id || r.id;
                  return (
                    <tr key={id} className="sd-row">
                      <td className="sd-mono">{r.nationalId || "---"}</td>
                      <td>
                        <div className="sd-name-cell">
                          <span className="sd-avatar">{getInitials(r.name)}</span>
                          {r.name || "Unnamed"}
                        </div>
                      </td>
                      <td>{r.qualification || "---"}</td>
                      <td className="sd-mono">{r.phone || "---"}</td>
                      <td>
                        <span className={"sd-status sd-status--" + ((r.status || "Active") === "Active" ? "stable" : "unmonitored")}>
                          {r.status || "Active"}
                        </span>
                      </td>
                      <td>
                        <div className="sd-actions">
                          {canManage && (
                            <button
                              className="sd-action-btn"
                              title="Edit"
                              onClick={() => { setUpdateError(""); setEditingRadiologist(r); }}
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
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Register modal */}
      {showAdd && (
        <RadiologistFormModal
          error={createError}
          isSubmitting={isCreating}
          onClose={() => { setCreateError(""); setShowAdd(false); }}
          onSubmit={handleCreate}
        />
      )}

      {/* Edit modal */}
      {editingRadiologist && (
        <RadiologistFormModal
          radiologist={editingRadiologist}
          error={updateError}
          isSubmitting={isUpdating}
          onClose={() => { setUpdateError(""); setEditingRadiologist(null); }}
          onSubmit={handleUpdate}
        />
      )}
    </div>
  );
}

/* RadiologistFormModal (shared by register + edit) */

function RadiologistFormModal({ radiologist, onClose, error, isSubmitting, onSubmit }) {
  const initialPhone = stripCountryCode(radiologist?.phone);
  const [form, setForm] = useState({
    name:          radiologist?.name || "",
    nationalId:    radiologist?.nationalId || "",
    qualification: radiologist?.qualification || QUALIFICATIONS[0],
    countryCode:   initialPhone.code,
    phoneDigits:   initialPhone.digits,
  });
  const [showErrors, setShowErrors] = useState(false);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  const isReady =
    form.name.trim() && form.nationalId.trim() && form.qualification && form.phoneDigits.trim();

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
      phone:         form.countryCode + form.phoneDigits,
    });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">{radiologist ? "Edit Radiologist" : "Register New Radiologist"}</h2>
            <p className="reg-modal__sub">{radiologist ? "Update this radiologist's details." : "Add a radiologist to the imaging team. They sign in with their ID and phone number."}</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={"reg-field" + err("name")}>
              <span>Full Name <em>*</em></span>
              <input type="text" value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Daniel Otieno" />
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
              {isSubmitting ? "Saving..." : radiologist ? "Save Changes" : "Save Radiologist"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
