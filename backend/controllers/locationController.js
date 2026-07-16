const LocationPing = require('../models/LocationPing');

// GET /api/mothers/:id/location - most recent GPS ping from her phone, for
// the staff-facing map on her profile. LocationPing has existed since the
// emergency-tracking work but had no staff-facing read until now.
exports.getLatestLocation = async (req, res) => {
  try {
    const ping = await LocationPing.findOne({ mother: req.params.id }).sort({ createdAt: -1 });
    if (!ping) return res.status(404).json({ message: 'No location recorded yet' });
    res.json(ping);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
