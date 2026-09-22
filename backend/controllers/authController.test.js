const test = require('node:test');
const assert = require('node:assert/strict');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const CommunityHealthWorker = require('../models/CommunityHealthWorker');
const { register, setPassword, login } = require('./authController');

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
  for (const Model of [Clinician, LabScientist, Radiologist, CommunityHealthWorker, User, StaffRequest]) {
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

test('a nurse becomes a pending User with the chosen hospital and a random, unset password', async (t) => {
  const { userCreate, requestCreate } = stub(t);
  const res = await signup({ ...base, role: 'nurse' });

  assert.equal(res.statusCode, 201);
  assert.equal(requestCreate.mock.callCount(), 0);
  const created = userCreate.mock.calls[0].arguments[0];
  assert.equal(created.role, 'nurse');
  assert.equal(created.approvalStatus, 'pending');
  assert.deepEqual(created.facility, HOSPITAL);
  assert.equal(created.hasPassword, false);
  assert.equal(typeof created.password, 'string');
  assert.ok(created.password.length >= 32, 'placeholder is a long random string, not something guessable');
});

test('a password sent at signup is ignored - a nurse never picks their own here, even if a client sends one', async (t) => {
  const { userCreate } = stub(t);
  const res = await signup({ ...base, role: 'nurse', password: 'whatever-i-want' });
  assert.equal(res.statusCode, 201);
  assert.notEqual(userCreate.mock.calls[0].arguments[0].password, 'whatever-i-want');
});

test('no role given still means nurse (clients from before the role picker)', async (t) => {
  const { userCreate } = stub(t);
  const res = await signup({ ...base });
  assert.equal(res.statusCode, 201);
  assert.equal(userCreate.mock.calls[0].arguments[0].role, 'nurse');
});

test('admin, super_admin, and inherited object keys can never be self-registered', async (t) => {
  const { userCreate, requestCreate } = stub(t);
  for (const role of ['admin', 'super_admin', 'patient', 'constructor', '__proto__', 'toString', ['nurse'], { $ne: '' }]) {
    const res = await signup({ ...base, role });
    assert.equal(res.statusCode, 400, `role ${JSON.stringify(role)} should be rejected`);
  }
  assert.equal(userCreate.mock.callCount(), 0);
  assert.equal(requestCreate.mock.callCount(), 0);
});

test('a hospital is required, and only Level 5 or 6 is accepted', async (t) => {
  stub(t);
  const noHospital = await signup({ ...base, role: 'nurse', facility: undefined });
  assert.equal(noHospital.statusCode, 400);
  assert.match(noHospital.body.message, /hospital/i);

  for (const level of [3, 4, 7, '', null, 'abc']) {
    const res = await signup({ ...base, role: 'nurse', facility: { ...HOSPITAL, level } });
    assert.equal(res.statusCode, 400, `level ${level} should be rejected`);
  }
  const level6 = await signup({ ...base, role: 'nurse', facility: { name: 'Kenyatta National Hospital', county: 'Nairobi', level: 6 } });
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

test('nurses still need a unique email', async (t) => {
  stub(t, { emailTaken: true });
  const taken = await signup({ ...base, role: 'nurse' });
  assert.equal(taken.statusCode, 400);
  assert.match(taken.body.message, /Email already exists/);
});

test('two nurses get two different placeholder passwords', async (t) => {
  const { userCreate } = stub(t);
  await signup({ ...base, role: 'nurse', nationalId: '11111111' });
  await signup({ ...base, role: 'nurse', nationalId: '22222222' });
  const [first, second] = userCreate.mock.calls.map((c) => c.arguments[0].password);
  assert.notEqual(first, second);
});

test('doctors are not asked for a password', async (t) => {
  const { requestCreate } = stub(t);
  const res = await signup({ ...base, role: 'doctor', specialty: 'Obstetrician', department: 'ANC' });
  assert.equal(res.statusCode, 201);
  assert.equal('password' in requestCreate.mock.calls[0].arguments[0], false);
});

test('non-string body values are rejected instead of reaching a query', async (t) => {
  const { userCreate } = stub(t);
  const res = await signup({ ...base, role: 'nurse', email: { $ne: '' }, nationalId: { $gt: '' } });
  assert.equal(res.statusCode, 400);
  assert.equal(userCreate.mock.callCount(), 0);
});

test('a CHW application collects county + sub-county instead of a hospital', async (t) => {
  const { requestCreate } = stub(t);
  const { facility, ...noFacility } = base;
  const res = await signup({ ...noFacility, role: 'chw', county: 'Nandi', subCounty: 'Aldai' });

  assert.equal(res.statusCode, 201);
  const created = requestCreate.mock.calls[0].arguments[0];
  assert.equal(created.county, 'Nandi');
  assert.equal(created.subCounty, 'Aldai');
  assert.equal('facility' in created, false, 'a community role never gets a facility key');
});

test('a CHW application without both county and sub-county is refused, even with a hospital sent anyway', async (t) => {
  stub(t);
  const missingSubCounty = await signup({ ...base, role: 'chw', county: 'Nandi' });
  assert.equal(missingSubCounty.statusCode, 400);
  assert.match(missingSubCounty.body.message, /county and sub-county/);

  const missingBoth = await signup({ ...base, role: 'chw' });
  assert.equal(missingBoth.statusCode, 400);
});

test('phone numbers are checked against their country\'s digit length', async (t) => {
  stub(t);
  // Kenya (+254) needs exactly 9 digits.
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+25471234567' })).statusCode, 400, 'too short for Kenya');
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+2547123456789' })).statusCode, 400, 'too long for Kenya');
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+254712345678' })).statusCode, 201, 'exactly 9 digits for Kenya is accepted');
  // Burundi (+257) needs exactly 8 digits, one shorter than Kenya.
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+25779123456' })).statusCode, 201, '8 digits for Burundi is accepted');
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+257791234567' })).statusCode, 400, '9 digits is too long for Burundi');
  // US (+1) needs exactly 10 digits.
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+12015550123' })).statusCode, 201, '10 digits for US is accepted');
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '+1201555012' })).statusCode, 400, '9 digits is too short for US');
  // Unknown / malformed country code.
  assert.equal((await signup({ ...base, role: 'nurse', phoneNumber: '712345678' })).statusCode, 400, 'no country code at all is refused');
});

