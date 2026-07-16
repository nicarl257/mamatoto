const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { recordLogin } = require('../services/loginEvents');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Public self-signup - nurses only. Doctors/lab scientists are onboarded
// through the separate Clinician/LabScientist admin flows (ID + phone
// login), and admin/super_admin accounts are created separately by a
// super_admin, never chosen by the registrant.
const SELF_SIGNUP_ROLES = ['nurse'];

exports.register = async (req, res) => {
  const { name, email, password, nationalId, phoneNumber } = req.body;
  const role = SELF_SIGNUP_ROLES.includes(req.body.role) ? req.body.role : 'nurse';
  try {
    if (!nationalId?.trim() || !phoneNumber?.trim()) {
      return res.status(400).json({ message: 'National ID and phone number are required' });
    }
    const exists = await User.findOne({ email });
    if (exists) return res.status(400).json({ message: 'Email already exists' });
    await User.create({ name, email, password, role, nationalId, phoneNumber, approvalStatus: 'pending' });
    // No token - the account can't sign in until an admin approves it.
    res.status(201).json({
      pending: true,
      message: 'Account created. An admin will review and approve your account before you can sign in.',
    });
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
    if (user.approvalStatus === 'pending')
      return res.status(403).json({ message: 'Your account is awaiting admin approval.' });
    if (user.approvalStatus === 'rejected')
      return res.status(403).json({ message: 'Your account request was not approved. Contact your facility administrator.' });
    await recordLogin(user, 'password', req.app.get('io'));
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

// PUT /api/auth/facility - change the facility name shown in the header.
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
