import { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getStaffApprovals, createStaffAccount, approveStaff, rejectStaff } from "../services/api";
import { STAFF_ROLES, roleLabel } from "../data/staffRoles";
import "./StaffDashboard.css";
import "./StaffLayout.css";
import "./StaffApprovals.css";

const STATUS_META = {
  pending:  { label: "Pending",  cls: "sd-status--monitor" },
  approved: { label: "Approved", cls: "sd-status--stable" },
  rejected: { label: "Rejected", cls: "sd-status--urgent" },
};

const TABS = ["pending", "approved", "rejected"];

const EMPTY_TEXT = {
  pending:  "Nobody is waiting for approval.",
  approved: "No approved staff yet.",
  rejected: "No rejected requests.",
};

const PAGE_SIZE = 5;

const ACCOUNT_ROLES = [
  ...STAFF_ROLES,
  { value: "admin", label: "Administrator", location: "admin", details: [] },
];

const EMPTY_ACCOUNT = {
  role: "",
  name: "",
  email: "",
  nationalId: "",
  phoneNumber: "",
  password: "",
  facilityName: "",
  facilityCounty: "",
  facilityLevel: "5",
  county: "",
  subCounty: "",
  details: {},
};

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function fmtDate(d) {
  if (!d) return "---";
  // Short form ("21 Sep") - this table has less room per column than most
  // (Applicant/Hospital carry two lines of text already), and the fixed
  // layout below wraps rather than overflows, so a shorter string keeps this
  // column from wrapping onto its own second line for no reason.
  return new Date(d).toLocaleDateString([], { day: "numeric", month: "short" });
}

