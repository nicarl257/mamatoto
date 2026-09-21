const jwt = require('jsonwebtoken');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const { recordLogin } = require('../services/loginEvents');

const generateToken = (id, type) =>
  jwt.sign({ id, type }, process.env.JWT_SECRET, { expiresIn: '7d' });

const normalizePhone = (phone = '') => phone.replace(/[\s-]/g, '');

// POST /api/health-worker-auth/login - a single ID + phone form for any
// non-User staff roster (Clinician, LabScientist, ...). Tries each roster in
// turn and tells the frontend which one matched so it can route accordingly.
exports.login = async (req, res) => {
  try {
    const { nationalId, phone } = req.body;
    if (!nationalId || !phone) {
      return res.status(400).json({ message: 'National ID and phone number are required' });
    }
    const id = nationalId.trim();

    const clinician = await Clinician.findOne({ nationalId: id });
    if (clinician && normalizePhone(clinician.phone) === normalizePhone(phone)) {
      if (clinician.status !== 'Active') {
        return res.status(403).json({ message: 'This account has been deactivated. Contact your administrator.' });
      }
      return res.json({ token: generateToken(clinician._id, 'clinician'), workerType: 'clinician' });
    }

    const labScientist = await LabScientist.findOne({ nationalId: id });
    if (labScientist && normalizePhone(labScientist.phone) === normalizePhone(phone)) {
      if (labScientist.status !== 'Active') {
        return res.status(403).json({ message: 'This account has been deactivated. Contact your administrator.' });
      }
      return res.json({ token: generateToken(labScientist._id, 'labScientist'), workerType: 'labScientist' });
    }

    const radiologist = await Radiologist.findOne({ nationalId: id });
    if (radiologist && normalizePhone(radiologist.phone) === normalizePhone(phone)) {
      if (radiologist.status !== 'Active') {
        return res.status(403).json({ message: 'This account has been deactivated. Contact your administrator.' });
      }
      return res.json({ token: generateToken(radiologist._id, 'radiologist'), workerType: 'radiologist' });
    }

    // Nurses are Users (role: 'nurse'), not a separate roster - same
    // self-signup + admin-approval flow as today, just a second way in.
    const nurse = await User.findOne({ role: 'nurse', nationalId: id });
    if (nurse && normalizePhone(nurse.phoneNumber) === normalizePhone(phone)) {
      if (nurse.approvalStatus === 'pending') {
        return res.status(403).json({ message: 'Your account is awaiting admin approval.' });
      }
      if (nurse.approvalStatus === 'rejected') {
        return res.status(403).json({ message: 'Your account request was not approved. Contact your facility administrator.' });
      }
      await recordLogin(nurse, 'hw_tab', req.app.get('io'));
      // Payload is just { id, type } - protect() only ever reads decoded.id,
      // so this token works against every existing protect()-gated route
      // exactly like the one issued by /api/auth/login.
      return res.json({ token: generateToken(nurse._id, 'nurse'), workerType: 'nurse' });
    }

    // Self-signup applicants (doctor / lab scientist / radiologist) have no
    // roster record until approved, so without this they would just see
    // "Invalid ID number or phone number". Newest application wins, so a
    // re-application after a rejection reads as pending.
    const application = await StaffRequest.findOne({ nationalId: id, status: { $in: ['pending', 'rejected'] } }).sort('-createdAt');
    if (application && normalizePhone(application.phone) === normalizePhone(phone)) {
      return res.status(403).json({
        message: application.status === 'pending'
          ? 'Your account is awaiting admin approval.'
          : 'Your account request was not approved. Contact your facility administrator.',
      });
    }

    return res.status(401).json({ message: 'Invalid ID number or phone number' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
