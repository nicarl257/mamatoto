// Week-by-week estimated fetal weight/length (population averages, based on
// standard fetal growth references) + a one-line clinical development note.
// Purely informational - not a substitute for measurements taken at ANC
// visits. Keyed by week of pregnancy; getBabyDevelopment() clamps to the
// nearest week we have data for.
const WEEKS = {
  4:  { lengthCm: 0.2,  weightG: null, note: 'The neural tube, which becomes the brain and spine, is starting to form.' },
  6:  { lengthCm: 0.4,  weightG: null, note: 'A heartbeat can often be detected around now.' },
  8:  { lengthCm: 1.6,  weightG: 1,    note: 'Fingers and toes are starting to form.' },
  10: { lengthCm: 3.1,  weightG: 4,    note: 'Vital organs are formed and beginning to function.' },
  12: { lengthCm: 5.4,  weightG: 14,   note: 'Reflexes are developing - movement may begin.' },
  14: { lengthCm: 8.7,  weightG: 43,   note: 'Facial muscle movement, including squinting and frowning, begins.' },
  16: { lengthCm: 11.6, weightG: 100,  note: 'Bones are hardening, and baby can hear muffled sounds.' },
  18: { lengthCm: 14.2, weightG: 190,  note: 'Fetal movement may become perceptible to the mother.' },
  20: { lengthCm: 16.4, weightG: 300,  note: 'Halfway point - sleep and wake cycles are developing.' },
  22: { lengthCm: 27.8, weightG: 430,  note: 'Eyebrows and eyelids are fully formed.' },
  24: { lengthCm: 30.0, weightG: 600,  note: 'Lungs are developing branching airways.' },
  26: { lengthCm: 35.6, weightG: 760,  note: 'Eyes can open; hearing continues to sharpen.' },
  28: { lengthCm: 37.6, weightG: 1005, note: 'Blink reflex present; may respond to light.' },
  30: { lengthCm: 39.9, weightG: 1319, note: 'Rapid brain development is underway.' },
  32: { lengthCm: 42.4, weightG: 1702, note: 'Bones are fully formed but still soft and flexible.' },
  34: { lengthCm: 45.0, weightG: 2146, note: 'Central nervous system and lungs are maturing.' },
  36: { lengthCm: 47.4, weightG: 2622, note: 'Typically settling into a head-down position.' },
  38: { lengthCm: 49.8, weightG: 3083, note: 'Considered early term - organs are maturing for life outside the womb.' },
  40: { lengthCm: 51.2, weightG: 3462, note: 'Full term - delivery can occur any day.' },
  42: { lengthCm: 51.5, weightG: 3600, note: 'Post-term - closer monitoring by your care team is recommended.' },
};

const KNOWN_WEEKS = Object.keys(WEEKS).map(Number).sort((a, b) => a - b);

export function formatFetalWeight(g) {
  if (g == null) return null;
  return g < 1000 ? `${g} g` : `${(g / 1000).toFixed(1)} kg`;
}

export function getBabyDevelopment(week) {
  if (!week || Number.isNaN(Number(week))) return null;
  const target = Number(week);
  let closest = KNOWN_WEEKS[0];
  for (const w of KNOWN_WEEKS) {
    if (w <= target) closest = w; else break;
  }
  return { week: closest, ...WEEKS[closest] };
}
