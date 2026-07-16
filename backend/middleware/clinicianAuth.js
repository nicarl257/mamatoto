const jwt = require('jsonwebtoken');
const Clinician = require('../models/Clinician');

// Verifies a clinician-portal JWT (separate from the staff/User token) and
// attaches the roster record - clinicians are not User accounts.
const protectClinician = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Not authorized' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type !== 'clinician') return res.status(401).json({ message: 'Token invalid' });

    const clinician = await Clinician.findById(decoded.id);
    if (!clinician) return res.status(401).json({ message: 'Token invalid' });
    if (clinician.status !== 'Active') return res.status(403).json({ message: 'This account has been deactivated' });

    req.clinician = clinician;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token invalid' });
  }
};

module.exports = { protectClinician };
