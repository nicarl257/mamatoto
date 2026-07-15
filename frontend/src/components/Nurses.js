import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getNurses } from "../services/api";
import "./StaffDashboard.css";

const STATUS_META = {
  pending:  { label: "Pending",  cls: "sd-status--monitor" },
  approved: { label: "Approved", cls: "sd-status--stable" },
  rejected: { label: "Rejected", cls: "sd-status--urgent" },
};

const PAGE_SIZE = 5;

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function fmtDate(d) {
  if (!d) return "---";
  return new Date(d).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}

export default function Nurses() {
  const navigate = useNavigate();

  const [nurseList, setNurseList] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch]       = useState("");
  const [page, setPage]           = useState(1);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await getNurses();
        if (mounted) setNurseList(res.data || []);
      } catch (err) {
        if (mounted) setLoadError(err?.response?.data?.message || "Failed to load nurses.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  const rows = useMemo(() =>
    nurseList.map((n) => {
      const id = n._id || n.id;
      return {
        id,
        name:       n.name || "Unnamed",
        initials:   getInitials(n.name),
        email:      n.email || "---",
        nationalId: n.nationalId || "---",
        phone:      n.phoneNumber || "---",
        status:     n.approvalStatus || "approved",
        registered: n.createdAt,
      };
    }),
    [nurseList]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || r.nationalId.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search]);

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading nurses...</p>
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

  const pendingCount = rows.filter((r) => r.status === "pending").length;

  return (
    <div className="sd">
      <div className="sd-header">
        <div>
          <h1>Nurses</h1>
          <p>
            {nurseList.length} registered {nurseList.length === 1 ? "nurse" : "nurses"}
            {pendingCount > 0 ? ` · ${pendingCount} awaiting approval` : ""}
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
          placeholder="Search by name, email, or ID number"
        />
      </div>

      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>ID Number</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Registered</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan="6" className="sd-empty">
                    {search ? "No nurses match your search." : "No nurses registered yet."}
                  </td>
                </tr>
              ) : (
                paged.map((row) => {
                  const meta = STATUS_META[row.status] || STATUS_META.approved;
                  return (
                    <tr key={row.id} className="sd-row" onClick={() => navigate("/dashboard/staff/nurses/" + row.id)}>
                      <td>
                        <div className="sd-name-cell">
                          <span className="sd-avatar">{row.initials}</span>
                          {row.name}
                        </div>
                      </td>
                      <td>{row.email}</td>
                      <td className="sd-mono">{row.nationalId}</td>
                      <td className="sd-mono">{row.phone}</td>
                      <td><span className={"sd-status " + meta.cls}>{meta.label}</span></td>
                      <td>{fmtDate(row.registered)}</td>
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
