const mongoose = require('mongoose');

const motherSchema = new mongoose.Schema({
  name: { type: String, required: true },
  age: { type: Number, required: true },
  phoneNumber: { type: String },
  weekOfPregnancy: { type: Number, required: true }, // 1–42
  dueDate: { type: Date },
  assignedStaff: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  deviceId: { type: String }, // Oraimo Nova 2 device identifier
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Mother', motherSchema);
