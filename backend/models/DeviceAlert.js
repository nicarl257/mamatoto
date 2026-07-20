const mongoose = require('mongoose');

// "This mother's wearable stopped reporting." Distinct from
// HealthReading.alerts, which are computed FROM a reading - this one exists
// precisely because no reading arrived, so it can only ever be raised by the
// scheduled sweep in services/deviceMonitor.js, never by a request handler.
//
// Persisted rather than emitted-and-forgotten because the socket 'alert'
// channel currently has no subscriber on the frontend; the notification bell
// renders DB-backed records, so this has to be one to be seen at all.
const deviceAlertSchema = new mongoose.Schema({
  mother:        { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  type:          { type: String, default: 'DEVICE_OFFLINE' },
  // Timestamp of the last reading received before the device went quiet.
  lastReadingAt: { type: Date },
  // Minutes of silence at the moment the alert was raised - lets the UI say
  // "quiet for 45 min" without recomputing against a since-changed clock.
  silentForMinutes: { type: Number },
  resolvedAt:    { type: Date },
  acknowledged:  { type: Boolean, default: false },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  acknowledgedAt: { type: Date },
  // Set once this episode's silence crosses deviceMonitor.DEVICE_OFFLINE_SMS_AFTER_MS
  // and the CHW/next-of-kin SMS has gone out - one text per episode, not one
  // per 5-minute sweep. Naturally resets for the next episode since that's a
  // brand-new DeviceAlert document.
  smsSentAt:     { type: Date },
}, { timestamps: true });

// The sweep's hot query: "is there already an open alert for this mother?"
deviceAlertSchema.index({ mother: 1, resolvedAt: 1 });

module.exports = mongoose.model('DeviceAlert', deviceAlertSchema);
