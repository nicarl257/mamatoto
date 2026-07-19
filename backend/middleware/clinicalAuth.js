const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Clinician = require('../models/Clinician');

// Accepts a token from any portal that does antenatal clinical work - staff
// (User, no `type` on the token), nurses (User, type 'nurse') and doctors
// (Clinician, type 'clinician') - so shared clinical tooling does not need
// three near-identical routes behind three different auth middlewares.
//
// Lab scientists and mothers are refused: the lab portal's job is resulting
// requested tests, and this is a clinician-facing screening tool.
const protectClinicalUser = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Not authorized' });

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: 'Token invalid' });
  }

  try {
    if (decoded.type === 'labScientist') {
      return res.status(403).json({ message: 'Not permitted' });
    }

    if (decoded.type === 'clinician') {
      const clinician = await Clinician.findById(decoded.id);
      if (!clinician) return res.status(401).json({ message: 'Token invalid' });
      if (clinician.status !== 'Active') {
        return res.status(403).json({ message: 'This account has been deactivated' });
      }
      req.clinician = clinician;
      req.clinicalActor = { id: clinician._id, name: clinician.name, kind: 'clinician' };
      return next();
    }

    // Staff and nurses are both User documents.
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return res.status(401).json({ message: 'Token invalid' });
    if (user.role === 'patient') return res.status(403).json({ message: 'Not permitted' });

    req.user = user;
    req.clinicalActor = { id: user._id, name: user.name, kind: user.role };
    return next();
  } catch (err) {
    return res.status(500).json({ message: 'Authorization failed' });
  }
};

module.exports = { protectClinicalUser };
