const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const CommunityHealthWorker = require('../models/CommunityHealthWorker');
const { STAFF_ROLES } = require('../services/staffRoles');
const { list, approve, reject } = require('./staffApprovalController');
const staffApprovalRoutes = require('../routes/staffApprovals');

const q = (value) => {
  const query = { select: () => query, lean: () => query, sort: () => query, then: (ok, fail) => Promise.resolve(value).then(ok, fail) };
  return query;
};

const makeRes = () => {
  const res = { statusCode: 200, body: undefined };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
};

const oid = () => new mongoose.Types.ObjectId();
const HOSPITAL = { name: 'Kapsabet Referral Hospital', county: 'Nandi', level: 5 };
const ADMIN = { _id: oid(), role: 'admin' };

const pendingDoctor = (over = {}) => ({
  _id: oid(), role: 'doctor', name: 'Dr Achieng', email: 'a@example.org', nationalId: '11111111',
  phone: '+254700111222', facility: HOSPITAL, specialty: 'Obstetrician', department: 'ANC',
  status: 'pending', createdAt: new Date('2026-09-01'), ...over,
});

const decide = async (handler, { kind, id }) => {
  const res = makeRes();
  await handler({ params: { kind, id: String(id) }, user: ADMIN }, res);
  return res;
};

// Stubs the duplicate-ID lookups (all clear unless `idInUse`) and the request
// collection. findOneAndUpdate echoes the update so the test can see what was
// claimed; it returns null when `claimable` is false (someone else got there).
function stubApproval(t, { request, idInUse = false, claimable = true, createFails = false } = {}) {
  for (const Model of [Clinician, LabScientist, Radiologist, CommunityHealthWorker, User]) {
    t.mock.method(Model, 'exists', () => q(idInUse && Model === Radiologist ? { _id: 'dup' } : null));
  }
  // exists() serves two callers: the duplicate-ID guard (filters on
  // status: 'pending') and the 404-vs-409 lookup (filters on _id only).
  t.mock.method(StaffRequest, 'exists', (filter) =>
    q(filter.status === 'pending' ? null : (request ? { _id: request._id } : null)));
  t.mock.method(StaffRequest, 'findOne', () => q(request && request.status === 'pending' ? request : null));
  const claim = t.mock.method(StaffRequest, 'findOneAndUpdate', (filter, update) =>
    q(claimable && request ? { ...request, ...update } : null));
  const revert = t.mock.method(StaffRequest, 'updateOne', () => Promise.resolve({}));
  const rosters = {};
  for (const [name, Model] of Object.entries({ doctor: Clinician, lab_scientist: LabScientist, radiologist: Radiologist, chw: CommunityHealthWorker })) {
    rosters[name] = t.mock.method(Model, 'create', async (doc) => {
      if (createFails) throw new Error('roster validation failed');
      return doc;
    });
  }
  return { claim, revert, rosters };
}

test('approving a doctor creates a Clinician from the application and marks it approved', async (t) => {
  const request = pendingDoctor();
  const { claim, rosters } = stubApproval(t, { request });
  const res = await decide(approve, { kind: 'request', id: request._id });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'approved');
  assert.equal(res.body.kind, 'request');

  const [, update] = claim.mock.calls[0].arguments;
  assert.equal(update.status, 'approved');
  assert.equal(update.reviewedBy, ADMIN._id);

  const created = rosters.doctor.mock.calls[0].arguments[0];
  assert.equal(String(created._id), String(update.rosterId), 'roster record id is the one recorded on the request');
  assert.deepEqual(
    { ...created, _id: undefined },
    { _id: undefined, name: 'Dr Achieng', nationalId: '11111111', phone: '+254700111222', facility: HOSPITAL, status: 'Active', specialty: 'Obstetrician', department: 'ANC' }
  );
});

test('lab scientists and radiologists map to their own roster models and fields', async (t) => {
  const lab = pendingDoctor({ role: 'lab_scientist', specialty: undefined, qualification: 'Lab Technologist', department: 'Hematology' });
  const labStub = stubApproval(t, { request: lab });
  await decide(approve, { kind: 'request', id: lab._id });
  const labCreated = labStub.rosters.lab_scientist.mock.calls[0].arguments[0];
  assert.equal(labCreated.qualification, 'Lab Technologist');
  assert.equal(labCreated.department, 'Hematology');
  assert.equal(labStub.rosters.doctor.mock.callCount(), 0);
});

