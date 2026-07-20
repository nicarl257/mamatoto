const Mother = require('../models/Mother');
const { sendAssignmentSMS, sendManualNotifySMS } = require('../services/sms');
const { notifyMother, describeRecipients, joinList } = require('../services/motherNotify');

exports.getAllMothers = async (req, res) => {
  try {
    const mothers = await Mother.find({ isActive: { $ne: false } }).populate('assignedStaff', 'name role');
    res.json(mothers);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.getMother = async (req, res) => {
  try {
    const mother = await Mother.findById(req.params.id).populate('assignedStaff', 'name role');
    if (!mother) return res.status(404).json({ message: 'Mother not found' });
    res.json(mother);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.createMother = async (req, res) => {
  try {
    const mother = await Mother.create({ ...req.body, assignedStaff: req.user._id });

    // If a CHW was assigned at registration, notify them immediately
    if (mother.assignedCHW?.phone) {
      sendAssignmentSMS(mother.assignedCHW, mother).catch((err) =>
        console.error('Assignment SMS failed:', err.message)
      );
      const recipients = describeRecipients(mother, { includeKin: false });
      if (recipients.length > 0) {
        notifyMother(
          mother._id, 'ASSIGNMENT',
          `An SMS about your registration was sent to ${joinList(recipients)}.`
        ).catch((err) => console.error('Mother notification failed:', err.message));
      }
    }

    res.status(201).json(mother);
  } catch (err) { res.status(500).json({ message: err.message }); }
};

exports.updateMother = async (req, res) => {
  try {
    const mother = await Mother.findById(req.params.id);
    if (!mother) return res.status(404).json({ message: 'Mother not found' });
    const allowed = [
      'name','nationalId','dateOfBirth','age','gender','maritalStatus','educationLevel',
      'phoneNumber','nhifNumber',
      'county','subCounty','locationOfResidence','nearestHealthFacility','nextOfKinName','nextOfKinPhone','bloodType','allergies',
      'weekOfPregnancy','dueDate','assignedCHW','assignedClinician','deviceId','isActive',
      'riskFactors',
    ];
    const update = {};
    allowed.forEach((key) => { if (req.body[key] !== undefined) update[key] = req.body[key]; });
    mother.set(update);
    await mother.save();
    res.json(mother);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/mothers/:id/notify - manual alert trigger from dashboard
exports.notifyMother = async (req, res) => {
  try {
    const mother = await Mother.findById(req.params.id);
    if (!mother) return res.status(404).json({ message: 'Mother not found' });

    const results = await sendManualNotifySMS(mother);
    const sent = results.filter((r) => r.status === 'fulfilled').length;

    const recipients = describeRecipients(mother);
    if (recipients.length > 0) {
      notifyMother(
        mother._id, 'MANUAL_NOTIFY',
        `A check-in request was sent to ${joinList(recipients)}.`
      ).catch((err) => console.error('Mother notification failed:', err.message));
    }

    res.json({ sent, total: results.length });
  } catch (err) { res.status(500).json({ message: err.message }); }
};
