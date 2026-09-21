const mongoose = require('mongoose');

// Imaging staff roster - the radiology counterpart of LabScientist. Same
// onboarding (admin registers, ID + phone login) and the same reason it is
// not a User account: radiologists never self-signup or hold passwords.
const radiologistSchema = new mongoose.Schema({
  name:          { type: String, required: true },
  nationalId:    { type: String },
  qualification: { type: String, required: true },
  phone:         { type: String, required: true },
  status:        { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  // Hospital chosen at self-signup (Level 5/6). Unset for records an admin
  // registered directly.
  facility:      { name: String, county: String, level: Number },
}, { timestamps: true });

module.exports = mongoose.model('Radiologist', radiologistSchema);
