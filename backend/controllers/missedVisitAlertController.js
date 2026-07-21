const MissedVisitAlert = require('../models/MissedVisitAlert');

// Open (unresolved, unacknowledged) missed-visit alerts, newest first.
// Mirrors deviceAlertController's shape so the notification bell can render
// both the same way.
exports.getOpenMissedVisitAlerts = async (req, res) => {
  try {
    const alerts = await MissedVisitAlert.find({ resolvedAt: null, acknowledged: false })
      .populate('mother', 'name phoneNumber')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ message: 'Could not load missed-visit alerts' });
  }
};

exports.acknowledgeMissedVisitAlert = async (req, res) => {
  try {
    const alert = await MissedVisitAlert.findById(req.params.id);
    if (!alert) return res.status(404).json({ message: 'Alert not found' });

    alert.acknowledged = true;
    alert.acknowledgedBy = req.user?._id;
    alert.acknowledgedAt = new Date();
    await alert.save();

    res.json({ _id: alert._id, acknowledged: true });
  } catch (err) {
    res.status(500).json({ message: 'Could not acknowledge the alert' });
  }
};
