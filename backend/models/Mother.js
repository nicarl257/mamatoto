const mongoose = require('mongoose');

const motherSchema = new mongoose.Schema({
  name:           { type: String, required: true },
  nationalId:     { type: String },
  dateOfBirth:    { type: Date },
  age:            { type: Number },
  gender:         { type: String },
  maritalStatus:  { type: String },
  educationLevel: { type: String },
  phoneNumber:    { type: String },
  nhifNumber:     { type: String },
  county:         { type: String },
  subCounty:      { type: String },
  nextOfKinName:  { type: String },
  nextOfKinPhone: { type: String },
  bloodType:      { type: String },
  allergies:      { type: String },
  weekOfPregnancy:{ type: Number, required: true },
  dueDate:        { type: Date },
  assignedStaff:  { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  assignedCHW:    { name: { type: String }, phone: { type: String } },
  assignedClinician: { name: { type: String }, phone: { type: String } },
  deviceId:       { type: String },
  isActive:       { type: Boolean, default: true },
  lastAlertNotifiedAt: { type: Date },
}, { timestamps: true, strict: false });

module.exports = mongoose.model('Mother', motherSchema);
