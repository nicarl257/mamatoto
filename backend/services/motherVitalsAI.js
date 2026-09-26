const HealthReading = require('../models/HealthReading');
const { generate } = require('./ollama');

const READING_LIMIT = 24;
const STALE_AFTER_MS = 30 * 60 * 1000;
const METRICS = [
  ['heartRate', 'Heart rate', 'bpm'],
  ['bloodOxygen', 'Blood oxygen', '%'],
  ['bloodPressureSystolic', 'Systolic blood pressure', 'mmHg'],
  ['bloodPressureDiastolic', 'Diastolic blood pressure', 'mmHg'],
];

function average(values) {
  if (!values.length) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function describeReadingAge(timestamp, now) {
  if (!timestamp) return null;
  const ageMs = Math.max(0, now.getTime() - new Date(timestamp).getTime());
  const ageMinutes = Math.floor(ageMs / 60000);
  const ageHours = Math.floor(ageMs / 3600000);
  const ageDays = Math.floor(ageMs / 86400000);
  const label = ageDays >= 1
    ? `${ageDays} day${ageDays === 1 ? '' : 's'}`
    : ageHours >= 1
      ? `${ageHours} hour${ageHours === 1 ? '' : 's'}`
      : `${ageMinutes} minute${ageMinutes === 1 ? '' : 's'}`;

  return { ageMinutes, ageHours, ageDays, label, isStale: ageMs > STALE_AFTER_MS };
}

function summarizeReadings(readings, now = new Date()) {
  const chronological = [...readings].sort(
    (left, right) => new Date(left.timestamp || left.createdAt) - new Date(right.timestamp || right.createdAt)
  );
  const metrics = {};

  for (const [key, label, unit] of METRICS) {
    const values = chronological.flatMap((reading) => {
      const value = reading[key];
      if (value == null || value === '') return [];
      const numericValue = Number(value);
      return Number.isFinite(numericValue) ? [numericValue] : [];
    });
    const midpoint = Math.ceil(values.length / 2);
    metrics[key] = {
      label,
      unit,
      count: values.length,
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
      average: average(values),
      earlierAverage: average(values.slice(0, midpoint)),
      recentAverage: average(values.slice(midpoint)),
    };
  }

  const alertCounts = {};
  chronological.forEach((reading) => {
    (reading.alerts || []).forEach((alert) => {
      if (alert.type) alertCounts[alert.type] = (alertCounts[alert.type] || 0) + 1;
    });
  });

  const timestamps = chronological
    .map((reading) => new Date(reading.timestamp || reading.createdAt))
    .filter((date) => Number.isFinite(date.getTime()));
  const latestTimestamp = timestamps[timestamps.length - 1];

  return {
    readingCount: chronological.length,
    from: timestamps[0]?.toISOString() || null,
    to: latestTimestamp?.toISOString() || null,
    latestReadingAge: describeReadingAge(latestTimestamp, now),
    metrics,
    alertCounts,
  };
}

function historicalNotice(data) {
  if (!data.latestReadingAge?.isStale) return '';
  return `The newest reading was recorded ${data.latestReadingAge.label} ago (${data.to}). These are historical readings only and cannot show the mother's current condition. `;
}

function formatVitalsFacts(data) {
  const window = data.from && data.to
    ? ` from ${data.from.slice(0, 10)} to ${data.to.slice(0, 10)}`
    : '';
  const metrics = Object.values(data.metrics)
    .filter((metric) => metric.count)
    .map((metric) => {
      const range = metric.min != null && metric.max != null
        ? `, range ${metric.min}-${metric.max} ${metric.unit}`
        : '';
      const trend = metric.earlierAverage != null && metric.recentAverage != null
        ? `, earlier average ${metric.earlierAverage}, later average ${metric.recentAverage} ${metric.unit}`
        : '';
      return `${metric.label}: average ${metric.average} ${metric.unit}${range}${trend}`;
    });

  return `Computed from ${data.readingCount} bracelet readings${window}. ${metrics.join('; ')}.`;
}

function appendNonNumericCommentary(facts, commentary) {
  const text = typeof commentary === 'string' ? commentary.trim() : '';
  if (!text || /\d|\b(?:bpm|mmhg|percent)\b|%/i.test(text)) return facts;
  return `${facts} ${text}`;
}

async function summarizeMotherVitals(motherId) {
  const readings = await HealthReading.find({ motherId })
    .sort({ timestamp: -1 })
    .limit(READING_LIMIT)
    .select('timestamp createdAt heartRate bloodOxygen bloodPressureSystolic bloodPressureDiastolic alerts')
    .lean();
  const data = summarizeReadings(readings);
  const metricCount = Object.values(data.metrics).reduce((sum, metric) => sum + metric.count, 0);
  const staleNotice = historicalNotice(data);

  if (!data.readingCount || !metricCount) {
    return {
      summary: `${staleNotice}No measurable bracelet vital readings are available to summarize.`,
      data,
    };
  }

  if (data.readingCount < 3) {
    return {
      summary: `${staleNotice}Only ${data.readingCount} bracelet reading${data.readingCount === 1 ? ' is' : 's are'} available, so a pattern cannot be established.`,
      data,
    };
  }

  const temporalInstruction = data.latestReadingAge?.isStale
    ? 'The newest reading is stale. Describe all measurements strictly in the past tense. Explicitly state that the readings are historical and do not describe the mother\'s present condition. Do not say she is currently stable, currently normal, or that current vital signs are normal.'
    : 'Describe the readings as the latest available measurements, not as a diagnosis or guarantee of current health.';
  const system = `Write one brief qualitative observation about trends in bracelet vital readings. This is not a diagnosis or health assessment. Do not state or repeat any numbers, counts, measurement values, units, or percentages; exact numeric facts are formatted separately by the application. Do not say the mother is safe, normal, or currently stable. ${temporalInstruction} Mention only a directional bracelet trend supported by supplied earlier and later averages; if no clear change is supported, say so.`;
  const prompt = `Computed statistics from the latest ${READING_LIMIT} bracelet readings:\n${JSON.stringify(data)}\n\nQualitative observation only, with no numbers or measurement units:`;
  const commentary = await generate({ system, prompt, json: false, temperature: 0.1, numCtx: 1024, numPredict: 60 });
  return { summary: `${staleNotice}${appendNonNumericCommentary(formatVitalsFacts(data), commentary)}`, data };
}

module.exports = { summarizeReadings, historicalNotice, formatVitalsFacts, appendNonNumericCommentary, summarizeMotherVitals };