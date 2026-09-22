// Router-level check that POST /api/health-worker-auth/login is rate-limited
// - the credential this endpoint checks (National ID + phone) is another way
// into every portal this app has, so it gets the same brute-force cap as
// /api/auth/login.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const express = require('express');
const Clinician = require('../models/Clinician');
const LabScientist = require('../models/LabScientist');
const Radiologist = require('../models/Radiologist');
const User = require('../models/User');
const StaffRequest = require('../models/StaffRequest');
const { _resetAll } = require('../middleware/rateLimit');
const healthWorkerAuthRoutes = require('./healthWorkerAuth');

test('POST /api/health-worker-auth/login is rate-limited', async (t) => {
  _resetAll();
  // healthWorkerAuthController tries each roster in turn, then StaffRequest -
  // every one has to resolve to "not found" for a guess to reach the final
  // 401 quickly.
  for (const Model of [Clinician, LabScientist, Radiologist]) {
    t.mock.method(Model, 'findOne', async () => null);
  }
  t.mock.method(User, 'findOne', async () => null);
  t.mock.method(StaffRequest, 'findOne', () => ({ sort: () => Promise.resolve(null) }));

  const app = express();
  app.use(express.json());
  app.use('/api/health-worker-auth', healthWorkerAuthRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/api/health-worker-auth/login`;
  const attempt = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nationalId: '30000001', phone: '+254712345678' }) });

  // routes/healthWorkerAuth.js sets max: 10 per 15 minutes.
  let last;
  for (let i = 0; i < 10; i += 1) last = await attempt();
  assert.equal(last.status, 401, 'the 10th guess still just fails normally');
  const eleventh = await attempt();
  assert.equal(eleventh.status, 429);
});
