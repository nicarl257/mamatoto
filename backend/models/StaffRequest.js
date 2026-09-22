const mongoose = require('mongoose');

// A self-signup application from staff who don't hold a User account: doctors,
// lab scientists and radiologists. Nurses are the exception - they ARE Users
// (email + password sign-in works for them), so a nurse's pending application
// is just a User with approvalStatus 'pending' (see authController.register).
//
// These applications are kept out of the Clinician/LabScientist/Radiologist/
// CommunityHealthWorker collections until an admin approves, because those
// rosters feed live workflows (doctor dropdowns, mother assignment, lab and
// scan routing, CHW SMS alerts) that must never see an unvetted applicant.
// Approval creates the roster record - see staffApprovalController.
//
// The role enum mirrors the non-nurse keys of STAFF_ROLES in
// services/staffRoles.js (not imported here: that module requires this one).
const staffRequestSchema = new mongoose.Schema({
  role:       { type: String, enum: ['chw', 'doctor', 'lab_scientist', 'radiologist'], required: true },
  name:       { type: String, required: true },
  email:      { type: String, required: true },
  nationalId: { type: String, required: true },
  phone:      { type: String, required: true },
  // Only set for 'facility' roles (see STAFF_ROLES) - required-ness is
  // enforced in the register controller, not here, because a 'community'
  // role (CHW) has no hospital at all.
  facility: {
    name:   { type: String },
    county: { type: String },
    level:  { type: Number, enum: [5, 6] },
  },
  // Role-specific details, copied onto the roster record on approval. Which
  // ones apply depends on the role; the rest stay unset.
  specialty:     { type: String },
  qualification: { type: String },
  department:    { type: String },
  // CHW ('community' role) only - its roster has no facility, just where it
  // covers.
  county:        { type: String },
  subCounty:     { type: String },
  status:     { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  // The roster record this application became, once approved.
  rosterId:   { type: mongoose.Schema.Types.ObjectId },
}, { timestamps: true });

module.exports = mongoose.model('StaffRequest', staffRequestSchema);