test('a radiologist gets a qualification but no department', async (t) => {
  const rad = pendingDoctor({ role: 'radiologist', specialty: undefined, department: undefined, qualification: 'Sonographer' });
  const { rosters } = stubApproval(t, { request: rad });
  const res = await decide(approve, { kind: 'request', id: rad._id });
  assert.equal(res.statusCode, 200);
  const created = rosters.radiologist.mock.calls[0].arguments[0];
  assert.equal(created.qualification, 'Sonographer');
  assert.equal('department' in created, false);
});

test('a CHW application has no facility, and approval creates a CommunityHealthWorker keyed on county/sub-county', async (t) => {
  const chw = pendingDoctor({
    role: 'chw', specialty: undefined, department: undefined, facility: undefined,
    county: 'Nandi', subCounty: 'Aldai',
  });
  const { rosters } = stubApproval(t, { request: chw });
  const res = await decide(approve, { kind: 'request', id: chw._id });

  assert.equal(res.statusCode, 200);
  const created = rosters.chw.mock.calls[0].arguments[0];
  assert.deepEqual(
    { name: created.name, nationalId: created.nationalId, phone: created.phone, county: created.county, subCounty: created.subCounty, facility: created.facility },
    { name: 'Dr Achieng', nationalId: '11111111', phone: '+254700111222', county: 'Nandi', subCounty: 'Aldai', facility: undefined }
  );
  assert.equal(rosters.doctor.mock.callCount(), 0);
});

test('approving the same request twice cannot create two roster records', async (t) => {
  const request = pendingDoctor();
  // The claim loses the race: another admin already flipped it to approved.
  const { claim, rosters } = stubApproval(t, { request, claimable: false });
  const res = await decide(approve, { kind: 'request', id: request._id });
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /already been decided/);
  assert.equal(claim.mock.callCount(), 1, 'got as far as the claim, and lost it');
  assert.equal(rosters.doctor.mock.callCount(), 0);
});

test('an already-decided request is a 409, an unknown one a 404', async (t) => {
  const decided = pendingDoctor({ status: 'approved' });
  const { rosters } = stubApproval(t, { request: decided });
  assert.equal((await decide(approve, { kind: 'request', id: decided._id })).statusCode, 409);
  assert.equal(rosters.doctor.mock.callCount(), 0);

  stubApproval(t, { request: null });
  assert.equal((await decide(approve, { kind: 'request', id: oid() })).statusCode, 404);
});

test('a National ID that is now on a roster blocks approval before anything is claimed', async (t) => {
  const request = pendingDoctor();
  const { claim, rosters } = stubApproval(t, { request, idInUse: true });
  const res = await decide(approve, { kind: 'request', id: request._id });
  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /National ID/);
  assert.equal(claim.mock.callCount(), 0);
  assert.equal(rosters.doctor.mock.callCount(), 0);
});

test('if the roster record cannot be created the request goes back to pending', async (t) => {
  const request = pendingDoctor();
  const { revert } = stubApproval(t, { request, createFails: true });
  const res = await decide(approve, { kind: 'request', id: request._id });

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /roster validation failed/);
  assert.equal(revert.mock.callCount(), 1);
  const [filter, update] = revert.mock.calls[0].arguments;
  assert.equal(String(filter._id), String(request._id));
  assert.equal(update.$set.status, 'pending');
});

test('rejecting a request creates no roster record', async (t) => {
  const request = pendingDoctor();
  const { claim, rosters } = stubApproval(t, { request });
  const res = await decide(reject, { kind: 'request', id: request._id });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'rejected');
  assert.equal(claim.mock.calls[0].arguments[1].status, 'rejected');
  assert.equal(rosters.doctor.mock.callCount(), 0);
});

