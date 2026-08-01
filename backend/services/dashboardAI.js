// Natural-language Q&A over the Staff dashboard's own data. Deliberately NOT
// "ask the LLM to write a Mongo query" or "hand it the raw collections and
// let it count" - small local models are unreliable at arithmetic/counting,
// so every number here (status counts, trimester counts, county counts,
// due-this-month) is computed deterministically in JS first, the same way
// DashboardOverview.js computes them client-side. The model's only job is to
// read that already-correct snapshot and phrase an answer in plain English -
// a much easier task for a 3B model than "get the count right yourself".
const Mother = require('../models/Mother');
const CommunityHealthWorker = require('../models/CommunityHealthWorker');
const HealthReading = require('../models/HealthReading');
const MissedVisitAlert = require('../models/MissedVisitAlert');
const { generate } = require('./ollama');

// Mirrors frontend/src/data/monitoringStatus.js - keep both in step.
const STALE_AFTER_MS = 30 * 60 * 1000;
const MAX_MOTHER_ROWS = 200;

function getTrimester(week) {
  const w = Number(week);
  if (!Number.isFinite(w)) return 'Unknown';
  if (w <= 12) return '1st';
  if (w <= 27) return '2nd';
  return '3rd';
}

function getStatus(reading, nowMs) {
  if (!reading) return 'unmonitored';
  const ts = reading.createdAt || reading.timestamp;
  const age = ts ? nowMs - new Date(ts).getTime() : null;
  if (age != null && age > STALE_AFTER_MS) return 'stale';
  if (reading.alerts?.some((a) => a.severity === 'high')) return 'urgent';
  if (reading.alerts?.length) return 'monitor';
  if (reading.heartRate > 100 || reading.bloodOxygen < 95 || reading.bodyTemperature >= 38 || reading.stressLevel >= 65) return 'urgent';
  return 'stable';
}