// setPassword operates on a Mongoose document (it calls user.save()), unlike
// register()'s User.create(), so it needs its own document-shaped stub
// rather than the query stub `q()`.
async function callSetPassword(t, body, { saveFails = false } = {}) {
  const doc = { password: 'placeholder', hasPassword: false };
  doc.save = t.mock.fn(async () => {
    if (saveFails) throw new Error('save failed');
  });
  t.mock.method(User, 'findById', async () => doc);
  const res = makeRes();
  await setPassword({ body, user: { id: 'nurse-id' } }, res);
  return { res, doc };
}

test('setPassword needs 6+ characters and sets hasPassword true on the actual document', async (t) => {
  const short = await callSetPassword(t, { password: '12345' });
  assert.equal(short.res.statusCode, 400);
  assert.equal(short.doc.save.mock.callCount(), 0, 'never saved on a rejected length');

  const { res, doc } = await callSetPassword(t, { password: 'a-real-password' });
  assert.equal(res.statusCode, 200);
  assert.equal(doc.password, 'a-real-password');
  assert.equal(doc.hasPassword, true);
  assert.equal(doc.save.mock.callCount(), 1);
});

test('setPassword is scoped to req.user.id - it can never take a target id from the body', async (t) => {
  const { doc } = await callSetPassword(t, { password: 'a-real-password', id: 'someone-elses-id', userId: 'someone-elses-id' });
  assert.equal(User.findById.mock.calls[0].arguments[0], 'nurse-id', 'looked up by the authenticated user, not anything from the body');
  assert.equal(doc.hasPassword, true);
});

// login() used to pass req.body.email straight into User.findOne({ email }).
// A non-string email (a Mongo operator object, e.g. { $gt: "" }) turns an
// equality match into a query condition instead - these tests are the
// regression guard for closing that off.
async function callLogin(t, body, { findUser } = {}) {
  const findOne = t.mock.method(User, 'findOne', async () => findUser ?? null);
  const res = makeRes();
  await login({ body, app: { get: () => undefined } }, res);
  return { res, findOne };
}

test('login rejects a non-string email or password before ever querying the database', async (t) => {
  for (const body of [
    { email: { $gt: '' }, password: 'x' },
    { email: 'a@b.com', password: { $ne: null } },
    { email: ['a@b.com'], password: 'x' },
    { email: 'a@b.com' }, // password missing entirely
    {},
  ]) {
    const { res, findOne } = await callLogin(t, body);
    assert.equal(res.statusCode, 401, `body ${JSON.stringify(body)} should be rejected`);
    assert.equal(findOne.mock.callCount(), 0, `body ${JSON.stringify(body)} must never reach User.findOne`);
  }
});

test('login still works normally with real string credentials', async (t) => {
  const LoginEvent = require('../models/LoginEvent');
  t.mock.method(LoginEvent, 'create', async () => ({ _id: 'evt1', createdAt: new Date() }));
  const user = {
    _id: 'u1', name: 'Admin Adaeze', role: 'admin', facility: HOSPITAL, hasPassword: true,
    approvalStatus: 'approved',
    matchPassword: async (entered) => entered === 'correct-password',
  };
  const { res } = await callLogin(t, { email: ' admin@example.org ', password: 'correct-password' }, { findUser: user });
  assert.equal(res.statusCode, 200);
  assert.ok(res.body.token);
  assert.equal(res.body.user.role, 'admin');

  const wrongPassword = await callLogin(t, { email: 'admin@example.org', password: 'nope' }, { findUser: user });
  assert.equal(wrongPassword.res.statusCode, 401);
});
