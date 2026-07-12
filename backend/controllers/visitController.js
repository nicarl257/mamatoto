const Visit = require('../models/Visit');

// GET /api/visits/:motherId
exports.getVisitsForMother = async (req, res) => {
  try {
    const visits = await Visit.find({ mother: req.params.motherId }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// POST /api/visits — start a new clinical visit for a mother. Labs,
// prescriptions, and charges added later in this workflow attach to it.
exports.createVisit = async (req, res) => {
  try {
    const { mother, type, visitDate } = req.body;
    if (!mother) return res.status(400).json({ message: 'mother is required' });

    const visitType = type || 'ANC';
    const priorCount = await Visit.countDocuments({ mother, type: visitType });

    const visit = await Visit.create({
      mother,
      type: visitType,
      visitNumber: priorCount + 1,
      visitDate: visitDate || Date.now(),
      createdBy: req.user._id,
    });
    res.status(201).json(visit);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
