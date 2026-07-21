// Shared between NurseDashboard.js and DoctorDashboard.js - both render the
// same "overdue follow-up" list, just backed by a different fetch (all open
// alerts for nurse vs. clinician-scoped ones for doctor). Purely
// presentational so each dashboard owns its own fetching/auth.
import "./MissedVisitsCard.css";

export function MissedVisitsCard({ alerts, onSelect }) {
  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="sd-card mvc">
      <div className="mvc__head">
        <h2>Missed Visits</h2>
        <span className="mvc__count">{alerts.length} overdue</span>
      </div>
      <div className="mvc__list">
        {alerts.map((a) => {
          const motherId = a.mother?._id || a.motherId;
          return (
            <div key={a._id} className="mvc__item" onClick={() => onSelect(motherId)}>
              <div>
                <strong>{a.mother?.name || a.motherName || "Unknown mother"}</strong>
                <span className="mvc__item-sub">
                  {a.daysOverdue != null ? `${a.daysOverdue} day${a.daysOverdue === 1 ? "" : "s"} overdue` : "Overdue"}
                </span>
              </div>
              <span className="mvc__chevron">&rsaquo;</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
