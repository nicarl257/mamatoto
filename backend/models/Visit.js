const mongoose = require('mongoose');

const VISIT_TYPES = ['ANC', 'Emergency', 'Postnatal', 'General'];
const VISIT_STATUSES = ['open', 'invoiced', 'closed'];
const PRESENTATIONS = ['Vertex', 'Breech', 'Transverse'];
const PREECLAMPSIA_CLASSIFICATIONS = ['unknown', 'none', 'without_severe_features', 'with_severe_features'];

// Vitals & fetal tracking - recorded at every ANC visit (BP, weight, fundal
// height, FHR, presentation) so they can be trended across the pregnancy.
// urineOutput24h feeds the pre-eclampsia rule engine
// (backend/services/preeclampsia.js) alongside labs and symptoms below.
// Proteinuria is requested/resulted through the Lab system like every other
// test (see LabVisit + frontend/src/data/labTests.js), not entered here.
const vitalsSchema = new mongoose.Schema({
  systolicBP:       { type: Number },
  diastolicBP:      { type: Number },
  weight:           { type: Number }, // kg
  height:           { type: Number }, // cm - with weight, drives the computed BMI shown in the form (not persisted, derived on read)
  temperature:      { type: Number }, // Celsius
  pulseRate:        { type: Number }, // bpm
  respirationRate:  { type: Number }, // breaths/min
  fundalHeight:     { type: Number }, // cm
  fetalHeartRate:   { type: Number }, // bpm
  presentation:     { type: String, enum: PRESENTATIONS },
  urineOutput24h:   { type: Number }, // mL - oliguria check
}, { _id: false });

// Preventive care given during this visit, logged for national-guideline compliance.
const preventiveCareSchema = new mongoose.Schema({
  ttDose:      { type: String },  // e.g. "TT2"
  ifasTablets: { type: Number },  // Iron/Folic Acid tablets dispensed
  itnGiven:    { type: Boolean, default: false },
  iptpDose:    { type: String },  // e.g. "IPTp2"
}, { _id: false });

// Pre-eclampsia severe-feature symptom checklist, examined at ANC visits.
const symptomsSchema = new mongoose.Schema({
  persistentHeadache:   { type: Boolean, default: false },
  visualDisturbance:    { type: Boolean, default: false }, // scotomata / blurred vision
  epigastricOrRUQPain:  { type: Boolean, default: false },
  pulmonaryEdema:       { type: Boolean, default: false },
  suddenSwelling:       { type: Boolean, default: false }, // sudden/progressive face, hand, or leg edema
}, { _id: false });

// Ultrasound-derived fetal findings relevant to severe pre-eclampsia.
const fetalAssessmentSchema = new mongoose.Schema({
  iugrSuspected:    { type: Boolean, default: false },
  oligohydramnios:  { type: Boolean, default: false },
}, { _id: false });

// Computed output of backend/services/preeclampsia.js, stored alongside the
// raw inputs above (same pattern as HealthReading.alerts[]) so the dashboard
// and SMS/Socket.io alerting don't need to recompute it on every read.
const preeclampsiaSchema = new mongoose.Schema({
  severeFeatures:      { type: [String], default: [] },
  diagnosticCriteria:  { type: [String], default: [] },
  classification:      { type: String, enum: PREECLAMPSIA_CLASSIFICATIONS, default: 'unknown' },
  computedAt:          { type: Date },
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
  symptoms:        { type: symptomsSchema, default: () => ({}) },
  fetalAssessment: { type: fetalAssessmentSchema, default: () => ({}) },
  preeclampsia:    { type: preeclampsiaSchema, default: () => ({}) },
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
module.exports.PREECLAMPSIA_CLASSIFICATIONS = PREECLAMPSIA_CLASSIFICATIONS;
