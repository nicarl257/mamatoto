const VitalsAlert = require('../models/VitalsAlert');

// Open (unacknowledged) vitals-threshold alerts, newest first. Mirrors
// deviceAlertController's shape so the notification bell can render both
// the same way. Pulls the mother fields the staff member needs to reach her
// right now - not just her name.
exports.getOpenVitalsAlerts = async (req, res) => {
  try {
    const alerts = await VitalsAlert.find({ acknowledged: false })
      .populate('mother', 'name phoneNumber nextOfKinPhone locationOfResidence nearestHealthFacility assignedCHW')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ message: 'Could not load vitals alerts' });
  }
};

exports.acknowledgeVitalsAlert = async (req, res) => {
  try {
    const alert = await VitalsAlert.findById(req.params.id);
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