function isDueThisMonth(dueDate, now) {
  if (!dueDate) return false;
  const d = new Date(dueDate);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

async function buildSnapshot() {
  const [mothers, chwCount, missedAlerts] = await Promise.all([
    Mother.find({ isActive: { $ne: false } })
      .select('name county subCounty weekOfPregnancy dueDate assignedCHW assignedClinician')
      .lean(),
    CommunityHealthWorker.countDocuments(),
    MissedVisitAlert.find({ resolvedAt: null, acknowledged: false }).populate('mother', 'name county subCounty').lean(),
  ]);

  const motherIds = mothers.map((m) => m._id);
  const readingRows = motherIds.length
    ? await HealthReading.aggregate([
        { $match: { motherId: { $in: motherIds } } },
        { $sort: { motherId: 1, timestamp: -1 } },
        { $group: { _id: '$motherId', reading: { $first: '$$ROOT' } } },
      ])
    : [];
  const readingsById = {};
  readingRows.forEach((r) => { readingsById[r._id.toString()] = r.reading; });

  const now = new Date();
  const nowMs = now.getTime();
  const statusCounts = { stable: 0, monitor: 0, urgent: 0, stale: 0, unmonitored: 0 };
  const trimesterCounts = { '1st': 0, '2nd': 0, '3rd': 0, Unknown: 0 };
  const countyCounts = {};
  let dueThisMonth = 0;

  const rows = mothers.map((m) => {
    const reading = readingsById[m._id.toString()];
    const status = getStatus(reading, nowMs);
    statusCounts[status] = (statusCounts[status] || 0) + 1;
    const trimester = getTrimester(m.weekOfPregnancy);
    trimesterCounts[trimester] = (trimesterCounts[trimester] || 0) + 1;
    const county = m.county || 'Unknown';
    countyCounts[county] = (countyCounts[county] || 0) + 1;
    if (isDueThisMonth(m.dueDate, now)) dueThisMonth += 1;

    return {
      name: m.name,
      county: m.county || '-',
      subCounty: m.subCounty || '-',
      trimester,
      week: m.weekOfPregnancy ?? '-',
      dueDate: m.dueDate ? new Date(m.dueDate).toISOString().slice(0, 10) : '-',
      status,
      chw: m.assignedCHW?.name || '-',
      doctor: m.assignedClinician?.name || '-',
    };
  });

  return {
    generatedAt: now.toISOString(),
    totals: {
      activeMothers: mothers.length,
      chwsRegistered: chwCount,
      missedVisitAlertsOpen: missedAlerts.length,
      dueThisMonth,
    },
    statusCounts,
    trimesterCounts,
    countyCounts,
    missedVisitMothers: missedAlerts.slice(0, 50).map((a) => ({
      name: a.mother?.name || 'Unknown',
      county: a.mother?.county || '-',
      subCounty: a.mother?.subCounty || '-',
      daysOverdue: a.daysOverdue ?? null,
    })),
    mothers: rows.slice(0, MAX_MOTHER_ROWS),
    truncated: rows.length > MAX_MOTHER_ROWS,
  };
}

function formatCounts(obj) {
  return Object.entries(obj).map(([k, v]) => `${k}=${v}`).join(', ');
}

function formatSnapshotForPrompt(snapshot) {
  const lines = [];
  lines.push(`Snapshot generated: ${snapshot.generatedAt}`);
  lines.push(
    `Totals: ${snapshot.totals.activeMothers} active mothers, ${snapshot.totals.chwsRegistered} CHWs registered, ` +
    `${snapshot.totals.missedVisitAlertsOpen} open missed-visit alerts, ${snapshot.totals.dueThisMonth} due this month.`
  );
  lines.push(`Status breakdown: ${formatCounts(snapshot.statusCounts)}`);
  lines.push(`Trimester breakdown: ${formatCounts(snapshot.trimesterCounts)}`);
  lines.push(`By county: ${formatCounts(snapshot.countyCounts)}`);
  if (snapshot.missedVisitMothers.length) {
    lines.push(
      'Mothers overdue for an antenatal visit (this is the complete, authoritative list - do not look elsewhere for who is overdue or by how much):'
    );
    snapshot.missedVisitMothers.forEach((m) => {
      lines.push(`- ${m.name}, ${m.subCounty !== '-' ? m.subCounty : m.county} - ${m.daysOverdue ?? 'an unknown number of'} days overdue for her next antenatal visit`);
    });
  } else {
    lines.push('No mothers are currently overdue for a visit.');
  }
  lines.push('');
  lines.push(
    'Per-mother table below. IMPORTANT: "PregWeek" is how many weeks pregnant she is (unrelated to visit scheduling) and "EDD" is her ' +
    'estimated delivery date (also unrelated to visit overdue-ness) - never use either of these to answer a question about missed/overdue ' +
    'visits, that is only in the list above.'
  );
  lines.push('Name | County | SubCounty | Trimester | PregWeek | EDD | Status | CHW | Doctor');
  snapshot.mothers.forEach((m) => {
    lines.push(`${m.name} | ${m.county} | ${m.subCounty} | ${m.trimester} | ${m.week} | ${m.dueDate} | ${m.status} | ${m.chw} | ${m.doctor}`);
  });
  if (snapshot.truncated) {
    lines.push(`(table truncated to the first ${MAX_MOTHER_ROWS} mothers - the Totals/breakdowns above still cover everyone)`);
  }
  return lines.join('\n');
}

const SYSTEM_PROMPT = `You are a data assistant for a maternal health facility dashboard in Kenya. Answer the staff member's question using ONLY the data snapshot given to you - never invent a mother, a number, or a fact that isn't in it. Prefer the pre-computed Totals/breakdown lines over counting the table yourself. A count of zero is still a real, known answer - state it directly (e.g. "No mothers are currently urgent.") rather than saying the information is missing. Only say the answer can't be determined if the data snapshot truly has nothing relevant. Lead with the direct answer in your first sentence; only add another sentence if it adds genuinely relevant detail the staff member asked for - do not volunteer unrelated figures. Reply in plain text, 1-3 sentences, no markdown and no JSON.`;

async function answerDashboardQuery(question) {
  const snapshot = await buildSnapshot();
  const context = formatSnapshotForPrompt(snapshot);
  const prompt = `DATA SNAPSHOT:\n${context}\n\nQUESTION: ${question}\n\nANSWER:`;
  const answer = await generate({ system: SYSTEM_PROMPT, prompt, json: false, temperature: 0.1, numCtx: 8192 });
  return { answer: answer.trim(), snapshotTotals: snapshot.totals, generatedAt: snapshot.generatedAt };
}

module.exports = { answerDashboardQuery };
