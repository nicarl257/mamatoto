const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const { register } = require('./authController');

// Thenable stand-in for a Mongoose query, so `await Model.exists(...)` and
// chained `.select().lean()` calls both resolve to `value`.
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

const HOSPITAL = { name: 'Kapsabet Referral Hospital', county: 'Nandi', level: 5 };
const base = {
  name: 'Wanjiru Kamau',
  email: 'wanjiru@example.org',
  nationalId: '27725393',
  phoneNumber: '+254712345678',
  facility: HOSPITAL,
};

// Stubs every collection the duplicate-ID check reads, and records creates.
function stub(t, { idInUse = false, emailTaken = false } = {}) {
  const found = idInUse ? { _id: 'x' } : null;
  for (const Model of [Clinician, LabScientist, Radiologist, User, StaffRequest]) {
    t.mock.method(Model, 'exists', () => q(Model === Clinician ? found : null));
  }
  t.mock.method(User, 'findOne', () => q(emailTaken ? { _id: 'u' } : null));
  const userCreate = t.mock.method(User, 'create', async (doc) => doc);
  const requestCreate = t.mock.method(StaffRequest, 'create', async (doc) => doc);
  return { userCreate, requestCreate };
}

async function signup(body) {
  const res = makeRes();
  await register({ body }, res);
  return res;
}

test('a doctor application goes to StaffRequest, never to Users', async (t) => {
  const { userCreate, requestCreate } = stub(t);
  const res = await signup({ ...base, role: 'doctor', specialty: 'Obstetrician', department: 'ANC' });

  assert.equal(res.statusCode, 201);
  assert.equal(res.body.pending, true);
  assert.equal(userCreate.mock.callCount(), 0);
  assert.equal(requestCreate.mock.callCount(), 1);
  assert.deepEqual(requestCreate.mock.calls[0].arguments[0], {
    role: 'doctor',
    name: 'Wanjiru Kamau',
    email: 'wanjiru@example.org',
    nationalId: '27725393',
    phone: '+254712345678',
    facility: { name: 'Kapsabet Referral Hospital', county: 'Nandi', level: 5 },
    specialty: 'Obstetrician',
    department: 'ANC',
  });
});

test('lab scientist and radiologist carry only their own detail fields', async (t) => {
  const { requestCreate } = stub(t);
  await signup({ ...base, role: 'lab_scientist', qualification: 'Lab Technologist', department: 'Hematology', specialty: 'ignored' });
  await signup({ ...base, role: 'radiologist', qualification: 'Sonographer', department: 'ignored' });

  const [lab, rad] = requestCreate.mock.calls.map((c) => c.arguments[0]);
  assert.equal(lab.qualification, 'Lab Technologist');
  assert.equal(lab.department, 'Hematology');
  assert.equal('specialty' in lab, false);
  assert.equal(rad.qualification, 'Sonographer');
  assert.equal('department' in rad, false);
});

test('a nurse becomes a pending User with the chosen hospital', async (t) => {
  const { userCreate, requestCreate } = stub(t);
  const res = await signup({ ...base, role: 'nurse', password: 'secret1' });

  assert.equal(res.statusCode, 201);
  assert.equal(requestCreate.mock.callCount(), 0);
  const created = userCreate.mock.calls[0].arguments[0];
  assert.equal(created.role, 'nurse');
  assert.equal(created.approvalStatus, 'pending');
  assert.deepEqual(created.facility, HOSPITAL);
});

test('no role given still means nurse (clients from before the role picker)', async (t) => {
  const { userCreate } = stub(t);
  const res = await signup({ ...base, password: 'secret1' });
  assert.equal(res.statusCode, 201);
  assert.equal(userCreate.mock.calls[0].arguments[0].role, 'nurse');
});

test('admin, super_admin, and inherited object keys can never be self-registered', async (t) => {
  const { userCreate, requestCreate } = stub(t);
  for (const role of ['admin', 'super_admin', 'patient', 'constructor', '__proto__', 'toString', ['nurse'], { $ne: '' }]) {
    const res = await signup({ ...base, role, password: 'secret1' });
    assert.equal(res.statusCode, 400, `role ${JSON.stringify(role)} should be rejected`);
  }
  assert.equal(userCreate.mock.callCount(), 0);
  assert.equal(requestCreate.mock.callCount(), 0);
});

test('a hospital is required, and only Level 5 or 6 is accepted', async (t) => {
  stub(t);
  const noHospital = await signup({ ...base, role: 'nurse', password: 'secret1', facility: undefined });
  assert.equal(noHospital.statusCode, 400);
  assert.match(noHospital.body.message, /hospital/i);

  for (const level of [3, 4, 7, '', null, 'abc']) {
    const res = await signup({ ...base, role: 'nurse', password: 'secret1', facility: { ...HOSPITAL, level } });
    assert.equal(res.statusCode, 400, `level ${level} should be rejected`);
  }
  const level6 = await signup({ ...base, role: 'nurse', password: 'secret1', facility: { name: 'Kenyatta National Hospital', county: 'Nairobi', level: 6 } });
  assert.equal(level6.statusCode, 201);
});

test('role-specific details are required, because roster records need them', async (t) => {
  const { requestCreate } = stub(t);
  const noSpecialty = await signup({ ...base, role: 'doctor', department: 'ANC' });
  const noDepartment = await signup({ ...base, role: 'doctor', specialty: 'Obstetrician' });
  const noQualification = await signup({ ...base, role: 'radiologist' });
  assert.deepEqual([noSpecialty, noDepartment, noQualification].map((r) => r.statusCode), [400, 400, 400]);
  assert.match(noSpecialty.body.message, /specialty/);
  assert.equal(requestCreate.mock.callCount(), 0);
});

test('an ID number already on a roster, as a nurse, or pending is refused', async (t) => {
  const { requestCreate } = stub(t, { idInUse: true });
  const res = await signup({ ...base, role: 'doctor', specialty: 'Obstetrician', department: 'ANC' });
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /ID number/);
  assert.equal(requestCreate.mock.callCount(), 0);
});

test('nurses still need a 6+ character password and a unique email', async (t) => {
  stub(t);
  const short = await signup({ ...base, role: 'nurse', password: '12345' });
  assert.equal(short.statusCode, 400);

  stub(t, { emailTaken: true });
  const taken = await signup({ ...base, role: 'nurse', password: 'secret1' });
  assert.equal(taken.statusCode, 400);
  assert.match(taken.body.message, /Email already exists/);
});

test('doctors are not asked for a password', async (t) => {
  const { requestCreate } = stub(t);
  const res = await signup({ ...base, role: 'doctor', specialty: 'Obstetrician', department: 'ANC' });
  assert.equal(res.statusCode, 201);
  assert.equal('password' in requestCreate.mock.calls[0].arguments[0], false);
});

test('non-string body values are rejected instead of reaching a query', async (t) => {
  const { userCreate } = stub(t);
  const res = await signup({ ...base, role: 'nurse', password: 'secret1', email: { $ne: '' }, nationalId: { $gt: '' } });
  assert.equal(res.statusCode, 400);
  assert.equal(userCreate.mock.callCount(), 0);
});
