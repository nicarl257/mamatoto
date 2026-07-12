const LabScientist = require('../models/LabScientist');

exports.getLabScientists = async (req, res) => {
  try {
    const labScientists = await LabScientist.find({}).sort('name');
    res.json(labScientists);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.getLabScientist = async (req, res) => {
  try {
    const labScientist = await LabScientist.findById(req.params.id);
    if (!labScientist) return res.status(404).json({ message: 'Lab scientist not found' });
    res.json(labScientist);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.createLabScientist = async (req, res) => {
  try {
    const labScientist = await LabScientist.create(req.body);
    res.status(201).json(labScientist);
  } catch (err) { res.status(400).json({ message: err.message }); }
};

exports.updateLabScientist = async (req, res) => {
  try {
    const labScientist = await LabScientist.findById(req.params.id);
    if (!labScientist) return res.status(404).json({ message: 'Lab scientist not found' });
    const allowed = ['name', 'nationalId', 'qualification', 'department', 'phone', 'status'];
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    labScientist.set(update);
    await labScientist.save();
    res.json(labScientist);
  } catch (err) { res.status(400).json({ message: err.message }); }
};
