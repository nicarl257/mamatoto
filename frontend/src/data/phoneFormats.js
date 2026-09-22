// Country codes offered across every phone field in the app (staff signup,
// staff/HW/mother login, and the admin roster forms). `length` is the
// national significant number length - the digit count AFTER the country
// code, with no leading 0 - used to cap typing and to validate on submit.
export const COUNTRY_CODES = [
  { code: "+254", country: "Kenya",          label: "KE +254", length: 9 },
  { code: "+256", country: "Uganda",         label: "UG +256", length: 9 },
  { code: "+255", country: "Tanzania",       label: "TZ +255", length: 9 },
  { code: "+250", country: "Rwanda",         label: "RW +250", length: 9 },
  { code: "+251", country: "Ethiopia",       label: "ET +251", length: 9 },
  { code: "+211", country: "South Sudan",    label: "SS +211", length: 9 },
  { code: "+257", country: "Burundi",        label: "BI +257", length: 8 },
  { code: "+243", country: "DR Congo",       label: "CD +243", length: 9 },
  { code: "+1",   country: "United States",  label: "US +1",   length: 10 },
  { code: "+44",  country: "United Kingdom", label: "GB +44",  length: 10 },
];

// Falls back to 9 (the Kenya/most-common length here) for an unrecognized
// code, so an input never ends up with no cap at all.
export const phoneLength = (code) => COUNTRY_CODES.find((c) => c.code === code)?.length || 9;
export const countryName = (code) => COUNTRY_CODES.find((c) => c.code === code)?.country || "your country";

// People habitually type a domestic number with its leading trunk 0 (e.g.
// "0712 345 678"), even in a field asking for the code+digits form that has
// no room for it. Every phone field strips it before counting digits or
// submitting, so typing the 0 costs nothing rather than silently eating the
// last real digit once the field is capped at the "without it" length.
export const stripLeadingZero = (digits) => digits.replace(/^0/, "");
