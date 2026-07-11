const LabVisit = require('../models/LabVisit');

// GET /api/labs/:motherId
exports.getLabVisits = async (req, res) => {
  try {
    const visits = await LabVisit.find({ mother: req.params.motherId }).sort({ visitDate: -1 });
    res.json(visits);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// POST /api/labs — log a completed lab visit with its test results
exports.createLabVisit = async (req, res) => {
  try {
    const { mother, visitDate, tests, notes } = req.body;
    if (!mother) return res.status(400).json({ message: 'mother is required' });
    if (!Array.isArray(tests) || !tests.length) return res.status(400).json({ message: 'At least one test result is required' });

    const visit = await LabVisit.create({
      mother, visitDate: visitDate || Date.now(), tests, notes, recordedBy: req.user._id,
    });
    res.status(201).json(visit);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
