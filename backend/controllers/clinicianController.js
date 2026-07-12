const Clinician = require('../models/Clinician');

exports.getClinicians = async (req, res) => {
  try {
    const clinicians = await Clinician.find({}).sort('name');
    res.json(clinicians);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.getClinician = async (req, res) => {
  try {
    const clinician = await Clinician.findById(req.params.id);
    if (!clinician) return res.status(404).json({ message: 'Clinician not found' });
    res.json(clinician);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.createClinician = async (req, res) => {
  try {
    const clinician = await Clinician.create(req.body);
    res.status(201).json(clinician);
  } catch (err) { res.status(400).json({ message: err.message }); }
};

exports.updateClinician = async (req, res) => {
  try {
    const clinician = await Clinician.findById(req.params.id);
    if (!clinician) return res.status(404).json({ message: 'Clinician not found' });
    const allowed = ['name', 'nationalId', 'specialty', 'department', 'phone', 'status'];
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    clinician.set(update);
    await clinician.save();
    res.json(clinician);
  } catch (err) { res.status(400).json({ message: err.message }); }
};
