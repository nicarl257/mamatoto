const mongoose = require('mongoose');

const LAB_TEST_STATUSES = ['normal', 'abnormal', 'elevated', 'low', 'pending'];

const labTestResultSchema = new mongoose.Schema({
  name:        { type: String, required: true },   // e.g. "Serum Creatinine"
  result:      { type: String, required: true },    // e.g. "0.8 mg/dL" or "Negative"
  normalRange: { type: String },                     // e.g. "0.5-1.1 mg/dL"
  status:      { type: String, enum: LAB_TEST_STATUSES, default: 'pending' },
}, { _id: false });

const labVisitSchema = new mongoose.Schema({
  mother:     { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  visitDate:  { type: Date, default: Date.now },
  tests:      { type: [labTestResultSchema], default: [] },
  notes:      { type: String, required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('LabVisit', labVisitSchema);
module.exports.LAB_TEST_STATUSES = LAB_TEST_STATUSES;
