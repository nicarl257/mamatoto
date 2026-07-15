const mongoose = require('mongoose');

// Log-only for now (no map UI yet) — periodic phone GPS pings so the data
// exists once a staff-facing view is built. Posted every 2h normally, every
// 3min while the mobile app considers the mother's vitals an emergency.
const locationPingSchema = new mongoose.Schema({
  mother:   { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  lat:      { type: Number, required: true },
  lng:      { type: Number, required: true },
  accuracy: { type: Number }, // meters, if the device reports it
  emergency: { type: Boolean, default: false }, // true if sent under the 3-min emergency cadence
}, { timestamps: true });

locationPingSchema.index({ mother: 1, createdAt: -1 });

module.exports = mongoose.model('LocationPing', locationPingSchema);
