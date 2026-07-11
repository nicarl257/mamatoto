// Government (public) referral hospitals in Kenya — Level 5 (County Referral)
// and Level 6 (National Referral/Teaching) facilities.
//
// Compiled from public sources (Wikipedia's "List of hospitals in Kenya" and
// published county hospital directories) and cross-checked where possible.
// This is NOT a complete national list — roughly half of Kenya's 47 counties
// aren't represented yet, since a full verified list requires access to the
// official Kenya Master Health Facility Registry (KMHFR), which sits behind
// a login-gated API. Level 3/4 facilities (health centres, sub-county
// hospitals — numbering in the thousands) are intentionally not included.
// If a facility isn't listed, use the "Other facility" option to type it in.

export const KENYA_HOSPITALS = [
  // Level 6 — National Referral / Teaching Hospitals
  { name: "Kenyatta National Hospital", county: "Nairobi", level: 6 },
  { name: "Moi Teaching and Referral Hospital", county: "Uasin Gishu", level: 6 },
  { name: "Mathari National Teaching and Referral Hospital", county: "Nairobi", level: 6 },
  { name: "National Spinal Injury Referral Hospital", county: "Nairobi", level: 6 },
  { name: "Kenyatta University Teaching, Referral & Research Hospital", county: "Nairobi", level: 6 },
  { name: "Kisii Teaching and Referral Hospital", county: "Kisii", level: 6 },

  // Level 5 — County Referral / Teaching Hospitals
  { name: "Kapsabet Referral Hospital", county: "Nandi", level: 5 },
  { name: "Kiambu County Referral Hospital", county: "Kiambu", level: 5 },
  { name: "Thika Level 5 Hospital", county: "Kiambu", level: 5 },
  { name: "Gatundu Level 5 Hospital", county: "Kiambu", level: 5 },
  { name: "Kerugoya County Referral Hospital", county: "Kirinyaga", level: 5 },
  { name: "Murang'a County Referral Hospital", county: "Murang'a", level: 5 },
  { name: "Nyeri County Referral Hospital", county: "Nyeri", level: 5 },
  { name: "Othaya Level 5 Hospital", county: "Nyeri", level: 5 },
  { name: "Embu Teaching and Referral Hospital", county: "Embu", level: 5 },
  { name: "Meru Teaching and Referral Hospital", county: "Meru", level: 5 },
  { name: "Kitui County Referral Hospital", county: "Kitui", level: 5 },
  { name: "Makueni County Referral Hospital", county: "Makueni", level: 5 },
  { name: "Machakos Level 5 Hospital", county: "Machakos", level: 5 },
  { name: "Garissa Level 5 Hospital", county: "Garissa", level: 5 },
  { name: "Hola County Referral Hospital", county: "Tana River", level: 5 },
  { name: "Coast General Teaching and Referral Hospital", county: "Mombasa", level: 5 },
  { name: "Nakuru Level 5 Hospital", county: "Nakuru", level: 5 },
  { name: "Kakamega County General Teaching & Referral Hospital", county: "Kakamega", level: 5 },
  { name: "Vihiga County Referral Hospital", county: "Vihiga", level: 5 },
  { name: "Jaramogi Oginga Odinga Teaching & Referral Hospital", county: "Kisumu", level: 5 },
  { name: "Nanyuki Teaching and Referral Hospital", county: "Laikipia", level: 5 },
  { name: "Mama Lucy Kibaki Hospital", county: "Nairobi", level: 5 },
  { name: "Mbagathi Hospital", county: "Nairobi", level: 5 },
  { name: "Mandera County Referral Hospital", county: "Mandera", level: 5 },
  { name: "Narok County Referral Hospital", county: "Narok", level: 5 },
  { name: "Bungoma County Referral Hospital", county: "Bungoma", level: 5 },
  { name: "Busia County Referral Hospital", county: "Busia", level: 5 },
].sort((a, b) => a.name.localeCompare(b.name));

export const DEFAULT_FACILITY = { name: "Kapsabet Referral Hospital", county: "Nandi", level: 5 };

export const HOSPITAL_LEVELS = [3, 4, 5, 6];