export default function StaffApprovals() {
  // AppShell hands down { user, ... } - null until /auth/me has answered.
  const user = useOutletContext()?.user;
  const canManage = user?.role === "admin" || user?.role === "super_admin";

  const [rows, setRows]               = useState([]);
  const [loading, setLoading]         = useState(true);
  const [loadError, setLoadError]     = useState("");
  const [tab, setTab]                 = useState("pending");
  const [search, setSearch]           = useState("");
  const [page, setPage]               = useState(1);
  const [actingKey, setActingKey]     = useState(null);
  const [actionError, setActionError] = useState("");
  const [account, setAccount]         = useState(EMPTY_ACCOUNT);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountSuccess, setAccountSuccess] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await getStaffApprovals();
      setRows(res.data || []);
      setLoadError("");
    } catch (err) {
      setLoadError(err?.response?.data?.message || "Failed to load staff requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canManage) load();
  }, [canManage, load]);

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0 };
    rows.forEach((r) => { if (c[r.status] !== undefined) c[r.status] += 1; });
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (r.status !== tab) return false;
      if (!q) return true;
      return [r.name, r.email, r.nationalId, r.facility?.name, roleLabel(r.role)]
        .some((v) => (v || "").toLowerCase().includes(q));
    });
  }, [rows, tab, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [tab, search]);

  async function decide(row, action) {
    const message = action === "approve"
      ? `Approve ${row.name} as a ${roleLabel(row.role).toLowerCase()}? They will be able to sign in right away.`
      : `Reject ${row.name}'s request? They will not be able to sign in.`;
    if (!window.confirm(message)) return;

    setActingKey(`${row.kind}-${row.id}`);
    setActionError("");
    try {
      const res = await (action === "approve" ? approveStaff : rejectStaff)(row.kind, row.id);
      setRows((prev) => prev.map((r) => (r.kind === row.kind && r.id === row.id ? res.data : r)));
    } catch (err) {
      setActionError(err?.response?.data?.message || `Unable to ${action} ${row.name}.`);
      // Someone else may have decided it first - refresh so the row is honest.
      if ([404, 409].includes(err?.response?.status)) load();
    } finally {
      setActingKey(null);
    }
  }

  const accountRole = ACCOUNT_ROLES.find((item) => item.value === account.role);

  function updateAccount(key, value) {
    setAccount((prev) => ({ ...prev, [key]: value }));
    setAccountError("");
    setAccountSuccess("");
  }

  function updateAccountDetail(key, value) {
    setAccount((prev) => ({ ...prev, details: { ...prev.details, [key]: value } }));
    setAccountError("");
    setAccountSuccess("");
  }

  async function createAccount(event) {
    event.preventDefault();
    setAccountBusy(true);
    setAccountError("");
    setAccountSuccess("");
    const payload = {
      role: account.role,
      name: account.name,
      email: account.email,
      nationalId: account.nationalId,
      phoneNumber: account.phoneNumber,
      ...(accountRole?.value === "admin" ? { password: account.password } : {}),
      ...(accountRole?.location === "facility"
        ? {
            facility: { name: account.facilityName, county: account.facilityCounty, level: account.facilityLevel },
            ...account.details,
          }
        : { county: account.county, subCounty: account.subCounty, ...account.details }),
    };
    try {
      const res = await createStaffAccount(payload);
      setAccountSuccess(res.data?.message || "Account created and approved.");
      setAccount(EMPTY_ACCOUNT);
    } catch (err) {
      setAccountError(err?.response?.data?.message || "Could not create the account.");
    } finally {
      setAccountBusy(false);
    }
  }

  if (!user || (canManage && loading)) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading staff requests...</p>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="sd-loader">
        <p>Only administrators can approve staff.</p>
      </div>
    );
  }

  if (loadError && rows.length === 0) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{loadError}</p>
        <button onClick={() => { setLoading(true); load(); }}>Retry</button>
      </div>
    );
  }

  return (
    <div className="sd">
      <div className="sd-header">
        <div>
          <h1>Approve Staff</h1>
          <p>
            {counts.pending > 0
              ? `${counts.pending} ${counts.pending === 1 ? "person is" : "people are"} waiting for approval`
              : "Nobody is waiting for approval"}
          </p>
        </div>
      </div>

      {user.role === "super_admin" && (
        <section className="sa-create">
          <div className="sa-create__heading">
            <div>
              <h2>Create staff account</h2>
              <p>Creates an approved account immediately. The staff member signs in with National ID and phone.</p>
            </div>
          </div>
          <form className="sa-create__form" onSubmit={createAccount}>
            <label className="sa-field">
              <span>Role</span>
              <select value={account.role} onChange={(e) => updateAccount("role", e.target.value)} required>
                <option value="">Select a role</option>
                {ACCOUNT_ROLES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="sa-field"><span>Full name</span><input value={account.name} onChange={(e) => updateAccount("name", e.target.value)} required /></label>
            <label className="sa-field"><span>Email</span><input type="email" value={account.email} onChange={(e) => updateAccount("email", e.target.value)} required /></label>
            <label className="sa-field"><span>National ID</span><input value={account.nationalId} onChange={(e) => updateAccount("nationalId", e.target.value)} required /></label>
            <label className="sa-field"><span>Phone number</span><input type="tel" value={account.phoneNumber} onChange={(e) => updateAccount("phoneNumber", e.target.value)} placeholder="+254..." required /></label>
            {accountRole?.value === "admin" && (
              <label className="sa-field"><span>Initial password</span><input type="password" minLength="6" value={account.password} onChange={(e) => updateAccount("password", e.target.value)} required /></label>
            )}

            {accountRole?.location === "facility" && (
              <>
                <label className="sa-field"><span>Hospital name</span><input value={account.facilityName} onChange={(e) => updateAccount("facilityName", e.target.value)} required /></label>
                <label className="sa-field"><span>County</span><input value={account.facilityCounty} onChange={(e) => updateAccount("facilityCounty", e.target.value)} /></label>
                <label className="sa-field"><span>Hospital level</span><select value={account.facilityLevel} onChange={(e) => updateAccount("facilityLevel", e.target.value)}><option value="5">Level 5</option><option value="6">Level 6</option></select></label>
              </>
            )}

            {accountRole?.location === "community" && (
              <>
                <label className="sa-field"><span>County</span><input value={account.county} onChange={(e) => updateAccount("county", e.target.value)} required /></label>
                <label className="sa-field"><span>Sub-county</span><input value={account.subCounty} onChange={(e) => updateAccount("subCounty", e.target.value)} required /></label>
              </>
            )}

            {accountRole?.details.map(({ key, label, options }) => (
              <label className="sa-field" key={key}>
                <span>{label}</span>
                <select value={account.details[key] || ""} onChange={(e) => updateAccountDetail(key, e.target.value)} required>
                  <option value="">Select {label.toLowerCase()}</option>
                  {options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            ))}

            {accountError && <p className="sa-error" role="alert">{accountError}</p>}
            {accountSuccess && <p className="sa-success" role="status">{accountSuccess}</p>}
            <button type="submit" className="sa-btn sa-btn--approve" disabled={accountBusy || !accountRole}>
              {accountBusy ? "Creating..." : "Create account"}
            </button>
          </form>
        </section>
      )}

      <div className="sa-toolbar">
        <div className="staff-tabs">
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              className={"staff-tab" + (tab === key ? " is-active" : "")}
              onClick={() => setTab(key)}
            >
              {STATUS_META[key].label}
              <span className="sa-count">{counts[key]}</span>
            </button>
          ))}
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
            placeholder="Search name, ID, role or hospital"
          />
        </div>
      </div>

      {actionError && <p className="sa-error" role="alert">{actionError}</p>}

      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table sa-table">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Role</th>
                <th>Hospital</th>
                <th>ID / Phone</th>
                <th>Requested</th>
                <th>{tab === "pending" ? "Decision" : "Status"}</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan="6" className="sd-empty">
                    {search ? "No requests match your search." : EMPTY_TEXT[tab]}
                  </td>
                </tr>
              ) : (
                paged.map((row) => {
                  const key = `${row.kind}-${row.id}`;
                  const meta = STATUS_META[row.status] || STATUS_META.pending;
                  const detailText = Object.values(row.details || {}).filter(Boolean).join(" · ");
                  return (
                    <tr key={key}>
                      <td>
                        <div className="sd-name-cell">
                          <span className="sd-avatar">{getInitials(row.name)}</span>
                          <div>
                            {row.name}
                            <span className="sa-sub">{row.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {roleLabel(row.role)}
                        {detailText && <span className="sa-sub">{detailText}</span>}
                      </td>
                      <td>
                        {row.facility?.name || "---"}
                        {row.facility?.level && (
                          <span className="sa-sub">
                            Level {row.facility.level}{row.facility.county ? ` · ${row.facility.county} County` : ""}
                          </span>
                        )}
                      </td>
                      <td className="sd-mono">
                        {row.nationalId || "---"}
                        <span className="sa-sub sd-mono">{row.phone || "---"}</span>
                      </td>
                      <td>{fmtDate(row.createdAt)}</td>
                      <td>
                        {row.status === "pending" ? (
                          <div className="sa-actions">
                            <button
                              type="button"
                              className="sa-btn sa-btn--approve"
                              disabled={actingKey === key}
                              onClick={() => decide(row, "approve")}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="sa-btn sa-btn--reject"
                              disabled={actingKey === key}
                              onClick={() => decide(row, "reject")}
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className={"sd-status " + meta.cls}>{meta.label}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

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
    </div>
  );
}
