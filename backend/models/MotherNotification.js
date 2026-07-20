const mongoose = require('mongoose');

// A mother-facing, in-app counterpart to the CHW/next-of-kin SMS alerts -
// "your care team was just texted about you" is information she should
// have too, without needing her own SMS (that's what the visit-reminder
// channel is for; this one deliberately does NOT duplicate that, since it
// already reaches her phone directly).
const motherNotificationSchema = new mongoose.Schema({
  mother:  { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  type:    { type: String, required: true }, // e.g. 'VITALS_ALERT', 'DEVICE_OFFLINE'
  message: { type: String, required: true },
  read:    { type: Boolean, default: false },
  readAt:  { type: Date },
}, { timestamps: true });

// The mobile app's hot query: this mother's notifications, newest first.
motherNotificationSchema.index({ mother: 1, createdAt: -1 });

module.exports = mongoose.model('MotherNotification', motherNotificationSchema);
