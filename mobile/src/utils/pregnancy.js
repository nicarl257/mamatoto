// Small helpers shared by the dashboard + summary card. Kept out of the
// screen files so the "next visit" estimate and risk logic can be reused
// (e.g. by an alerts screen) without duplicating the math.

// WHO's focused-ANC model recommends contact at these gestational weeks.
// There's no "scheduled appointment" field in the data model today, so this
// is offered as a guideline, not a confirmed booking.
const ANC_CONTACT_WEEKS = [12, 20, 26, 30, 34, 36, 38, 40];

export function getNextAncContact(weekOfPregnancy, dueDate) {
  const week = Number(weekOfPregnancy);
  if (!week || !dueDate) return null;
  const nextWeek = ANC_CONTACT_WEEKS.find((w) => w > week);
  if (!nextWeek) return null;

  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return { week: nextWeek, date: null };

  // dueDate ≈ conception + 40 weeks, so any target week's date is
  // dueDate minus the remaining weeks to 40.
  const msPerDay = 24 * 60 * 60 * 1000;
  const targetDate = new Date(due.getTime() - (40 - nextWeek) * 7 * msPerDay);
  return { week: nextWeek, date: targetDate };
}

const RISK_THRESHOLDS = {
  heartRate: { low: 50, high: 100 },
  bloodOxygen: { low: 95 },
  stressLevel: { high: 70 },
  bodyTemperature: { low: 36.1, high: 37.8 },
};

// Simplified two-state badge for the summary card — the vitals grid below
// still shows per-vital detail via vitalState().
export function getRiskStatus(reading) {
  if (!reading) return 'unknown';
  if (reading.alerts?.some((a) => a.severity === 'high')) return 'attention';
  if (reading.alerts?.length) return 'attention';

  const { heartRate, bloodOxygen, stressLevel, bodyTemperature } = reading;
  const t = RISK_THRESHOLDS;
  if (heartRate != null && (heartRate > t.heartRate.high || heartRate < t.heartRate.low)) return 'attention';
  if (bloodOxygen != null && bloodOxygen < t.bloodOxygen.low) return 'attention';
  if (stressLevel != null && stressLevel > t.stressLevel.high) return 'attention';
  if (bodyTemperature != null && (bodyTemperature > t.bodyTemperature.high || bodyTemperature < t.bodyTemperature.low)) return 'attention';
  return 'normal';
}

export function vitalState(value, field) {
  if (value == null) return 'empty';
  const t = RISK_THRESHOLDS[field];
  if (!t) return 'normal';
  if (t.high != null && value > t.high) return 'danger';
  if (t.low != null && value < t.low) return field === 'heartRate' ? 'warning' : 'danger';
  return 'normal';
}
