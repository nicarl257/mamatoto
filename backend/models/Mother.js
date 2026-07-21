const mongoose = require('mongoose');

// Pre-eclampsia risk-factor checklist - captured at booking/first ANC visit,
// before any device is issued. Feeds backend/services/preeclampsia.js.
const riskFactorsSchema = new mongoose.Schema({
  familyHistoryPreeclampsia:   { type: Boolean, default: false },
  previousPreeclampsia:        { type: Boolean, default: false },
  nulliparity:                 { type: Boolean, default: false },
  changeOfPartner:              { type: Boolean, default: false },
  diabetes:                    { type: Boolean, default: false },
  chronicHypertension:         { type: Boolean, default: false },
  chronicKidneyDisease:        { type: Boolean, default: false },
  collagenVascularDisease:     { type: Boolean, default: false },
  antiphospholipidSyndrome:    { type: Boolean, default: false },
  periodontalDisease:          { type: Boolean, default: false },
  vitaminDDeficiency:          { type: Boolean, default: false },
  inheritedThrombophilia:      { type: Boolean, default: false },
  interPregnancyIntervalOver10y: { type: Boolean, default: false },
  chromosomalAbnormality:      { type: Boolean, default: false },
  hydatidiformMole:            { type: Boolean, default: false },
  multiplePregnancy:           { type: Boolean, default: false },
  artConception:               { type: Boolean, default: false }, // IVF / oocyte donation / donor insemination
  prePregnancyBMI:             { type: Number },
}, { _id: false });

// Result of a first-trimester FMF risk SCREENING (prediction), saved
// explicitly by a clinician. Kept separate from
// lastPreeclampsiaClassification, which is the DIAGNOSIS engine's output -
// "likely to develop pre-eclampsia" and "has pre-eclampsia" must never
// collapse into one field. See backend/services/preeclampsiaRisk.js.
const preeclampsiaScreeningSchema = new mongoose.Schema({
  riskBand:          { type: String, enum: ['low', 'elevated', 'high'] },
  pretermRisk:       { type: Number },  // probability of PE requiring delivery <37w
  aspirinIndicated:  { type: Boolean },
  screenedAt:        { type: Date },
  screenedByName:    { type: String },
  gestationAtScreeningWeeks: { type: Number },
}, { _id: false });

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
  locationOfResidence:   { type: String }, // free text - e.g. estate/village/landmark, more specific than county/sub-county
  nearestHealthFacility: { type: String }, // free text - KENYA_HOSPITALS only covers Level 5/6 referral hospitals, not the local clinic a mother is actually near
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
  // Separate cooldown from lastAlertNotifiedAt so a moderate/orange band BP
  // reading never blocks (or gets blocked by) the high-severity SMS path.
  lastBPAlertNotifiedAt: { type: Date },
  riskFactors:    { type: riskFactorsSchema, default: () => ({}) },
  lastPreeclampsiaClassification: { type: String },
  lastPreeclampsiaAlertAt:        { type: Date },
  preeclampsiaScreening:          { type: preeclampsiaScreeningSchema },
}, { timestamps: true, strict: false });

module.exports = mongoose.model('Mother', motherSchema);
