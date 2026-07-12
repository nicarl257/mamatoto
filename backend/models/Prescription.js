const mongoose = require('mongoose');

const drugSchema = new mongoose.Schema({
  name:     { type: String, required: true },   // e.g. "Iron Tablets"
  dosage:   { type: String },                    // e.g. "200mg twice daily"
  quantity: { type: String },                    // e.g. "30 tablets"
}, { _id: false });

const prescriptionSchema = new mongoose.Schema({
  mother:       { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  visit:        { type: mongoose.Schema.Types.ObjectId, ref: 'Visit' },
  drugs:        { type: [drugSchema], default: [] },
  notes:        { type: String },
  prescribedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  prescribedByClinician: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinician' },
  date:         { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('Prescription', prescriptionSchema);
