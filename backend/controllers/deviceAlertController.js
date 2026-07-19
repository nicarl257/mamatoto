const DeviceAlert = require('../models/DeviceAlert');

// Open (unresolved, unacknowledged) device-offline alerts, newest first.
// Mirrors emergencyController's shape so the notification bell can render
// both the same way.
exports.getOpenDeviceAlerts = async (req, res) => {
  try {
    const alerts = await DeviceAlert.find({ resolvedAt: null, acknowledged: false })
      .populate('mother', 'name phoneNumber')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(alerts);
  } catch (err) {
    res.status(500).json({ message: 'Could not load device alerts' });
  }
};

exports.acknowledgeDeviceAlert = async (req, res) => {
  try {
    const alert = await DeviceAlert.findById(req.params.id);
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
