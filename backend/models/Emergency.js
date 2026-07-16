const mongoose = require('mongoose');

// A mother-triggered SOS - distinct from the automatic vitals-threshold
// alerts (HealthReading.alerts / the global 'alert' socket event). This is
// specifically "she pressed the emergency button," so it always surfaces in
// the staff notification bell regardless of vitals.
const emergencySchema = new mongoose.Schema({
  mother:        { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  source:        { type: String, default: 'mobile_sos_button' },
  location:      { lat: { type: Number }, lng: { type: Number } }, // best-effort, may be unavailable
  acknowledged:  { type: Boolean, default: false },
  acknowledgedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  acknowledgedAt:   { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('Emergency', emergencySchema);
