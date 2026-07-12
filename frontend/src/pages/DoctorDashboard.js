import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { getMyMothers } from "../services/api_clinician";
import "../components/StaffDashboard.css";
import "../components/ClinicianDetails.css";

function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const { clinician } = useOutletContext() || {};
  const [mothers, setMothers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    getMyMothers()
      .then((res) => { if (mounted) setMothers(res.data || []); })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem("mamatoto_clinician_token");
          navigate("/login");
          return;
        }
        setError(err?.response?.data?.message || "Unable to load your dashboard.");
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [navigate]);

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
      <div className="sd-header">
        <div>
          <h1>My Patients</h1>
          <p>
            {mothers.length} {mothers.length === 1 ? "mother" : "mothers"} assigned to your care
            {clinician?.specialty ? ` · ${clinician.specialty}` : ""}
          </p>
        </div>
      </div>

      {error && <p style={{ color: "#C0392B", fontSize: 13.5 }}>{error}</p>}

      <div className="sd-card">
        {mothers.length === 0 ? (
          <p className="cd-empty" style={{ textAlign: "center", padding: "40px 20px" }}>
            No mothers are currently assigned to you.
          </p>
        ) : (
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
        )}
      </div>
    </div>
  );
}
