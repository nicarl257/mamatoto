const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Public self-signup — restricted to frontline roles. Admin/super_admin accounts
// are created separately by a super_admin, never chosen by the registrant.
const SELF_SIGNUP_ROLES = ['nurse', 'doctor'];

exports.register = async (req, res) => {
  const { name, email, password } = req.body;
  const role = SELF_SIGNUP_ROLES.includes(req.body.role) ? req.body.role : 'nurse';
  try {
    const exists = await User.findOne({ email });
    if (exists) return res.status(400).json({ message: 'Email already exists' });
    const user = await User.create({ name, email, password, role });
    res.status(201).json({ token: generateToken(user._id), user: { id: user._id, name, email, role, facility: user.facility } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password)))
      return res.status(401).json({ message: 'Invalid credentials' });
    res.json({ token: generateToken(user._id), user: { id: user._id, name: user.name, email, role: user.role, facility: user.facility } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role, facility: user.facility } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/auth/facility — change the facility name shown in the header.
// Cosmetic only: does not affect which mothers/CHWs/data are visible.
exports.updateFacility = async (req, res) => {
  try {
    const { name, county, level } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ message: 'Facility name is required' });

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { facility: { name: name.trim(), county: (county || '').trim(), level: level || undefined } },
      { new: true }
    );
    res.json({ facility: user.facility });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
