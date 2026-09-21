const jwt = require('jsonwebtoken');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const { recordLogin } = require('../services/loginEvents');
const { getRole, text, parseFacility, nationalIdInUse } = require('../services/staffRoles');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Public self-signup for every staff role except admin/super_admin (see
// STAFF_ROLES). Either way the account starts pending and cannot sign in
// until an admin approves it:
//  - nurses become a pending User, since they can sign in with email + password;
//  - doctors, lab scientists and radiologists sign in by National ID + phone
//    against their roster, so their application waits in StaffRequest and the
//    roster record is only created on approval (staffApprovalController).
exports.register = async (req, res) => {
  const name = text(req.body.name);
  const email = text(req.body.email);
  const nationalId = text(req.body.nationalId);
  const phoneNumber = text(req.body.phoneNumber);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  // Clients from before the role picker only ever signed up nurses.
  const role = req.body.role || 'nurse';
  try {
    const roleConfig = getRole(role);
    if (!roleConfig) return res.status(400).json({ message: 'Please choose a valid staff role' });
    if (!name || !email) return res.status(400).json({ message: 'Name and email are required' });
    if (!nationalId || !phoneNumber) {
      return res.status(400).json({ message: 'National ID and phone number are required' });
    }
    const facility = parseFacility(req.body.facility);
    if (!facility) return res.status(400).json({ message: 'Please select your hospital' });

    const details = {};
    for (const field of roleConfig.detailFields) {
      details[field] = text(req.body[field]);
      if (!details[field]) return res.status(400).json({ message: `${field} is required for ${roleConfig.label.toLowerCase()}s` });
    }

    if (await nationalIdInUse(nationalId)) {
      return res.status(400).json({ message: 'An account or pending request already exists for this ID number' });
    }

    if (role === 'nurse') {
      if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
      const exists = await User.findOne({ email });
      if (exists) return res.status(400).json({ message: 'Email already exists' });
      await User.create({ name, email, password, role, nationalId, phoneNumber, facility, approvalStatus: 'pending' });
    } else {
      await StaffRequest.create({ role, name, email, nationalId, phone: phoneNumber, facility, ...details });
    }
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
