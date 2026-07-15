const jwt = require('jsonwebtoken');
const Mother = require('../models/Mother');

const generateToken = (id) =>
  jwt.sign({ id, type: 'mother' }, process.env.JWT_SECRET, { expiresIn: '7d' });

const normalizePhone = (phone = '') => phone.replace(/[\s-]/g, '');

// POST /api/mother-auth/login — mothers sign in with the National ID + phone
// number their facility captured at registration, same pattern as the
// clinician/lab-scientist rosters. No separate password or self-signup.
exports.login = async (req, res) => {
  try {
    const { nationalId, phone } = req.body;
    if (!nationalId || !phone) {
      return res.status(400).json({ message: 'National ID and phone number are required' });
    }

    const mother = await Mother.findOne({ nationalId: nationalId.trim() });
    if (!mother || normalizePhone(mother.phoneNumber) !== normalizePhone(phone)) {
      return res.status(401).json({ message: 'Invalid ID number or phone number' });
    }
    if (mother.isActive === false) {
      return res.status(403).json({ message: 'This account has been deactivated. Contact your health facility.' });
    }

    res.json({ token: generateToken(mother._id) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
