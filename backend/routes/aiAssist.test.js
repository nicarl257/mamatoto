const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const User = require('../models/User');
const Clinician = require('../models/Clinician');
const Mother = require('../models/Mother');
const HealthReading = require('../models/HealthReading');
const motherVitalsAI = require('../services/motherVitalsAI');

async function callSummaryRoute(t, { token, userDoc, clinicianDoc, readings = [] } = {}) {
  const originalSummarize = motherVitalsAI.summarizeMotherVitals;
  motherVitalsAI.summarizeMotherVitals = async () => ({ summary: 'This is a test summary.', data: {} });
  delete require.cache[require.resolve('./aiAssist')];
  const aiRoutes = require('./aiAssist');

  const app = express();
  app.use(express.json());
  app.use('/api/ai', aiRoutes);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => server.close());

  if (userDoc) {
    t.mock.method(User, 'findById', () => ({ select: async () => userDoc }));
  }
  if (clinicianDoc) {
    t.mock.method(Clinician, 'findById', async () => clinicianDoc);
  }

  t.mock.method(Mother, 'exists', async () => true);
  t.mock.method(HealthReading, 'find', () => ({
    sort: () => ({
      limit: () => ({
        select: () => ({ lean: async () => readings }),
      }),
    }),
  }));
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/ai/mother-vitals-summary`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ motherId: '507f1f77bcf86cd799439011' }),
  });

  const text = await res.text();
  motherVitalsAI.summarizeMotherVitals = originalSummarize;
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

test('POST /api/ai/mother-vitals-summary accepts a valid staff token', async (t) => {
  const token = jwt.sign({ id: 'staff-user-id' }, process.env.JWT_SECRET);
  const result = await callSummaryRoute(t, {
    token,
    userDoc: { _id: 'staff-user-id', name: 'Staff User', role: 'admin' },
    readings: [
      { timestamp: '2026-01-01T08:00:00.000Z', heartRate: 80, bloodOxygen: 98, bloodPressureSystolic: 118, bloodPressureDiastolic: 78, alerts: [] },
      { timestamp: '2026-01-02T08:00:00.000Z', heartRate: 82, bloodOxygen: 97, bloodPressureSystolic: 120, bloodPressureDiastolic: 80, alerts: [] },
      { timestamp: '2026-01-03T08:00:00.000Z', heartRate: 84, bloodOxygen: 99, bloodPressureSystolic: 122, bloodPressureDiastolic: 79, alerts: [] },
    ],
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.summary.includes('This is a test summary'), true);
});

test('POST /api/ai/mother-vitals-summary accepts a valid clinician token', async (t) => {
  const token = jwt.sign({ id: 'clinician-id', type: 'clinician' }, process.env.JWT_SECRET);
  const result = await callSummaryRoute(t, {
    token,
    clinicianDoc: { _id: 'clinician-id', name: 'Dr Jane', status: 'Active' },
    readings: [
      { timestamp: '2026-01-01T08:00:00.000Z', heartRate: 78, bloodOxygen: 97, bloodPressureSystolic: 110, bloodPressureDiastolic: 72, alerts: [] },
      { timestamp: '2026-01-02T08:00:00.000Z', heartRate: 80, bloodOxygen: 98, bloodPressureSystolic: 112, bloodPressureDiastolic: 75, alerts: [] },
      { timestamp: '2026-01-03T08:00:00.000Z', heartRate: 82, bloodOxygen: 99, bloodPressureSystolic: 114, bloodPressureDiastolic: 74, alerts: [] },
    ],
  });

  assert.equal(result.status, 200);
  assert.equal(result.body.summary.includes('This is a test summary'), true);
});
