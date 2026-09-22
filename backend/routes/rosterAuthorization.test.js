// POST /api/clinicians, /api/lab-scientists, /api/radiologists and /api/chw
// let an admin add someone straight to a roster, bypassing the Approve Staff
// queue entirely. Before this fix they were `protect`-only, so any signed-in
// account - an approved nurse included - could do the same. This test drives
// the real routers (not the controllers directly) so the authorize() gate is
// actually exercised, the way staffApprovalController.test.js checks
// /api/staff-approvals.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const CommunityHealthWorker = require('../models/CommunityHealthWorker');

const q = (value) => {
  const query = { select: () => query, lean: () => query, then: (ok, fail) => Promise.resolve(value).then(ok, fail) };
  return query;
};

const ROUTES = [
  { path: '/api/clinicians',     router: '../routes/clinicians',     Model: Clinician },
  { path: '/api/lab-scientists', router: '../routes/labScientists',  Model: LabScientist },
  { path: '/api/radiologists',   router: '../routes/radiologists',   Model: Radiologist },
  { path: '/api/chw',            router: '../routes/chw',            Model: CommunityHealthWorker },
];

async function postAs(t, { path, router, Model }, user) {
  const app = express();
  app.use(express.json());
  app.use(path, require(router));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  t.mock.method(User, 'findById', () => q(user));
  const create = t.mock.method(Model, 'create', async (doc) => doc);

  const headers = { 'Content-Type': 'application/json' };
  if (user) headers.Authorization = `Bearer ${jwt.sign({ id: 'abc' }, process.env.JWT_SECRET)}`;
  const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: 'POST', headers, body: JSON.stringify({ name: 'X' }),
  });
  return { status: res.status, created: create.mock.callCount() > 0 };
}

for (const route of ROUTES) {
  test(`POST ${route.path} requires admin or super_admin - a plain signed-in user cannot skip Approve Staff`, async (t) => {
    const admin = { _id: new mongoose.Types.ObjectId(), role: 'admin' };
    const superAdmin = { _id: new mongoose.Types.ObjectId(), role: 'super_admin' };
    const nurse = { _id: new mongoose.Types.ObjectId(), role: 'nurse' };
    const doctor = { _id: new mongoose.Types.ObjectId(), role: 'doctor' };

    const asAdmin = await postAs(t, route, admin);
    assert.equal(asAdmin.status, 201, 'admin can register directly');
    assert.equal(asAdmin.created, true);

    const asSuperAdmin = await postAs(t, route, superAdmin);
    assert.equal(asSuperAdmin.status, 201, 'super_admin can register directly');

    const asNurse = await postAs(t, route, nurse);
    assert.equal(asNurse.status, 403, 'an approved nurse cannot');
    assert.equal(asNurse.created, false);

    const asDoctor = await postAs(t, route, doctor);
    assert.equal(asDoctor.status, 403, 'a doctor cannot either');

    const anonymous = await postAs(t, route, null);
    assert.equal(anonymous.status, 401, 'and no token at all is refused before authorize() even runs');
  });
}
