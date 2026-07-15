const mongoose = require('mongoose');

const VISIT_TYPES = ['ANC', 'Emergency', 'Postnatal', 'General'];
const VISIT_STATUSES = ['open', 'invoiced', 'closed'];
const PRESENTATIONS = ['Vertex', 'Breech', 'Transverse'];

// Vitals & fetal tracking — recorded at every ANC visit (BP, weight, fundal
// height, FHR, presentation) so they can be trended across the pregnancy.
const vitalsSchema = new mongoose.Schema({
  systolicBP:     { type: Number },
  diastolicBP:    { type: Number },
  weight:         { type: Number }, // kg
  fundalHeight:   { type: Number }, // cm
  fetalHeartRate: { type: Number }, // bpm
  presentation:   { type: String, enum: PRESENTATIONS },
}, { _id: false });

// Preventive care given during this visit, logged for national-guideline compliance.
const preventiveCareSchema = new mongoose.Schema({
  ttDose:      { type: String },  // e.g. "TT2"
  ifasTablets: { type: Number },  // Iron/Folic Acid tablets dispensed
  itnGiven:    { type: Boolean, default: false },
  iptpDose:    { type: String },  // e.g. "IPTp2"
}, { _id: false });

const visitSchema = new mongoose.Schema({
  mother:      { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  type:        { type: String, enum: VISIT_TYPES, default: 'ANC' },
  visitNumber: { type: Number, required: true }, // Nth visit of this type for this mother
  visitDate:   { type: Date, default: Date.now },
  status:      { type: String, enum: VISIT_STATUSES, default: 'open' },
  notes:       { type: String }, // findings/decisions the clinician recorded during the visit
  vitals:          { type: vitalsSchema, default: () => ({}) },
  preventiveCare:  { type: preventiveCareSchema, default: () => ({}) },
  nextVisitDate: { type: Date }, // clinician's recommended date to come back, set at/before closing
  reminderSentAt: { type: Date }, // set once the visitReminders job has texted the mother about nextVisitDate
  closedAt:    { type: Date },
  createdBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdByClinician: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinician' },
}, { timestamps: true });

module.exports = mongoose.model('Visit', visitSchema);
module.exports.VISIT_TYPES = VISIT_TYPES;
module.exports.VISIT_STATUSES = VISIT_STATUSES;
module.exports.PRESENTATIONS = PRESENTATIONS;
