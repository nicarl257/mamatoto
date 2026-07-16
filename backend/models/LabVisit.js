const mongoose = require('mongoose');

const LAB_TEST_STATUSES = ['normal', 'abnormal', 'elevated', 'low', 'pending'];
const LAB_VISIT_STATUSES = ['ordered', 'completed'];

const labTestResultSchema = new mongoose.Schema({
  name:        { type: String, required: true },   // e.g. "Serum Creatinine"
  result:      { type: String, default: '' },        // e.g. "0.8 mg/dL" or "Negative" - blank while still ordered
  normalRange: { type: String },                     // e.g. "0.5-1.1 mg/dL"
  status:      { type: String, enum: LAB_TEST_STATUSES, default: 'pending' },
}, { _id: false });

const labVisitSchema = new mongoose.Schema({
  mother:     { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  visit:      { type: mongoose.Schema.Types.ObjectId, ref: 'Visit' }, // the encounter that requested this, if any
  visitDate:  { type: Date, default: Date.now },
  tests:      { type: [labTestResultSchema], default: [] },
  notes:      { type: String, default: '' },
  status:     { type: String, enum: LAB_VISIT_STATUSES, default: 'completed' }, // 'ordered' until the lab posts results
  orderedBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'Clinician' },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  recordedByLabScientist: { type: mongoose.Schema.Types.ObjectId, ref: 'LabScientist' },
}, { timestamps: true });

module.exports = mongoose.model('LabVisit', labVisitSchema);
module.exports.LAB_TEST_STATUSES = LAB_TEST_STATUSES;
module.exports.LAB_VISIT_STATUSES = LAB_VISIT_STATUSES;
