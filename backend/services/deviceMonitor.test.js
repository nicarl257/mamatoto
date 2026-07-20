const test = require('node:test');
const assert = require('node:assert/strict');
const {
  evaluateDevice,
  shouldSendOfflineSMS,
  DEVICE_OFFLINE_AFTER_MS,
  DEVICE_DORMANT_AFTER_MS,
  DEVICE_OFFLINE_SMS_AFTER_MS,
} = require('./deviceMonitor');

const NOW = new Date('2026-07-19T12:00:00Z').getTime();
const minutesAgo = (m) => new Date(NOW - m * 60 * 1000);
const hoursAgo = (h) => new Date(NOW - h * 60 * 60 * 1000);

test('thresholds are the agreed 30 minutes and 24 hours', () => {
  assert.equal(DEVICE_OFFLINE_AFTER_MS, 30 * 60 * 1000);
  assert.equal(DEVICE_DORMANT_AFTER_MS, 24 * 60 * 60 * 1000);
});

test('a reporting device raises nothing', () => {
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(0), hasOpenAlert: false, now: NOW }), 'none');
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(5), hasOpenAlert: false, now: NOW }), 'none');
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(29), hasOpenAlert: false, now: NOW }), 'none');
});

test('a device quiet for over 30 minutes raises an alert', () => {
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(31), hasOpenAlert: false, now: NOW }), 'raise');
  assert.equal(evaluateDevice({ lastReadingAt: hoursAgo(3), hasOpenAlert: false, now: NOW }), 'raise');
});

test('exactly 30 minutes is not yet offline; just past it is', () => {
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(30), hasOpenAlert: false, now: NOW }), 'none');
  const justPast = new Date(NOW - DEVICE_OFFLINE_AFTER_MS - 1);
  assert.equal(evaluateDevice({ lastReadingAt: justPast, hasOpenAlert: false, now: NOW }), 'raise');
});

test('one alert per episode - a sweep does not re-raise while one is open', () => {
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(45), hasOpenAlert: true, now: NOW }), 'none');
  assert.equal(evaluateDevice({ lastReadingAt: hoursAgo(6), hasOpenAlert: true, now: NOW }), 'none');
});

test('a device that comes back resolves its open alert', () => {
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(2), hasOpenAlert: true, now: NOW }), 'resolve');
  // ...and only when one was actually open.
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(2), hasOpenAlert: false, now: NOW }), 'none');
});

test('a mother who never produced a reading is not alerted on', () => {
  // She is "unmonitored", not a device that stopped - nothing was lost.
  assert.equal(evaluateDevice({ lastReadingAt: null, hasOpenAlert: false, now: NOW }), 'none');
  assert.equal(evaluateDevice({ lastReadingAt: undefined, hasOpenAlert: false, now: NOW }), 'none');
});

test('long-dormant devices are left alone, so the first sweep cannot storm', () => {
  // The case that matters: deploying this while a cohort has been off for
  // weeks must not raise an alert per mother.
  assert.equal(evaluateDevice({ lastReadingAt: hoursAgo(25), hasOpenAlert: false, now: NOW }), 'none');
  assert.equal(evaluateDevice({ lastReadingAt: hoursAgo(24 * 30), hasOpenAlert: false, now: NOW }), 'none');
});

test('the dormant boundary raises just inside and stays silent just outside', () => {
  const justInside = new Date(NOW - DEVICE_DORMANT_AFTER_MS + 1000);
  const justOutside = new Date(NOW - DEVICE_DORMANT_AFTER_MS - 1000);
  assert.equal(evaluateDevice({ lastReadingAt: justInside, hasOpenAlert: false, now: NOW }), 'raise');
  assert.equal(evaluateDevice({ lastReadingAt: justOutside, hasOpenAlert: false, now: NOW }), 'none');
});

test('a dormant device that comes back still resolves its old alert', () => {
  // Raised at 40 min, mother wore it again days later - the stale open alert
  // must close rather than linger forever.
  assert.equal(evaluateDevice({ lastReadingAt: minutesAgo(1), hasOpenAlert: true, now: NOW }), 'resolve');
});

test('an unparseable timestamp is ignored rather than raising a bogus alert', () => {
  assert.equal(evaluateDevice({ lastReadingAt: 'not-a-date', hasOpenAlert: false, now: NOW }), 'none');
});

test('the offline-SMS threshold is the agreed 12 hours', () => {
  assert.equal(DEVICE_OFFLINE_SMS_AFTER_MS, 12 * 60 * 60 * 1000);
});

test('an episode under 12 hours does not text anyone yet', () => {
  assert.equal(shouldSendOfflineSMS({ lastReadingAt: hoursAgo(1), smsSentAt: null, now: NOW }), false);
  assert.equal(shouldSendOfflineSMS({ lastReadingAt: hoursAgo(11.9), smsSentAt: null, now: NOW }), false);
});

test('crossing 12 hours triggers the SMS exactly once', () => {
  assert.equal(shouldSendOfflineSMS({ lastReadingAt: hoursAgo(12), smsSentAt: null, now: NOW }), true);
  assert.equal(shouldSendOfflineSMS({ lastReadingAt: hoursAgo(18), smsSentAt: null, now: NOW }), true);
  // Already sent this episode - later sweeps must not re-send even though
  // the mother is still silent.
  assert.equal(shouldSendOfflineSMS({ lastReadingAt: hoursAgo(13), smsSentAt: hoursAgo(1), now: NOW }), false);
});

test('a mother who never produced a reading is never texted about it', () => {
  assert.equal(shouldSendOfflineSMS({ lastReadingAt: null, smsSentAt: null, now: NOW }), false);
});
