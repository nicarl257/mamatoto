import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { createCHW, deleteCHW, getCHWs, getMothers, updateCHW } from "../services/api";
import { COUNTY_SUBCOUNTIES, KENYA_COUNTIES } from "../data/kenyaCounties";
import "./StaffDashboard.css";
import "./CommunityWorkers.css";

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

const TOTAL_SUB_COUNTIES = Object.values(COUNTY_SUBCOUNTIES).reduce((sum, arr) => sum + arr.length, 0);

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

export default function CommunityWorkers() {
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const canManage = user?.role === "admin" || user?.role === "super_admin";

  const [chwList, setChwList]         = useState([]);
  const [mothers, setMothers]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState("");
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);
  const [showAdd, setShowAdd]         = useState(false);
  const [isCreating, setIsCreating]   = useState(false);
  const [createError, setCreateError] = useState("");
  const [editingCHW, setEditingCHW]   = useState(null);
  const [isUpdating, setIsUpdating]   = useState(false);
  const [updateError, setUpdateError] = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [chwRes, mothersRes] = await Promise.all([getCHWs(), getMothers()]);
        if (!mounted) return;
        setChwList(chwRes.data || []);
        setMothers(mothersRes.data || []);
      } catch (err) {
        if (mounted) setLoadError(err?.response?.data?.message || "Failed to load community health workers.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  const rows = useMemo(() =>
    chwList.map((chw) => {
      const id = chw._id || chw.id;
      const assignedCount = mothers.filter((m) => m.assignedCHW?.phone && m.assignedCHW.phone === chw.phone).length;
      return {
        id,
        raw:        chw,
        name:       chw.name || "Unnamed",
        initials:   getInitials(chw.name),
        nationalId: chw.nationalId || "---",
        phone:      chw.phone || "---",
        county:     chw.county || "---",
        subCounty:  chw.subCounty || "---",
        assignedCount,
        registered: chw.createdAt ? new Date(chw.createdAt).toISOString().split("T")[0] : "---",
      };
    }),
    [chwList, mothers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.phone.toLowerCase().includes(q) || r.nationalId.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search]);

  const coveredSubCounties = useMemo(
    () => new Set(chwList.map((c) => c.subCounty).filter(Boolean)).size,
    [chwList]
  );
  const coveragePct = TOTAL_SUB_COUNTIES ? Math.round((coveredSubCounties / TOTAL_SUB_COUNTIES) * 100) : 0;

  async function handleCreate(payload) {
    setIsCreating(true);
    setCreateError("");
    try {
      const res = await createCHW(payload);
      setChwList((prev) => [res.data, ...prev]);
      setShowAdd(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || "Unable to register community health worker.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleUpdate(payload) {
    const id = editingCHW._id || editingCHW.id;
    setIsUpdating(true);
    setUpdateError("");
    try {
      const res = await updateCHW(id, payload);
      setChwList((prev) => prev.map((c) => ((c._id || c.id) === id ? res.data : c)));
      setEditingCHW(null);
    } catch (err) {
      setUpdateError(err?.response?.data?.message || "Unable to update community health worker.");
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`Remove ${row.name} as a Community Health Worker?`)) return;
    try {
      await deleteCHW(row.id);
      setChwList((prev) => prev.filter((c) => (c._id || c.id) !== row.id));
    } catch (err) {
      alert(err?.response?.data?.message || "Failed to remove community health worker.");
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading community health workers...</p>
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

  const columnCount = canManage ? 8 : 7;

  return (
    <div className="sd">
      {/* Header */}
      <div className="sd-header">
        <div>
          <h1>Community Workers</h1>
          <p>{chwList.length} registered {chwList.length === 1 ? "worker" : "workers"}</p>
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
          Register New CHW
        </button>
      </div>

      {/* Sub-county coverage */}
      <div className="sd-card cw-coverage">
        <div className="cw-coverage__head">
          <div>
            <h2>Sub-County Coverage</h2>
            <p>{coveredSubCounties} of {TOTAL_SUB_COUNTIES} sub-counties have at least one registered CHW</p>
          </div>
          <span className="cw-coverage__pct">{coveragePct}%</span>
        </div>
        <div className="cw-coverage__track">
          <div className="cw-coverage__fill" style={{ width: coveragePct + "%" }} />
        </div>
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
          placeholder="Search by name, ID number, or phone"
        />
      </div>

      {/* Table */}
      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Full Name</th>
                <th>ID Number</th>
                <th>Phone</th>
                <th>County</th>
                <th>Sub-County</th>
                <th>Assigned Mothers</th>
                <th>Registered</th>
                {canManage && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="sd-empty">
                    {search ? "No community health workers match your search." : "No community health workers registered yet."}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr key={row.id} className="sd-row">
                    <td>
                      <div className="sd-name-cell">
                        <span className="sd-avatar">{row.initials}</span>
                        {row.name}
                      </div>
                    </td>
                    <td className="sd-mono">{row.nationalId}</td>
                    <td className="sd-mono">{row.phone}</td>
                    <td>{row.county}</td>
                    <td>{row.subCounty}</td>
                    <td>{row.assignedCount}</td>
                    <td>{row.registered}</td>
                    {canManage && (
                      <td>
                        <div className="sd-actions">
                          <button
                            className="sd-action-btn"
                            title="Edit"
                            onClick={() => { setUpdateError(""); setEditingCHW(row.raw); }}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                          </button>
                          <button className="sd-action-btn" title="Remove" onClick={() => handleDelete(row)}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="3 6 5 6 21 6"/>
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                              <path d="M10 11v6"/><path d="M14 11v6"/>
                              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                            </svg>
                          </button>
                        </div>
                      </td>
                    )}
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
        <CHWFormModal
          error={createError}
          isSubmitting={isCreating}
          onClose={() => { setCreateError(""); setShowAdd(false); }}
          onSubmit={handleCreate}
        />
      )}

      {/* Edit modal */}
      {editingCHW && (
        <CHWFormModal
          chw={editingCHW}
          error={updateError}
          isSubmitting={isUpdating}
          onClose={() => { setUpdateError(""); setEditingCHW(null); }}
          onSubmit={handleUpdate}
        />
      )}
    </div>
  );
}

/* ════════════════ CHWFormModal (shared by register + edit) ════════════════ */

function CHWFormModal({ chw, onClose, error, isSubmitting, onSubmit }) {
  const initialPhone = stripCountryCode(chw?.phone);
  const [form, setForm] = useState({
    name:        chw?.name || "",
    nationalId:  chw?.nationalId || "",
    countryCode: initialPhone.code,
    phoneDigits: initialPhone.digits,
    county:      chw?.county || "",
    subCounty:   chw?.subCounty || "",
  });
  const [showErrors, setShowErrors] = useState(false);

  function update(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "county") next.subCounty = "";
      return next;
    });
  }

  const isReady =
    form.name.trim() && form.nationalId.trim() && form.phoneDigits.trim() && form.county && form.subCounty.trim();

  const fe = showErrors ? {
    name:        !form.name.trim(),
    nationalId:  !form.nationalId.trim(),
    phoneDigits: !form.phoneDigits.trim(),
    county:      !form.county,
    subCounty:   !form.subCounty.trim(),
  } : {};

  function err(f) { return fe[f] ? " reg-field--error" : ""; }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({
      name:       form.name.trim(),
      nationalId: form.nationalId.trim(),
      phone:      form.countryCode + form.phoneDigits,
      county:     form.county,
      subCounty:  form.subCounty.trim(),
    });
  }

  const subCounties = COUNTY_SUBCOUNTIES[form.county] || [];

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">{chw ? "Edit Community Health Worker" : "Register New CHW"}</h2>
            <p className="reg-modal__sub">{chw ? "Update this CHW's details." : "Add a community health worker to the directory."}</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={"reg-field" + err("name")}>
              <span>Full Name <em>*</em></span>
              <input type="text" value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. James Kiptoo" />
            </label>
            <label className={"reg-field" + err("nationalId")}>
              <span>ID Number <em>*</em></span>
              <input type="text" inputMode="numeric" value={form.nationalId} onChange={(e) => update("nationalId", e.target.value.replace(/\D/g,""))} placeholder="e.g. 12345678" />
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
            <label className={"reg-field" + err("county")}>
              <span>County <em>*</em></span>
              <select value={form.county} onChange={(e) => update("county", e.target.value)}>
                <option value="">Select county</option>
                {KENYA_COUNTIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className={"reg-field" + err("subCounty")}>
              <span>Sub-County <em>*</em></span>
              <select value={form.subCounty} onChange={(e) => update("subCounty", e.target.value)} disabled={!form.county}>
                <option value="">{form.county ? "Select sub-county" : "Select county first"}</option>
                {subCounties.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
              </select>
            </label>
          </div>
          {showErrors && !isReady && <p className="reg-error" role="alert">Please fill in all required fields highlighted in red.</p>}
          {error && <p className="reg-error" role="alert">{error}</p>}
          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : chw ? "Save Changes" : "Save CHW"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
