import { useEffect, useState } from "react";
import { useNavigate, useParams, useOutletContext } from "react-router-dom";
import { getNurse, approveNurse, rejectNurse } from "../services/api";
import "./StaffDashboard.css";
import "./ClinicianDetails.css";

const STATUS_META = {
  pending:  { label: "Pending",  cls: "sd-status--monitor" },
  approved: { label: "Approved", cls: "sd-status--stable" },
  rejected: { label: "Rejected", cls: "sd-status--urgent" },
};

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function fmtDate(d) {
  if (!d) return "---";
  return new Date(d).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
}

function InfoRow({ label, value }) {
  return (
    <div className="cd-info-row">
      <span className="cd-info-row__label">{label}</span>
      <span className="cd-info-row__value">{value || "---"}</span>
    </div>
  );
}

export default function NurseDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const canManage = user?.role === "admin" || user?.role === "super_admin";

  const [nurse, setNurse]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState("");
  const [isActioning, setIsActioning] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let mounted = true;
    getNurse(id)
      .then((res) => { if (mounted) setNurse(res.data); })
      .catch((err) => { if (mounted) setError(err?.response?.data?.message || "Unable to load nurse."); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [id]);

  async function handleApprove() {
    if (!window.confirm(`Approve ${nurse.name}'s account? They will be able to sign in right away.`)) return;
    setIsActioning(true);
    setActionError("");
    try {
      const res = await approveNurse(id);
      setNurse(res.data);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Unable to approve nurse.");
    } finally {
      setIsActioning(false);
    }
  }

  async function handleReject() {
    if (!window.confirm(`Reject ${nurse.name}'s account? They will not be able to sign in.`)) return;
    setIsActioning(true);
    setActionError("");
    try {
      const res = await rejectNurse(id);
      setNurse(res.data);
    } catch (err) {
      setActionError(err?.response?.data?.message || "Unable to reject nurse.");
    } finally {
      setIsActioning(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading nurse...</p>
      </div>
    );
  }

  if (error || !nurse) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{error || "Nurse not found."}</p>
        <button className="cd-back-btn" onClick={() => navigate("/dashboard/staff/nurses")}>
          Back to Nurses
        </button>
      </div>
    );
  }

  const meta = STATUS_META[nurse.approvalStatus] || STATUS_META.approved;

  return (
    <div className="sd">
      <button className="cd-back" onClick={() => navigate("/dashboard/staff/nurses")}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back to Nurses
      </button>

      <div className="cd-header">
        <div className="cd-avatar">{getInitials(nurse.name)}</div>
        <div className="cd-header__info">
          <h1>{nurse.name}</h1>
          <p>{nurse.email}</p>
          <p className="cd-header__phone">{nurse.phoneNumber || "---"} &middot; ID {nurse.nationalId || "---"}</p>
        </div>
        <span className={"sd-status " + meta.cls}>{meta.label}</span>
      </div>

      <div className="sd-card">
        <div className="cd-section-head">
          <div>
            <h2>Account details</h2>
            <p>What she submitted when creating her account</p>
          </div>
        </div>

        <InfoRow label="Full name" value={nurse.name} />
        <InfoRow label="Work email" value={nurse.email} />
        <InfoRow label="National ID number" value={nurse.nationalId} />
        <InfoRow label="Phone number" value={nurse.phoneNumber} />
        <InfoRow label="Registered" value={fmtDate(nurse.createdAt)} />

        {actionError && <p style={{ color: "#C0392B", fontSize: 13.5, marginTop: 14 }}>{actionError}</p>}

        {canManage && nurse.approvalStatus === "pending" && (
          <div style={{ display: "flex", gap: 12, padding: "20px 24px 24px", marginTop: 4, borderTop: "1px solid #eef1f4" }}>
            <button
              type="button"
              className="sd-register-btn"
              disabled={isActioning}
              onClick={handleApprove}
            >
              Approve
            </button>
            <button
              type="button"
              className="cd-back-btn"
              style={{ background: "#fdecea", color: "#C0392B", border: "1px solid #f5c6c2" }}
              disabled={isActioning}
              onClick={handleReject}
            >
              Reject
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
