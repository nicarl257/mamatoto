const mongoose = require('mongoose');

// Staff/nurse sign-in audit trail, surfaced only to super_admin in the
// notification bell — distinct from Emergency (mother SOS button).
const loginEventSchema = new mongoose.Schema({
  user:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  method:         { type: String, enum: ['password', 'hw_tab'], default: 'password' },
  acknowledged:   { type: Boolean, default: false },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  acknowledgedAt: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('LoginEvent', loginEventSchema);