test('nurses are decided on the User record, and only while pending', async (t) => {
  const nurse = { _id: oid(), role: 'nurse', name: 'Nurse Joy', email: 'j@example.org', nationalId: '2', phoneNumber: '+254711', facility: HOSPITAL, approvalStatus: 'pending', createdAt: new Date() };
  const update = t.mock.method(User, 'findOneAndUpdate', (filter, change) => q({ ...nurse, ...change }));
  t.mock.method(User, 'exists', () => q({ _id: nurse._id }));

  const res = await decide(approve, { kind: 'user', id: nurse._id });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'approved');
  assert.equal(res.body.phone, '+254711');
  assert.deepEqual(update.mock.calls[0].arguments[0], { _id: String(nurse._id), role: 'nurse', approvalStatus: 'pending' });
  const [, nurseUpdate] = update.mock.calls[0].arguments;
  assert.equal(nurseUpdate.approvalStatus, 'approved');
  assert.equal(nurseUpdate.reviewedBy, ADMIN._id, 'a nurse decision is attributed to the admin who made it, same as a StaffRequest decision');
  assert.ok(nurseUpdate.reviewedAt instanceof Date);

  update.mock.mockImplementation(() => q(null));
  assert.equal((await decide(reject, { kind: 'user', id: nurse._id })).statusCode, 409);

  t.mock.method(User, 'exists', () => q(null));
  assert.equal((await decide(reject, { kind: 'user', id: oid() })).statusCode, 404);
});

test('an unknown kind or a malformed id is a 404, not a server error', async (t) => {
  stubApproval(t, { request: null });
  assert.equal((await decide(approve, { kind: 'admin', id: oid() })).statusCode, 404);
  assert.equal((await decide(approve, { kind: 'request', id: 'not-an-id' })).statusCode, 404);
  assert.equal((await decide(approve, { kind: 'user', id: '{"$ne":null,"x":1}' })).statusCode, 404);
});

test('the queue merges nurses and applications, newest first, without passwords', async (t) => {
  const nurse = { _id: oid(), role: 'nurse', name: 'Nurse Joy', email: 'j@example.org', nationalId: '2', phoneNumber: '+254711', facility: HOSPITAL, approvalStatus: 'pending', createdAt: new Date('2026-09-02') };
  const doctor = pendingDoctor({ createdAt: new Date('2026-09-03') });
  const userFind = t.mock.method(User, 'find', () => q([nurse]));
  t.mock.method(StaffRequest, 'find', () => q([doctor]));

  const res = makeRes();
  await list({}, res);

  assert.deepEqual(userFind.mock.calls[0].arguments[0], { role: 'nurse' });
  assert.deepEqual(res.body.map((r) => [r.kind, r.role, r.status]), [['request', 'doctor', 'pending'], ['user', 'nurse', 'pending']]);
  assert.deepEqual(res.body[0].details, { specialty: 'Obstetrician', department: 'ANC' });
  assert.equal(res.body.some((r) => 'password' in r), false);
});

test('StaffRequest roles stay in step with the roles that have a roster', () => {
  const rosterRoles = Object.entries(STAFF_ROLES).filter(([, cfg]) => cfg.Roster).map(([name]) => name);
  assert.deepEqual(StaffRequest.schema.path('role').enumValues, rosterRoles);
});

