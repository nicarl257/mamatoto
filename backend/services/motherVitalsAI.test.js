const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeReadings, historicalNotice, formatVitalsFacts, appendNonNumericCommentary } = require('./motherVitalsAI');

test('summarizes available measurements chronologically and counts recorded flags', () => {
  const summary = summarizeReadings([
    {
      timestamp: '2026-09-26T10:02:00.000Z',
      heartRate: 92,
      bloodOxygen: 96,
      alerts: [{ type: 'HIGH_HEART_RATE' }],
    },
    {
      timestamp: '2026-09-26T10:00:00.000Z',
      heartRate: 80,
      bloodOxygen: 98,
      alerts: [],
    },
    {
      timestamp: '2026-09-26T10:01:00.000Z',
      heartRate: 84,
      bloodOxygen: null,
      alerts: [{ type: 'HIGH_HEART_RATE' }],
    },
  ]);

  assert.equal(summary.readingCount, 3);
  assert.equal(summary.from, '2026-09-26T10:00:00.000Z');
  assert.equal(summary.to, '2026-09-26T10:02:00.000Z');
  assert.deepEqual(summary.metrics.heartRate, {
    label: 'Heart rate',
    unit: 'bpm',
    count: 3,
    min: 80,
    max: 92,
    average: 85.3,
    earlierAverage: 82,
    recentAverage: 92,
  });
  assert.equal(summary.metrics.bloodOxygen.count, 2);
  assert.equal(summary.metrics.bloodOxygen.average, 97);
  assert.deepEqual(summary.alertCounts, { HIGH_HEART_RATE: 2 });
});

test('returns an empty summary for mothers without readings', () => {
  const summary = summarizeReadings([]);

  assert.equal(summary.readingCount, 0);
  assert.equal(summary.from, null);
  assert.equal(summary.to, null);
  assert.equal(summary.metrics.heartRate.count, 0);
  assert.equal(summary.metrics.heartRate.average, null);
  assert.deepEqual(summary.alertCounts, {});
});

test('marks old readings as historical and warns they do not show current condition', () => {
  const now = new Date('2026-09-26T12:00:00.000Z');
  const summary = summarizeReadings([
    { timestamp: '2026-07-30T12:00:00.000Z', heartRate: 75 },
  ], now);

  assert.equal(summary.latestReadingAge.ageDays, 58);
  assert.equal(summary.latestReadingAge.label, '58 days');
  assert.equal(summary.latestReadingAge.isStale, true);
  assert.match(historicalNotice(summary), /recorded 58 days ago/);
  assert.match(historicalNotice(summary), /historical readings only/);
  assert.match(historicalNotice(summary), /cannot show the mother's current condition/);
});

test('does not mark a recent reading as historical', () => {
  const now = new Date('2026-09-26T12:30:00.000Z');
  const summary = summarizeReadings([
    { timestamp: '2026-09-26T12:00:00.000Z', heartRate: 75 },
  ], now);

  assert.equal(summary.latestReadingAge.isStale, false);
  assert.equal(historicalNotice(summary), '');
});

test('formats exact measurements from computed data and discards numeric AI claims', () => {
  const data = summarizeReadings([
    { timestamp: '2026-09-26T10:00:00.000Z', heartRate: 70, bloodOxygen: 97 },
    { timestamp: '2026-09-26T10:01:00.000Z', heartRate: 74, bloodOxygen: 98 },
    { timestamp: '2026-09-26T10:02:00.000Z', heartRate: 78, bloodOxygen: 99 },
  ]);
  const facts = formatVitalsFacts(data);

  assert.match(facts, /Heart rate: average 74 bpm/);
  assert.match(facts, /Blood oxygen: average 98 %/);
  assert.match(appendNonNumericCommentary(facts, 'Heart rate was 24 bpm.'), /average 74 bpm/);
  assert.doesNotMatch(appendNonNumericCommentary(facts, 'Heart rate was 24 bpm.'), /24 bpm/);
  assert.match(appendNonNumericCommentary(facts, 'The later readings showed a gradual increase.'), /gradual increase/);
});


