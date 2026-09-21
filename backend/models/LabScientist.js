const mongoose = require('mongoose');

const labScientistSchema = new mongoose.Schema({
  name:          { type: String, required: true },
  nationalId:    { type: String },
  qualification: { type: String, required: true },
  department:    { type: String, required: true },
  phone:         { type: String, required: true },
  status:        { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  // Hospital chosen at self-signup (Level 5/6). Unset for records an admin
  // registered directly.
  facility:      { name: String, county: String, level: Number },
}, { timestamps: true });

module.exports = mongoose.model('LabScientist', labScientistSchema);
