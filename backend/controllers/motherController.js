const Mother = require('../models/Mother');

exports.getAllMothers = async (req, res) => {
  try {
    const mothers = await Mother.find({ isActive: true }).populate('assignedStaff', 'name role');
    res.json(mothers);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.getMother = async (req, res) => {
  try {
    const mother = await Mother.findById(req.params.id).populate('assignedStaff', 'name role');
    if (!mother) return res.status(404).json({ message: 'Mother not found' });
    res.json(mother);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.createMother = async (req, res) => {
  try {
    const mother = await Mother.create({ ...req.body, assignedStaff: req.user._id });
    res.status(201).json(mother);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.updateMother = async (req, res) => {
  try {
    const mother = await Mother.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(mother);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
