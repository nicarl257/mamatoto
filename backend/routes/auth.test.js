// Router-level check that PUT /api/auth/password is actually behind protect()
// - authController.test.js exercises the handler directly, which proves
// nothing about whether the route wires the middleware in. Same idea for the
// login/register rate limiters further down: authController.test.js and
// rateLimit.test.js each prove their own half in isolation, neither proves
// this file actually wires the limiter onto the route.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const CommunityHealthWorker = require('../models/CommunityHealthWorker');
const { _resetAll } = require('../middleware/rateLimit');
const authRoutes = require('./auth');

async function putPassword(t, { token, password = 'a-real-password' } = {}) {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  // protect() does `await User.findById(id).select('-password')`; setPassword
  // does `await User.findById(id)` with no .select() at all. findById has to
  // satisfy both call shapes with the same mock: return `doc` synchronously
  // (so a plain `await` on it - no .select() - just resolves to itself,
  // since it isn't thenable), with a .select() that resolves to that same
  // `doc` for protect()'s chained call.
  const doc = { password: 'placeholder', hasPassword: false };
  doc.save = async () => {};
  doc.select = () => Promise.resolve(doc);
  t.mock.method(User, 'findById', () => doc);

  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/password`, {
    method: 'PUT', headers, body: JSON.stringify({ password }),
  });
  return { status: res.status, doc };
}

test('PUT /api/auth/password is refused with no token', async (t) => {
  const { status } = await putPassword(t, { token: undefined });
  assert.equal(status, 401);
});

test('PUT /api/auth/password works for a valid token, of any role', async (t) => {
  const token = jwt.sign({ id: 'nurse-id' }, process.env.JWT_SECRET);
  const { status, doc } = await putPassword(t, { token });
  assert.equal(status, 200);
  assert.equal(doc.hasPassword, true);
});

test('POST /api/auth/login is rate-limited - brute-forcing a password is capped, not just slow', async (t) => {
  _resetAll();
  t.mock.method(User, 'findOne', async () => null); // every attempt is "Invalid credentials"

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/auth/login`;
  const attempt = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@example.org', password: 'guess' }) });

  // routes/auth.js sets max: 10 per 15 minutes.
  let last;
  for (let i = 0; i < 10; i += 1) last = await attempt();
  assert.equal(last.status, 401, 'the 10th guess still just fails normally');
  const eleventh = await attempt();
  assert.equal(eleventh.status, 429, 'the 11th is rate-limited, regardless of whether the credentials would have been right');
});

test('POST /api/auth/register is rate-limited too', async (t) => {
  _resetAll();
  for (const Model of [Clinician, LabScientist, Radiologist, CommunityHealthWorker, User, StaffRequest]) {
    t.mock.method(Model, 'exists', async () => null);
  }
  t.mock.method(User, 'findOne', async () => null);
  t.mock.method(User, 'create', async (doc) => doc);

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/auth/register`;
  const body = JSON.stringify({ role: 'nurse', name: 'X', email: 'x@example.org', nationalId: '1', phoneNumber: '+254712345678', facility: { name: 'Kapsabet Referral Hospital', county: 'Nandi', level: 5 } });
  const attempt = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });

  // routes/auth.js sets max: 20 per hour.
  let last;
  for (let i = 0; i < 20; i += 1) last = await attempt();
  assert.equal(last.status, 201);
  const twentyFirst = await attempt();
  assert.equal(twentyFirst.status, 429);
});
