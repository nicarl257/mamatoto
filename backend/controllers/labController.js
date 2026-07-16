const LabVisit = require('../models/LabVisit');
const { reassessMother } = require('../services/preeclampsia');

// GET /api/labs — all lab visits across mothers, for the Laboratory tab
exports.getAllLabVisits = async (req, res) => {
  try {
    const visits = await LabVisit.find({})
      .populate('mother', 'name county subCounty')
      .populate('recordedBy', 'name')
      .populate('recordedByLabScientist', 'name')
      .populate('orderedBy', 'name specialty')
      .sort({ visitDate: -1 })
      .limit(500);
    res.json(visits);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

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
    if (!notes || !notes.trim()) return res.status(400).json({ message: 'A note is required' });

    const visit = await LabVisit.create({
      mother, visitDate: visitDate || Date.now(), tests, notes: notes.trim(), recordedBy: req.user._id,
    });

    await reassessMother(mother, { io: req.app.get('io'), visitId: visit.visit });
    res.status(201).json(visit);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// PUT /api/labs/:id — the lab posts results against a pending order (or amends a completed one)
exports.fulfillLabVisit = async (req, res) => {
  try {
    const { tests, notes } = req.body;
    if (!Array.isArray(tests) || !tests.length) return res.status(400).json({ message: 'At least one test result is required' });
    if (!notes || !notes.trim()) return res.status(400).json({ message: 'A note is required' });

    const visit = await LabVisit.findById(req.params.id);
    if (!visit) return res.status(404).json({ message: 'Lab visit not found' });

    visit.tests = tests;
    visit.notes = notes.trim();
    visit.status = 'completed';
    visit.recordedBy = req.user._id;
    await visit.save();

    await reassessMother(visit.mother, { io: req.app.get('io'), visitId: visit.visit });
    res.json(visit);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
