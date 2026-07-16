const LoginEvent = require('../models/LoginEvent');

// GET /api/login-events — super_admin's notification bell initial load.
exports.getRecentLoginEvents = async (req, res) => {
  try {
    const events = await LoginEvent.find({ acknowledged: false })
      .populate('user', 'name role')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(events);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// PUT /api/login-events/:id/acknowledge
exports.acknowledgeLoginEvent = async (req, res) => {
  try {
    const event = await LoginEvent.findByIdAndUpdate(
      req.params.id,
      { acknowledged: true, acknowledgedBy: req.user._id, acknowledgedAt: new Date() },
      { new: true },
    );
    if (!event) return res.status(404).json({ message: 'Login event not found' });
    res.json(event);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