// Through the real router + protect/authorize, so the role gate is exercised
// rather than assumed.
async function callApi(t, { user, path, method = 'GET' }) {
  const app = express();
  app.use('/api/staff-approvals', staffApprovalRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  t.mock.method(User, 'findById', () => q(user));
  t.mock.method(User, 'find', () => q([]));
  t.mock.method(StaffRequest, 'find', () => q([]));

  const headers = user ? { Authorization: `Bearer ${jwt.sign({ id: 'abc' }, process.env.JWT_SECRET)}` } : {};
  return fetch(`http://127.0.0.1:${server.address().port}/api/staff-approvals${path}`, { method, headers });
}

test('the queue is open to admin and super_admin only', async (t) => {
  assert.equal((await callApi(t, { user: { _id: oid(), role: 'admin' }, path: '' })).status, 200);
  assert.equal((await callApi(t, { user: { _id: oid(), role: 'super_admin' }, path: '' })).status, 200);
  assert.equal((await callApi(t, { user: { _id: oid(), role: 'nurse' }, path: '' })).status, 403);
  assert.equal((await callApi(t, { user: { _id: oid(), role: 'doctor' }, path: '' })).status, 403);
  assert.equal((await callApi(t, { user: null, path: '' })).status, 401);
});

test('approve/reject refuse a non-admin even if called directly, bypassing authorize() entirely', async (t) => {
  // This is the defense-in-depth check inside staffApprovalController.decide
  // itself. It calls the controller function directly - no router, no
  // authorize() middleware in the path at all - so this only passes if that
  // inner check is doing real work, not just because the route wrapper
  // already stopped a bad request upstream (that's what the two tests above
  // cover).
  const request = pendingDoctor();
  const { rosters } = stubApproval(t, { request });
  for (const user of [{ role: 'nurse' }, { role: 'doctor' }, { role: 'patient' }, {}, undefined]) {
    const res = makeRes();
    await approve({ params: { kind: 'request', id: String(request._id) }, user }, res);
    assert.equal(res.statusCode, 403, `role ${JSON.stringify(user)} must be refused`);
  }
  assert.equal(rosters.doctor.mock.callCount(), 0, 'nothing was ever created');
});

test('a nurse cannot approve or reject through the endpoints either', async (t) => {
  const id = oid();
  const nurse = { _id: oid(), role: 'nurse' };
  const approveRes = await callApi(t, { user: nurse, path: `/request/${id}/approve`, method: 'PUT' });
  const rejectRes = await callApi(t, { user: nurse, path: `/user/${id}/reject`, method: 'PUT' });
  assert.equal(approveRes.status, 403);
  assert.equal(rejectRes.status, 403);
});

test('a clinician or lab token (no User behind it) is refused', async (t) => {
  // protect() finds no User for these tokens, so req.user is null.
  const res = await callApi(t, { user: null, path: '' });
  assert.equal(res.status, 401);
  const ghost = await (async () => {
    const app = express();
    app.use('/api/staff-approvals', staffApprovalRoutes);
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    t.after(() => server.close());
    t.mock.method(User, 'findById', () => q(null));
    return fetch(`http://127.0.0.1:${server.address().port}/api/staff-approvals`, {
      headers: { Authorization: `Bearer ${jwt.sign({ id: 'clinician-id', type: 'clinician' }, process.env.JWT_SECRET)}` },
    });
  })();
  assert.equal(ghost.status, 403);
});

test('approve/reject are rate-limited per admin account - real requests through the real router', async (t) => {
  // Confirms the decisionLimiter in routes/staffApprovals.js is actually
  // wired onto the PUT routes (rateLimit.test.js already covers the
  // limiter's own logic exhaustively, so this doesn't re-derive that - it
  // just proves this route uses it, at the number routes/staffApprovals.js
  // actually configures). One server reused for every call, both for speed
  // and because a fresh server per call would each start its own req.ip.
  const { _resetAll } = require('../middleware/rateLimit');
  _resetAll();

  const admin = { _id: oid(), role: 'admin' };
  const findById = t.mock.method(User, 'findById', () => q(admin));

  const app = express();
  app.use('/api/staff-approvals', staffApprovalRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/staff-approvals/request/not-an-id/approve`;
  const headers = { Authorization: `Bearer ${jwt.sign({ id: 'abc' }, process.env.JWT_SECRET)}` };
  const hit = () => fetch(url, { method: 'PUT', headers });

  // routes/staffApprovals.js sets max: 60. A malformed id is a fast, no-DB
  // 404 from the controller - cheap to repeat, and it still passes through
  // the limiter first either way.
  const LIMIT = 60;
  let lastStatus;
  for (let i = 0; i < LIMIT; i += 1) {
    const res = await hit();
    lastStatus = res.status;
  }
  assert.equal(lastStatus, 404, `the ${LIMIT}th request is still within budget (malformed id, not rate-limited)`);

  const overLimit = await hit();
  assert.equal(overLimit.status, 429, `request ${LIMIT + 1} is the same admin account's ${LIMIT + 1}th decision this hour`);
  assert.match((await overLimit.json()).message, /Too many staff decisions/);

  const otherAdmin = { _id: oid(), role: 'admin' };
  findById.mock.mockImplementation(() => q(otherAdmin));
  const otherRes = await hit();
  assert.equal(otherRes.status, 404, 'a DIFFERENT admin account has its own, unaffected budget');
});
