const mongoose = require('mongoose');

// "This mother's vitals just crossed a danger threshold" - raised from
// HealthReading.alerts (see healthController.generateAlerts), computed FROM
// a reading rather than from its absence (that's DeviceAlert's job).
//
// One open record per mother rather than one per reading: the band reports
// on a ~18s cycle, so a sustained high heart rate would otherwise flood the
// notification bell with near-duplicate entries. A later reading that still
// breaches a threshold updates the existing open record in place instead of
// creating a new one; acknowledging it clears the way for the next episode
// to raise a fresh alert.
const vitalsAlertSchema = new mongoose.Schema({
  mother:  { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  reading: { type: mongoose.Schema.Types.ObjectId, ref: 'HealthReading' },

  // Snapshot of the vitals that triggered/last-updated this alert - kept
  // here (not just looked up via `reading`) so the bell can render without
  // an extra populate, same reasoning as DeviceAlert.silentForMinutes.
  vitals: {
    heartRate:              { type: Number },
    bloodOxygen:             { type: Number },
    bloodPressureSystolic:   { type: Number },
    bloodPressureDiastolic:  { type: Number },
    stressLevel:             { type: Number },
    bodyTemperature:         { type: Number },
  },
  alerts: [{
    type:     { type: String },
    severity: { type: String, enum: ['low', 'medium', 'high'] },
    message:  { type: String },
  }],

  acknowledged:   { type: Boolean, default: false },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  acknowledgedAt: { type: Date },
}, { timestamps: true });

// ingestReading's hot query: "is there already an open vitals alert for this mother?"
vitalsAlertSchema.index({ mother: 1, acknowledged: 1 });

module.exports = mongoose.model('VitalsAlert', vitalsAlertSchema);
