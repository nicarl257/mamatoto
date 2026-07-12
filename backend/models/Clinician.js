const mongoose = require('mongoose');

const clinicianSchema = new mongoose.Schema({
  name:       { type: String, required: true },
  nationalId: { type: String },
  specialty:  { type: String, required: true },
  department: { type: String, required: true },
  phone:      { type: String, required: true },
  status:     { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
}, { timestamps: true });

module.exports = mongoose.model('Clinician', clinicianSchema);
