const Emergency = require('../models/Emergency');
const LocationPing = require('../models/LocationPing');

// POST /api/mother-portal/emergency - the mobile app's SOS button. Creates
// the record and broadcasts to every connected staff socket (same
// unscoped-broadcast pattern healthController uses for io.emit('alert', ...)
// - an SOS should reach any staff member online, not just her assigned one).
exports.triggerEmergency = async (req, res) => {
  try {
    const { lat, lng } = req.body;
    const emergency = await Emergency.create({
      mother: req.motherRecord._id,
      location: (lat != null && lng != null) ? { lat, lng } : undefined,
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('emergency', {
        _id: emergency._id,
        motherId: req.motherRecord._id,
        motherName: req.motherRecord.name,
        createdAt: emergency.createdAt,
      });
    }

    res.status(201).json(emergency);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/emergencies - staff notification bell's initial load.
exports.getRecentEmergencies = async (req, res) => {
  try {
    const emergencies = await Emergency.find({ acknowledged: false })
      .populate('mother', 'name phoneNumber')
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(emergencies);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// PUT /api/emergencies/:id/acknowledge
exports.acknowledgeEmergency = async (req, res) => {
  try {
    const emergency = await Emergency.findByIdAndUpdate(
      req.params.id,
      { acknowledged: true, acknowledgedBy: req.user._id, acknowledgedAt: new Date() },
      { new: true },
    );
    if (!emergency) return res.status(404).json({ message: 'Emergency not found' });
    res.json(emergency);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// POST /api/mother-portal/location - log-only, no staff-facing read yet.
exports.postLocation = async (req, res) => {
  try {
    const { lat, lng, accuracy, emergency } = req.body;
    if (lat == null || lng == null) return res.status(400).json({ message: 'lat and lng are required' });
    const ping = await LocationPing.create({
      mother: req.motherRecord._id, lat, lng, accuracy, emergency: !!emergency,
    });
    res.status(201).json(ping);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
