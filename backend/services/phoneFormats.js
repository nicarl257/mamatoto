// Server-side mirror of frontend/src/data/phoneFormats.js - digit length
// (after the country code, no leading 0) for every country code the signup
// form offers. Kept as a small duplicated list rather than a shared package,
// same tradeoff already made for STAFF_ROLES (see staffRoles.js).
const LENGTHS = {
  '+254': 9, // Kenya
  '+256': 9, // Uganda
  '+255': 9, // Tanzania
  '+250': 9, // Rwanda
  '+251': 9, // Ethiopia
  '+211': 9, // South Sudan
  '+257': 8, // Burundi
  '+243': 9, // DR Congo
  '+1':   10, // United States
  '+44':  10, // United Kingdom
};

// True if `phoneNumber` is <a known country code> + <exactly that many
// digits>. The signup form always sends a number built this way; this
// catches a malformed number reaching the API directly (or a client bug)
// rather than saving something that can never be matched by the HW login's
// normalizePhone() comparison.
function isValidPhoneNumber(phoneNumber) {
  const code = Object.keys(LENGTHS)
    .sort((a, b) => b.length - a.length) // '+1' is a prefix of every '+1xx' code, so try longest first
    .find((c) => phoneNumber.startsWith(c));
  if (!code) return false;
  const digits = phoneNumber.slice(code.length);
  return new RegExp(`^\\d{${LENGTHS[code]}}$`).test(digits);
}

module.exports = { isValidPhoneNumber };
