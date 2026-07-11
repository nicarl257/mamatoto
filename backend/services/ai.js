const { GoogleGenAI } = require('@google/genai');

const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_PROMPT =
  'You are a clinical decision-support assistant for community health workers ' +
  'monitoring pregnant mothers at risk of preeclampsia in Kenya. Write a concise ' +
  '(3-5 sentence) clinical summary grounded strictly in the data provided — never ' +
  'invent vitals, lab results, or history that isn\'t given. Note any concerning ' +
  'findings plainly and end with one clear recommended next action. Write in plain ' +
  'prose for a clinician skimming a dashboard, not a formatted report.';

function formatReading(reading) {
  if (!reading) return 'No wearable device readings recorded yet.';
  const parts = [
    reading.heartRate != null && `Heart rate ${reading.heartRate} bpm`,
    reading.bloodOxygen != null && `SpO2 ${reading.bloodOxygen}%`,
    reading.bloodPressure && `Blood pressure ${reading.bloodPressure}`,
    reading.bodyTemperature != null && `Temperature ${reading.bodyTemperature}°C`,
    reading.stressLevel != null && `Stress index ${reading.stressLevel}/100`,
  ].filter(Boolean);
  const alerts = (reading.alerts || []).map((a) => `${a.type}: ${a.message}`).join('; ');
  const ts = reading.createdAt || reading.timestamp;
  return (
    parts.join(', ') +
    (ts ? `. Recorded ${new Date(ts).toISOString()}` : '') +
    (alerts ? `. Device alerts: ${alerts}` : '. No device alerts.')
  );
}

function formatLabVisits(labVisits) {
  if (!labVisits || !labVisits.length) return 'No laboratory visits recorded yet.';
  return labVisits
    .map((v) => {
      const date = new Date(v.visitDate).toISOString().slice(0, 10);
      const tests = v.tests
        .map((t) => `${t.name}: ${t.result}${t.normalRange ? ` (ref ${t.normalRange})` : ''} [${t.status}]`)
        .join('; ');
      return `Visit ${date} — ${tests}${v.notes ? `. Notes: ${v.notes}` : ''}`;
    })
    .join('\n');
}

async function generateClinicalSummary({ mother, reading, labVisits, status }) {
  const daysUntilDue = mother.dueDate
    ? Math.ceil((new Date(mother.dueDate) - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  const prompt = [
    `Patient: ${mother.name}, age ${mother.age || 'unknown'}.`,
    `Gestational week: ${mother.weekOfPregnancy || 'unknown'}.`,
    daysUntilDue != null ? `Days until due date: ${daysUntilDue}.` : null,
    `Current monitoring status (system-computed): ${status || 'unknown'}.`,
    `Latest vitals: ${formatReading(reading)}`,
    `Laboratory history:\n${formatLabVisits(labVisits)}`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await client.models.generateContent({
    model: 'gemini-flash-latest',
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      maxOutputTokens: 400,
      // This is plain summarization over structured data, not multi-step
      // reasoning — thinking tokens were eating the entire output budget
      // (384/400) and truncating the summary before any visible text.
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  return response.text || '';
}

module.exports = { generateClinicalSummary };
