const Prescription = require('../models/Prescription');

// GET /api/prescriptions/:motherId
exports.getPrescriptions = async (req, res) => {
  try {
    const prescriptions = await Prescription.find({ mother: req.params.motherId })
      .populate('prescribedBy', 'name')
      .sort({ date: -1 });
    res.json(prescriptions);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

// POST /api/prescriptions — prescribe one or more drugs to a mother
exports.createPrescription = async (req, res) => {
  try {
    const { mother, drugs, notes, date } = req.body;
    if (!mother) return res.status(400).json({ message: 'mother is required' });
    if (!Array.isArray(drugs) || !drugs.length) return res.status(400).json({ message: 'At least one drug is required' });

    const prescription = await Prescription.create({
      mother, drugs, notes, date: date || Date.now(), prescribedBy: req.user._id,
    });
    res.status(201).json(prescription);
  } catch (err) { res.status(500).json({ message: err.message }); }
};
