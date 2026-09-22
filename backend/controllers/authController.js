const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const { recordLogin } = require('../services/loginEvents');
const { getRole, text, parseFacility, nationalIdInUse } = require('../services/staffRoles');
const { isValidPhoneNumber } = require('../services/phoneFormats');

const generateToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });

// Public self-signup for every staff role except admin/super_admin (see
// STAFF_ROLES). Either way the account starts pending and cannot sign in
// until an admin approves it:
//  - nurses become a pending User, since they can (eventually) sign in with
//    email + password - but not yet with one they've chosen, see below;
//  - doctors, lab scientists and radiologists sign in by National ID + phone
//    against their roster, so their application waits in StaffRequest and the
//    roster record is only created on approval (staffApprovalController).
exports.register = async (req, res) => {
  const name = text(req.body.name);
  const email = text(req.body.email);
  const nationalId = text(req.body.nationalId);
  const phoneNumber = text(req.body.phoneNumber);
  // Clients from before the role picker only ever signed up nurses.
  const role = req.body.role || 'nurse';
  try {
    const roleConfig = getRole(role);
    if (!roleConfig) return res.status(400).json({ message: 'Please choose a valid staff role' });
    if (!name || !email) return res.status(400).json({ message: 'Name and email are required' });
    if (!nationalId || !phoneNumber) {
      return res.status(400).json({ message: 'National ID and phone number are required' });
    }
    if (!isValidPhoneNumber(phoneNumber)) {
      return res.status(400).json({ message: 'Please enter a valid phone number for your country' });
    }

    // 'facility' roles (nurse/doctor/lab scientist/radiologist) work out of a
    // Level 5/6 hospital; the one 'community' role (CHW) works a county and
    // sub-county instead and has no hospital at all - see STAFF_ROLES. Either
    // way roleConfig.detailFields ends up populated on `details`, so it's
    // available to the approval controller and the admin queue's display the
    // same way regardless of which branch filled it.
    let facility = null;
    const details = {};
    if (roleConfig.location === 'facility') {
      facility = parseFacility(req.body.facility);
      if (!facility) return res.status(400).json({ message: 'Please select your hospital' });
      for (const field of roleConfig.detailFields) {
        details[field] = text(req.body[field]);
        if (!details[field]) return res.status(400).json({ message: `${field} is required for ${roleConfig.label.toLowerCase()}s` });
      }
    } else {
      details.county = text(req.body.county);
      details.subCounty = text(req.body.subCounty);
      if (!details.county || !details.subCounty) {
        return res.status(400).json({ message: 'Please select your county and sub-county' });
      }
    }

    if (await nationalIdInUse(nationalId)) {
      return res.status(400).json({ message: 'An account or pending request already exists for this ID number' });
    }

    if (role === 'nurse') {
      const exists = await User.findOne({ email });
      if (exists) return res.status(400).json({ message: 'Email already exists' });
      // No password yet - a nurse only picks one once an admin/super_admin has
      // confirmed them (Carl's call). Until then this placeholder is what's on
      // the record: random, never sent anywhere, and irrelevant to signing in
      // anyway, since the HW tab (ID + phone) never checks it. hasPassword:
      // false is what tells the nurse portal to prompt for a real one -
      // PUT /api/auth/password sets it and flips this back to true.
      const placeholderPassword = crypto.randomBytes(24).toString('hex');
      await User.create({ name, email, password: placeholderPassword, hasPassword: false, role, nationalId, phoneNumber, facility, approvalStatus: 'pending' });
    } else {
      // facility is only present for 'facility' roles - omit rather than send
      // null, so a 'community' role's request has no facility key at all.
      await StaffRequest.create({ role, name, email, nationalId, phone: phoneNumber, ...(facility ? { facility } : {}), ...details });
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
  // req.body.email was passed straight into User.findOne({ email }) before -
  // a client sending an object instead of a string (e.g. { "$gt": "" })
  // turns that into a Mongo query operator instead of an equality match,
  // which can select an arbitrary user (the classic NoSQL-injection shape).
  // Requiring a string closes that off before it ever reaches the query.
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  try {
    if (!email || !password) return res.status(401).json({ message: 'Invalid credentials' });
    const user = await User.findOne({ email });
    if (!user || !(await user.matchPassword(password)))
      return res.status(401).json({ message: 'Invalid credentials' });
    if (user.approvalStatus === 'pending')
      return res.status(403).json({ message: 'Your account is awaiting admin approval.' });
    if (user.approvalStatus === 'rejected')
      return res.status(403).json({ message: 'Your account request was not approved. Contact your facility administrator.' });
    await recordLogin(user, 'password', req.app.get('io'));
    res.json({ token: generateToken(user._id), user: { id: user._id, name: user.name, email, role: user.role, facility: user.facility, hasPassword: user.hasPassword } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user: { id: user._id, name: user.name, email: user.email, role: user.role, facility: user.facility, hasPassword: user.hasPassword } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// PUT /api/auth/password - lets the signed-in account set (or change) its own
// password. This is how a nurse who signed up under the "no password yet"
// flow gets one, once they can already reach this route by having signed in
// on the HW tab (see hasPassword on the User model for why signing in never
// needed one in the first place). Open to any role, not just nurse - a
// generic "change my password" is a reasonable thing for admin/super_admin
// to have too, and this only ever touches req.user's own record.
exports.setPassword = async (req, res) => {
  try {
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters' });
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    user.password = password;
    user.hasPassword = true;
    await user.save();
    res.json({ message: 'Password set.' });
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
