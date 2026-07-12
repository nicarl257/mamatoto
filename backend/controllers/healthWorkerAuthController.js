const jwt = require('jsonwebtoken');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');

const generateToken = (id, type) =>
  jwt.sign({ id, type }, process.env.JWT_SECRET, { expiresIn: '7d' });

const normalizePhone = (phone = '') => phone.replace(/[\s-]/g, '');

// POST /api/health-worker-auth/login — a single ID + phone form for any
// non-User staff roster (Clinician, LabScientist, ...). Tries each roster in
// turn and tells the frontend which one matched so it can route accordingly.
exports.login = async (req, res) => {
  try {
    const { nationalId, phone } = req.body;
    if (!nationalId || !phone) {
      return res.status(400).json({ message: 'National ID and phone number are required' });
    }
    const id = nationalId.trim();

    const clinician = await Clinician.findOne({ nationalId: id });
    if (clinician && normalizePhone(clinician.phone) === normalizePhone(phone)) {
      if (clinician.status !== 'Active') {
        return res.status(403).json({ message: 'This account has been deactivated. Contact your administrator.' });
      }
      return res.json({ token: generateToken(clinician._id, 'clinician'), workerType: 'clinician' });
    }

    const labScientist = await LabScientist.findOne({ nationalId: id });
    if (labScientist && normalizePhone(labScientist.phone) === normalizePhone(phone)) {
      if (labScientist.status !== 'Active') {
        return res.status(403).json({ message: 'This account has been deactivated. Contact your administrator.' });
      }
      return res.json({ token: generateToken(labScientist._id, 'labScientist'), workerType: 'labScientist' });
    }

    return res.status(401).json({ message: 'Invalid ID number or phone number' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
