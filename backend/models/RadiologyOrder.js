const mongoose = require('mongoose');

// A radiology (imaging) request and its report - the imaging counterpart of
// LabVisit. Created 'requested' by a doctor, completed when a radiologist
// posts the report, which then shows on the requesting doctor's portal.
//
// Unlike lab tests (free-form name/result rows), an obstetric ultrasound has
// a fixed report shape, so the report is a structured subdocument rather
// than an array of test rows.

const RADIOLOGY_ORDER_STATUSES = ['requested', 'completed'];
const SCAN_TYPES = ['Obstetric Ultrasound'];

const AMNIOTIC_FLUID_OPTIONS = ['Normal', 'Low (oligohydramnios)', 'High (polyhydramnios)'];
const PLACENTA_POSITION_OPTIONS = ['Normal', 'Low-lying', 'Previa'];
const FETAL_PRESENTATION_OPTIONS = ['Cephalic (head-down)', 'Breech (feet-first)', 'Transverse (sideways)'];

const ultrasoundReportSchema = new mongoose.Schema({
  gestationalAgeWeeks: { type: Number, min: 4,  max: 45 },
  gestationalAgeDays:  { type: Number, min: 0,  max: 6 },
  fetalHeartRate:      { type: Number, min: 0,  max: 300 }, // bpm
  amnioticFluid:       { type: String, enum: AMNIOTIC_FLUID_OPTIONS },
  placentaPosition:    { type: String, enum: PLACENTA_POSITION_OPTIONS },
  fetalPresentation:   { type: String, enum: FETAL_PRESENTATION_OPTIONS },
  // Ultrasound findings that used to be checkboxes on the ANC visit form.
  // IUGR is its own flag; oligohydramnios is implied by amnioticFluid =
  // 'Low (oligohydramnios)'. Both are copied onto the linked visit's
  // fetalAssessment when the report is posted, feeding the pre-eclampsia
  // rule engine the same way they did when doctors ticked them by hand.
  iugrSuspected:       { type: Boolean, default: false },
  conclusion:          { type: String, default: '' }, // e.g. "Single active fetus. Normal growth..."
}, { _id: false });

const radiologyOrderSchema = new mongoose.Schema({
  mother:      { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  visit:       { type: mongoose.Schema.Types.ObjectId, ref: 'Visit' }, // the encounter that requested this, if any
  scanType:    { type: String, enum: SCAN_TYPES, default: 'Obstetric Ultrasound' },
  indication:  { type: String, default: '' }, // doctor's reason for the scan
  requestDate: { type: Date, default: Date.now },
  status:      { type: String, enum: RADIOLOGY_ORDER_STATUSES, default: 'requested' },
  orderedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'Clinician' },
  reportedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'Radiologist' },
  report:      { type: ultrasoundReportSchema },
  reportedAt:  { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('RadiologyOrder', radiologyOrderSchema);
module.exports.RADIOLOGY_ORDER_STATUSES = RADIOLOGY_ORDER_STATUSES;
module.exports.SCAN_TYPES = SCAN_TYPES;
module.exports.AMNIOTIC_FLUID_OPTIONS = AMNIOTIC_FLUID_OPTIONS;
module.exports.PLACENTA_POSITION_OPTIONS = PLACENTA_POSITION_OPTIONS;
module.exports.FETAL_PRESENTATION_OPTIONS = FETAL_PRESENTATION_OPTIONS;
