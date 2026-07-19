// Obstetric ultrasound report options - must match the enums in
// backend/models/RadiologyOrder.js, since the strings are stored verbatim.

export const AMNIOTIC_FLUID_OPTIONS = ['Normal', 'Low (oligohydramnios)', 'High (polyhydramnios)'];
export const PLACENTA_POSITION_OPTIONS = ['Normal', 'Low-lying', 'Previa'];
export const FETAL_PRESENTATION_OPTIONS = ['Cephalic (head-down)', 'Breech (feet-first)', 'Transverse (sideways)'];

// Normal fetal heart rate band used only for the on-screen badge - the
// radiologist's conclusion, not this label, is the clinical statement.
export function fetalHeartRateLabel(bpm) {
  const n = Number(bpm);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n < 110) return 'Low';
  if (n > 160) return 'High';
  return 'Normal';
}

export function formatGestationalAge(report) {
  if (!report || report.gestationalAgeWeeks == null) return '---';
  const weeks = `${report.gestationalAgeWeeks} ${report.gestationalAgeWeeks === 1 ? 'week' : 'weeks'}`;
  if (!report.gestationalAgeDays) return weeks;
  return `${weeks}, ${report.gestationalAgeDays} ${report.gestationalAgeDays === 1 ? 'day' : 'days'}`;
}
