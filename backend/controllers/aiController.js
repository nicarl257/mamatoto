const Mother = require('../models/Mother');
const HealthReading = require('../models/HealthReading');
const LabVisit = require('../models/LabVisit');
const { generateClinicalSummary } = require('../services/ai');

// POST /api/mothers/:id/clinical-summary
exports.getClinicalSummary = async (req, res) => {
  try {
    const mother = await Mother.findById(req.params.id);
    if (!mother) return res.status(404).json({ message: 'Mother not found' });

    const [reading, labVisits] = await Promise.all([
      HealthReading.findOne({ motherId: req.params.id }).sort({ timestamp: -1 }),
      LabVisit.find({ mother: req.params.id }).sort({ visitDate: -1 }).limit(5),
    ]);

    const summary = await generateClinicalSummary({
      mother,
      reading,
      labVisits,
      status: req.body.status,
    });

    res.json({ summary });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
