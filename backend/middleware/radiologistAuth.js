const jwt = require('jsonwebtoken');
const Radiologist = require('../models/Radiologist');

// Verifies a radiologist-portal JWT - radiologists are not User accounts.
const protectRadiologist = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Not authorized' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type !== 'radiologist') return res.status(401).json({ message: 'Token invalid' });

    const radiologist = await Radiologist.findById(decoded.id);
    if (!radiologist) return res.status(401).json({ message: 'Token invalid' });
    if (radiologist.status !== 'Active') return res.status(403).json({ message: 'This account has been deactivated' });

    req.radiologist = radiologist;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token invalid' });
  }
};

module.exports = { protectRadiologist };
