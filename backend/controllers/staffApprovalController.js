const mongoose = require('mongoose');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const { STAFF_ROLES, nationalIdInUse } = require('../services/staffRoles');

// Admin-facing approval queue for staff who created their own account. Rows
// come from two places because the roles are stored differently: nurses are
// Users with approvalStatus, everyone else is a StaffRequest that only
// becomes a roster record (Clinician / LabScientist / Radiologist) on
// approval. `kind` says which, so the client can address either one.

const pick = (source, fields) => Object.fromEntries(fields.map((field) => [field, source[field]]));

const nurseRow = (nurse) => ({
  id: nurse._id,
  kind: 'user',
  role: 'nurse',
  name: nurse.name,
  email: nurse.email,
  nationalId: nurse.nationalId,
  phone: nurse.phoneNumber,
  facility: nurse.facility,
  details: {},
  status: nurse.approvalStatus,
  createdAt: nurse.createdAt,
  reviewedBy: nurse.reviewedBy,
  reviewedAt: nurse.reviewedAt,
});

const requestRow = (request) => ({
  id: request._id,
  kind: 'request',
  role: request.role,
  name: request.name,
  email: request.email,
  nationalId: request.nationalId,
  phone: request.phone,
  facility: request.facility,
  details: pick(request, STAFF_ROLES[request.role].detailFields),
  status: request.status,
  createdAt: request.createdAt,
});

// A decision only applies to a pending record - anything else is either
// already decided (409) or not there at all (404).
const notActionable = (res, exists) =>
  res.status(exists ? 409 : 404).json({
    message: exists ? 'This request has already been decided' : 'Staff request not found',
  });

// GET /api/staff-approvals - every self-signup, newest first. The client
// splits it into Pending / Approved / Rejected.
exports.list = async (req, res) => {
  try {
    const [nurses, requests] = await Promise.all([
      User.find({ role: 'nurse' }).select('-password').lean(),
      StaffRequest.find({}).lean(),
    ]);
    const rows = [...nurses.map(nurseRow), ...requests.map(requestRow)]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

async function decideNurse(req, res, status) {
  const { id } = req.params;
  const nurse = await User.findOneAndUpdate(
    { _id: id, role: 'nurse', approvalStatus: 'pending' },
    { approvalStatus: status, reviewedBy: req.user._id, reviewedAt: new Date() },
    { new: true }
  ).select('-password').lean();
  if (!nurse) return notActionable(res, await User.exists({ _id: id, role: 'nurse' }));
  res.json(nurseRow(nurse));
}

async function rejectRequest(req, res) {
  const { id } = req.params;
  const request = await StaffRequest.findOneAndUpdate(
    { _id: id, status: 'pending' },
    { status: 'rejected', reviewedBy: req.user._id, reviewedAt: new Date() },
    { new: true }
  ).lean();
  if (!request) return notActionable(res, await StaffRequest.exists({ _id: id }));
  res.json(requestRow(request));
}

async function approveRequest(req, res) {
  const { id } = req.params;
  const pending = await StaffRequest.findOne({ _id: id, status: 'pending' }).lean();
  if (!pending) return notActionable(res, await StaffRequest.exists({ _id: id }));

  // Same ID already on a roster (e.g. an admin registered them directly since
  // they applied) would make HW sign-in ambiguous - see nationalIdInUse.
  if (await nationalIdInUse(pending.nationalId, { ignoreRequestId: pending._id })) {
    return res.status(409).json({
      message: 'Another staff record already uses this National ID. Resolve the duplicate before approving.',
    });
  }

  // Claim the request before creating anything, so two admins pressing
  // Approve at once can't both create a roster record.
  const rosterId = new mongoose.Types.ObjectId();
  const claimed = await StaffRequest.findOneAndUpdate(
    { _id: id, status: 'pending' },
    { status: 'approved', reviewedBy: req.user._id, reviewedAt: new Date(), rosterId },
    { new: true }
  ).lean();
  if (!claimed) return notActionable(res, true);

  const { Roster, detailFields } = STAFF_ROLES[claimed.role];
  try {
    await Roster.create({
      _id: rosterId,
      name: claimed.name,
      nationalId: claimed.nationalId,
      phone: claimed.phone,
      facility: claimed.facility,
      status: 'Active',
      ...pick(claimed, detailFields),
    });
  } catch (err) {
    // Put it back in the queue rather than leaving an "approved" request with
    // no roster record behind it.
    await StaffRequest.updateOne(
      { _id: id },
      { $set: { status: 'pending' }, $unset: { reviewedBy: 1, reviewedAt: 1, rosterId: 1 } }
    ).catch((revertErr) => console.error('Could not revert staff request', id, revertErr.message));
    return res.status(400).json({ message: err.message });
  }
  res.json(requestRow(claimed));
}

const decide = (status) => async (req, res) => {
  // Defense-in-depth: routes/staffApprovals.js already gates every route in
  // this file behind authorize('admin', 'super_admin'), so in the normal
  // request path this can never be false. It's checked again here, right
  // before the action it protects, so this handler still refuses a
  // non-admin even if it's ever reached a different way - mounted on a
  // second router without that middleware, called from another controller,
  // the middleware order in routes/staffApprovals.js accidentally changed -
  // rather than relying solely on that one call site staying correct forever.
  if (!['admin', 'super_admin'].includes(req.user?.role)) {
    return res.status(403).json({ message: 'Not permitted' });
  }
  const { kind, id } = req.params;
  if (!['user', 'request'].includes(kind) || !mongoose.isValidObjectId(id)) {
    return res.status(404).json({ message: 'Staff request not found' });
  }
  try {
    if (kind === 'user') return await decideNurse(req, res, status);
    return status === 'approved' ? await approveRequest(req, res) : await rejectRequest(req, res);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.approve = decide('approved');
exports.reject = decide('rejected');
