const mongoose = require('mongoose');

const healthReadingSchema = new mongoose.Schema({
  motherId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Mother', 
    required: true 
  },
  timestamp: { type: Date, default: Date.now },

  // Vitals from the connected wearable
  heartRate: { type: Number },          // bpm
  bloodOxygen: { type: Number },        // SpO2 %
  bloodPressureSystolic: { type: Number },  // mmHg
  bloodPressureDiastolic: { type: Number }, // mmHg
  stressLevel: { type: Number },        // 0-100
  steps: { type: Number },
  sleepHours: { type: Number },
  bodyTemperature: { type: Number },    // Celsius

  // Computed alert flags
  alerts: [{
    type: { type: String },             // e.g. "HIGH_HEART_RATE"
    severity: { type: String, enum: ['low', 'medium', 'high'] },
    message: { type: String }
  }],

  // Source tracking
  source: { type: String, default: 'arduino_ble' }
}, { timestamps: true });

// Index for fast queries by mother + time
healthReadingSchema.index({ motherId: 1, timestamp: -1 });

module.exports = mongoose.model('HealthReading', healthReadingSchema);
