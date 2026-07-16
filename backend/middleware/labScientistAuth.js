const jwt = require('jsonwebtoken');
const LabScientist = require('../models/LabScientist');

// Verifies a lab-scientist-portal JWT - lab scientists are not User accounts.
const protectLabScientist = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Not authorized' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type !== 'labScientist') return res.status(401).json({ message: 'Token invalid' });

    const labScientist = await LabScientist.findById(decoded.id);
    if (!labScientist) return res.status(401).json({ message: 'Token invalid' });
    if (labScientist.status !== 'Active') return res.status(403).json({ message: 'This account has been deactivated' });

    req.labScientist = labScientist;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token invalid' });
  }
};

module.exports = { protectLabScientist };
