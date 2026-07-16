const User = require('../models/User');

// Nurses don't have their own collection - they're Users with role
// 'nurse'. This controller is the admin-facing view over that subset,
// mirroring the Clinician/LabScientist admin-management pattern.

exports.getNurses = async (req, res) => {
  try {
    const nurses = await User.find({ role: 'nurse' }).select('-password').sort('-createdAt');
    res.json(nurses);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.getNurse = async (req, res) => {
  try {
    const nurse = await User.findOne({ _id: req.params.id, role: 'nurse' }).select('-password');
    if (!nurse) return res.status(404).json({ message: 'Nurse not found' });
    res.json(nurse);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.approveNurse = async (req, res) => {
  try {
    const nurse = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'nurse' },
      { approvalStatus: 'approved' },
      { new: true }
    ).select('-password');
    if (!nurse) return res.status(404).json({ message: 'Nurse not found' });
    res.json(nurse);
  } catch (err) { res.status(400).json({ message: err.message }); }
};

exports.rejectNurse = async (req, res) => {
  try {
    const nurse = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'nurse' },
      { approvalStatus: 'rejected' },
      { new: true }
    ).select('-password');
    if (!nurse) return res.status(404).json({ message: 'Nurse not found' });
    res.json(nurse);
  } catch (err) { res.status(400).json({ message: err.message }); }
};
