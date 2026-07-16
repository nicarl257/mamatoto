const HealthReading = require('../models/HealthReading');
const LabVisit = require('../models/LabVisit');
const Visit = require('../models/Visit');
const Prescription = require('../models/Prescription');

// GET /api/mother-portal/me - includes nextVisitDate from whichever visit
// most recently had one set, so the mobile app shows the clinician's actual
// recommendation instead of a locally-guessed schedule.
exports.getMe = async (req, res) => {
  try {
    const upcoming = await Visit.findOne({ mother: req.motherRecord._id, nextVisitDate: { $ne: null } })
      .sort({ closedAt: -1, visitDate: -1 });
    const mother = req.motherRecord.toObject();
    mother.nextVisitDate = upcoming?.nextVisitDate || null;
    res.json(mother);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/mother-portal/readings
exports.getMyReadings = async (req, res) => {
  try {
    const readings = await HealthReading.find({ motherId: req.motherRecord._id })
      .sort({ timestamp: -1 })
      .limit(Number(req.query.limit) || 50);
    res.json(readings);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/mother-portal/readings/latest
exports.getMyLatestReading = async (req, res) => {
  try {
    const reading = await HealthReading.findOne({ motherId: req.motherRecord._id }).sort({ timestamp: -1 });
    res.json(reading);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/mother-portal/labs
exports.getMyLabs = async (req, res) => {
  try {
    const visits = await LabVisit.find({ mother: req.motherRecord._id }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/mother-portal/visits
exports.getMyVisits = async (req, res) => {
  try {
    const visits = await Visit.find({ mother: req.motherRecord._id }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// GET /api/mother-portal/prescriptions
exports.getMyPrescriptions = async (req, res) => {
  try {
    const prescriptions = await Prescription.find({ mother: req.motherRecord._id })
      .populate('prescribedBy', 'name')
      .populate('prescribedByClinician', 'name')
      .sort({ date: -1 });
    res.json(prescriptions);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
