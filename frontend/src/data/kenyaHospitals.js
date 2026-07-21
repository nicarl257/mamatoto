// Government (public) referral hospitals in Kenya - Level 5 (County Referral)
// and Level 6 (National Referral/Teaching) facilities.
//
// Compiled from public sources (Wikipedia's "List of hospitals in Kenya" and
// published county hospital directories) and cross-checked where possible.
// This is NOT a complete national list - roughly half of Kenya's 47 counties
// aren't represented yet, since a full verified list requires access to the
// official Kenya Master Health Facility Registry (KMHFR), which sits behind
// a login-gated API. Level 3/4 facilities (health centres, sub-county
// hospitals - numbering in the thousands) are intentionally not included.
// If a facility isn't listed, use the "Other facility" option to type it in.
//
// lat/lng are town/city-centroid coordinates (accurate to a few km), not
// surveyed building coordinates - good enough to rank "which listed facility
// is closest", not for turn-by-turn precision. Replace with KMHFR-verified
// coordinates if/when that access is available. Driving directions to a
// mother's own location already use her live GPS ping, not these.
export const KENYA_HOSPITALS = [
  // Level 6 - National Referral / Teaching Hospitals
  { name: "Kenyatta National Hospital", county: "Nairobi", level: 6, lat: -1.3010, lng: 36.8073 },
  { name: "Moi Teaching and Referral Hospital", county: "Uasin Gishu", level: 6, lat: 0.5170, lng: 35.2867 },
  { name: "Mathari National Teaching and Referral Hospital", county: "Nairobi", level: 6, lat: -1.2634, lng: 36.8407 },
  { name: "National Spinal Injury Referral Hospital", county: "Nairobi", level: 6, lat: -1.3020, lng: 36.8080 },
  { name: "Kenyatta University Teaching, Referral & Research Hospital", county: "Nairobi", level: 6, lat: -1.1810, lng: 36.9330 },
  { name: "Kisii Teaching and Referral Hospital", county: "Kisii", level: 6, lat: -0.6773, lng: 34.7796 },

  // Level 5 - County Referral / Teaching Hospitals
  { name: "Kapsabet Referral Hospital", county: "Nandi", level: 5, lat: 0.2024, lng: 35.1023 },
  { name: "Kiambu County Referral Hospital", county: "Kiambu", level: 5, lat: -1.1714, lng: 36.8356 },
  { name: "Thika Level 5 Hospital", county: "Kiambu", level: 5, lat: -1.0332, lng: 37.0693 },
  { name: "Gatundu Level 5 Hospital", county: "Kiambu", level: 5, lat: -1.0333, lng: 36.9333 },
  { name: "Kerugoya County Referral Hospital", county: "Kirinyaga", level: 5, lat: -0.5000, lng: 37.2833 },
  { name: "Murang'a County Referral Hospital", county: "Murang'a", level: 5, lat: -0.7167, lng: 37.1500 },
  { name: "Nyeri County Referral Hospital", county: "Nyeri", level: 5, lat: -0.4167, lng: 36.9500 },
  { name: "Othaya Level 5 Hospital", county: "Nyeri", level: 5, lat: -0.5333, lng: 36.9833 },
  { name: "Embu Teaching and Referral Hospital", county: "Embu", level: 5, lat: -0.5310, lng: 37.4500 },
  { name: "Meru Teaching and Referral Hospital", county: "Meru", level: 5, lat: 0.0500, lng: 37.6500 },
  { name: "Kitui County Referral Hospital", county: "Kitui", level: 5, lat: -1.3667, lng: 38.0167 },
  { name: "Makueni County Referral Hospital", county: "Makueni", level: 5, lat: -1.8000, lng: 37.6200 },
  { name: "Machakos Level 5 Hospital", county: "Machakos", level: 5, lat: -1.5167, lng: 37.2667 },
  { name: "Garissa Level 5 Hospital", county: "Garissa", level: 5, lat: -0.4569, lng: 39.6583 },
  { name: "Hola County Referral Hospital", county: "Tana River", level: 5, lat: -1.5000, lng: 40.0333 },
  { name: "Coast General Teaching and Referral Hospital", county: "Mombasa", level: 5, lat: -4.0489, lng: 39.6636 },
  { name: "Nakuru Level 5 Hospital", county: "Nakuru", level: 5, lat: -0.3031, lng: 36.0800 },
  { name: "Kakamega County General Teaching & Referral Hospital", county: "Kakamega", level: 5, lat: 0.2827, lng: 34.7519 },
  { name: "Vihiga County Referral Hospital", county: "Vihiga", level: 5, lat: 0.0500, lng: 34.7167 },
  { name: "Jaramogi Oginga Odinga Teaching & Referral Hospital", county: "Kisumu", level: 5, lat: -0.0917, lng: 34.7680 },
  { name: "Nanyuki Teaching and Referral Hospital", county: "Laikipia", level: 5, lat: 0.0167, lng: 37.0667 },
  { name: "Mama Lucy Kibaki Hospital", county: "Nairobi", level: 5, lat: -1.2531, lng: 36.9127 },
  { name: "Mbagathi Hospital", county: "Nairobi", level: 5, lat: -1.3145, lng: 36.8113 },
  { name: "Mandera County Referral Hospital", county: "Mandera", level: 5, lat: 3.9366, lng: 41.8670 },
  { name: "Narok County Referral Hospital", county: "Narok", level: 5, lat: -1.0833, lng: 35.8667 },
  { name: "Bungoma County Referral Hospital", county: "Bungoma", level: 5, lat: 0.5667, lng: 34.5667 },
  { name: "Busia County Referral Hospital", county: "Busia", level: 5, lat: 0.4608, lng: 34.1115 },
].sort((a, b) => a.name.localeCompare(b.name));

export const DEFAULT_FACILITY = { name: "Kapsabet Referral Hospital", county: "Nandi", level: 5 };

export const HOSPITAL_LEVELS = [3, 4, 5, 6];

const EARTH_RADIUS_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

// Straight-line (great-circle) distance, not driving distance - a fast,
// dependency-free estimate for ranking facilities by proximity. Driving
// directions (which do account for roads) are generated separately from the
// mother's own live GPS point, not from this.
export function distanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

// Closest listed facility to a given point, with its distance attached.
// Returns null if given no coordinates, or if the catalog has none (should
// not happen now, but stays defensive since entries are hand-maintained).
export function findNearestFacility(lat, lng) {
  if (lat == null || lng == null) return null;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const facility of KENYA_HOSPITALS) {
    if (facility.lat == null || facility.lng == null) continue;
    const d = distanceKm(lat, lng, facility.lat, facility.lng);
    if (d < nearestDistance) {
      nearestDistance = d;
      nearest = facility;
    }
  }
  return nearest ? { ...nearest, distanceKm: nearestDistance } : null;
}
