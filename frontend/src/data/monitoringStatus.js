// Single source of truth for a mother's live monitoring status.
//
// This used to be copy-pasted into five files (StaffDashboard, DashboardHome,
// MotherDetails, DoctorMotherView, MotherDashboard) and had already drifted -
// DashboardHome's copy was missing the stressLevel check, so the facility
// dashboard could call a mother "Stable" that the registry called "Urgent".
// Import from here rather than reintroducing a local copy.

// How long a device may go quiet before we stop trusting its last reading.
// The band measures on a roughly 18-second cycle, so 30 minutes is far past
// any normal gap and means it is genuinely not measuring - off the wrist,
// charging, out of range, or flat. Mirrors DEVICE_OFFLINE_AFTER_MS in
// backend/services/deviceMonitor.js; keep the two in step.
export const STALE_AFTER_MS = 30 * 60 * 1000;

export const STATUS_LABELS = {
  unmonitored: "No Device Data",
  stale: "Not Measuring",
  stable: "Stable",
  monitor: "Monitor",
  urgent: "Urgent",
};

export const STATUS_COLORS = {
  unmonitored: "#8aa2b0",
  stale: "#8aa2b0",
  stable: "#1A7A4A",
  monitor: "#E67E22",
  urgent: "#C0392B",
};

export function getReadingAgeMs(reading, now = Date.now()) {
  const ts = reading?.createdAt || reading?.timestamp;
  if (!ts) return null;
  const parsed = new Date(ts).getTime();
  return Number.isFinite(parsed) ? now - parsed : null;
}

export function isStale(reading, now = Date.now()) {
  const age = getReadingAgeMs(reading, now);
  return age != null && age > STALE_AFTER_MS;
}

/**
 * Staleness is checked BEFORE the content of the reading, deliberately.
 *
 * The status column answers "what do we know about her right now", and a
 * reading from three hours ago answers that no better when it was alarming
 * than when it was reassuring - claiming "Urgent" off stale data is the same
 * class of error as claiming "Stable", which is the bug this replaced. Any
 * high-severity alert already fired its SMS at the time it was recorded, so
 * nothing is lost by no longer restating it here.
 */
export function getStatus(reading, now = Date.now()) {
  if (!reading) return "unmonitored";
  if (isStale(reading, now)) return "stale";
  if (reading.alerts?.some((a) => a.severity === "high")) return "urgent";
  if (reading.alerts?.length) return "monitor";
  if (
    reading.heartRate > 100 ||
    reading.bloodOxygen < 95 ||
    reading.bodyTemperature >= 38 ||
    reading.stressLevel >= 65
  ) {
    return "urgent";
  }
  return "stable";
}

// "4 min ago" / "2 h ago" - the registry only ever rendered a bare date, so
// there was no way to tell a reading from 30 seconds ago from one at 6am.
export function formatAge(reading, now = Date.now()) {
  const age = getReadingAgeMs(reading, now);
  if (age == null) return "No data";
  const minutes = Math.floor(age / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}
