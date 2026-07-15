const jwt = require('jsonwebtoken');
const Mother = require('../models/Mother');

// Verifies a mother-portal JWT, matched against her clinical record
// (National ID + phone), not a separate self-registered account.
const protectMotherRecord = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'Not authorized' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type !== 'mother') return res.status(401).json({ message: 'Token invalid' });

    const mother = await Mother.findById(decoded.id);
    if (!mother) return res.status(401).json({ message: 'Token invalid' });
    if (mother.isActive === false) return res.status(403).json({ message: 'This account has been deactivated' });

    req.motherRecord = mother;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token invalid' });
  }
};

module.exports = { protectMotherRecord };
