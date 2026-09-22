const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const CommunityHealthWorker = require('../models/CommunityHealthWorker');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');

// Roles a person may pick when creating an account. admin/super_admin are
// deliberately absent: a super_admin creates those separately, and a
// registrant can never choose them.
//
// `location` says what to collect instead of role-specific details:
// 'facility' roles work out of a Level 5/6 hospital (see parseFacility);
// 'community' roles (just CHW) work a county/sub-county instead, so they get
// no hospital field at all - see nurse/doctor/etc vs. chw in the register
// controller.
//
// detailFields are the roster fields that are `required` on the matching
// model, so they have to be collected at signup - otherwise approval could
// not create the record. Nurses are Users, not roster entries, so they have
// no Roster and nothing extra to collect.
const STAFF_ROLES = {
  nurse:         { label: 'Nurse',                     location: 'facility',  detailFields: [] },
  chw:           { label: 'Community Health Worker',   location: 'community', detailFields: ['county', 'subCounty'], Roster: CommunityHealthWorker },
  doctor:        { label: 'Doctor',                    location: 'facility',  detailFields: ['specialty', 'department'],     Roster: Clinician },
  lab_scientist: { label: 'Lab scientist',              location: 'facility',  detailFields: ['qualification', 'department'], Roster: LabScientist },
  radiologist:   { label: 'Radiologist',                location: 'facility',  detailFields: ['qualification'],               Roster: Radiologist },
};

// Self-signup hospitals are the Level 5 / Level 6 referral hospitals listed in
// frontend/src/data/kenyaHospitals.js. The list itself lives only on the
// frontend, so the server checks the level rather than the name.
const HOSPITAL_LEVELS = [5, 6];

// `role` comes straight off the request body, so guard against inherited keys
// like "constructor" resolving to something truthy.
const getRole = (role) => (typeof role === 'string' && Object.hasOwn(STAFF_ROLES, role) ? STAFF_ROLES[role] : null);

const text = (value) => (typeof value === 'string' ? value.trim() : '');

function parseFacility(facility) {
  const name = text(facility?.name);
  const level = Number(facility?.level);
  if (!name || !HOSPITAL_LEVELS.includes(level)) return null;
  return { name, county: text(facility.county), level };
}

// The shared HW login (healthWorkerAuthController) matches on National ID and
// takes the first roster that also matches the phone, so the same ID sitting
// in two places makes sign-in ambiguous. A rejected nurse is ignored so it
// doesn't lock the ID forever (their email still blocks a duplicate signup).
async function nationalIdInUse(nationalId, { ignoreRequestId } = {}) {
  const pending = { nationalId, status: 'pending' };
  if (ignoreRequestId) pending._id = { $ne: ignoreRequestId };
  const found = await Promise.all([
    Clinician.exists({ nationalId }),
    LabScientist.exists({ nationalId }),
    Radiologist.exists({ nationalId }),
    CommunityHealthWorker.exists({ nationalId }),
    User.exists({ role: 'nurse', nationalId, approvalStatus: { $ne: 'rejected' } }),
    StaffRequest.exists(pending),
  ]);
  return found.some(Boolean);
}

module.exports = { STAFF_ROLES, HOSPITAL_LEVELS, getRole, text, parseFacility, nationalIdInUse };
