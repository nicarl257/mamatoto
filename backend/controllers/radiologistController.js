const Radiologist = require('../models/Radiologist');

exports.getRadiologists = async (req, res) => {
  try {
    const radiologists = await Radiologist.find({}).sort('name');
    res.json(radiologists);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.getRadiologist = async (req, res) => {
  try {
    const radiologist = await Radiologist.findById(req.params.id);
    if (!radiologist) return res.status(404).json({ message: 'Radiologist not found' });
    res.json(radiologist);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.createRadiologist = async (req, res) => {
  try {
    const radiologist = await Radiologist.create(req.body);
    res.status(201).json(radiologist);
  } catch (err) { res.status(400).json({ message: err.message }); }
};

exports.updateRadiologist = async (req, res) => {
  try {
    const radiologist = await Radiologist.findById(req.params.id);
    if (!radiologist) return res.status(404).json({ message: 'Radiologist not found' });
    const allowed = ['name', 'nationalId', 'qualification', 'phone', 'status'];
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    radiologist.set(update);
    await radiologist.save();
    res.json(radiologist);
  } catch (err) { res.status(400).json({ message: err.message }); }
};
