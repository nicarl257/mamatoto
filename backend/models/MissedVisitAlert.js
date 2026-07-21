const mongoose = require('mongoose');

// "This mother's follow-up visit is overdue." Distinct from a Visit itself -
// this alert exists precisely because no new Visit arrived by
// nextVisitDate + missedVisitMonitor.MISSED_VISIT_AFTER_MS, so it can only
// ever be raised by the scheduled sweep in services/missedVisitMonitor.js,
// never by a request handler. Same persisted-not-emitted-and-forgotten
// reasoning as DeviceAlert - the notification bell renders DB-backed
// records.
const missedVisitAlertSchema = new mongoose.Schema({
  mother:        { type: mongoose.Schema.Types.ObjectId, ref: 'Mother', required: true },
  type:          { type: String, default: 'MISSED_VISIT' },
  // The recommended date that passed without a new visit being logged.
  nextVisitDate: { type: Date, required: true },
  // Snapshot at raise time - lets the UI say "8 days overdue" without
  // recomputing against a since-changed clock.
  daysOverdue:   { type: Number },
  resolvedAt:    { type: Date },
  acknowledged:  { type: Boolean, default: false },
  acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  acknowledgedAt: { type: Date },
}, { timestamps: true });

// The sweep's hot query: "is there already an open alert for this mother?"
missedVisitAlertSchema.index({ mother: 1, resolvedAt: 1 });

module.exports = mongoose.model('MissedVisitAlert', missedVisitAlertSchema);
