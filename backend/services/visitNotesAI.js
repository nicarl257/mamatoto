// Turns a clinician's free-text visit note into the structured fields
// VisitVitalsForm.js collects (vitals/symptoms/preventiveCare/notes), so a
// doctor or nurse can type or dictate naturally instead of filling eight
// number inputs and five checkboxes by hand.
//
// A 3B local model is fast and private but not reliable enough to trust
// blindly, so every field it returns is re-validated here against the same
// enums/ranges the form itself allows before it ever reaches the UI - if the
// model hallucinates a value, it gets dropped to null/false rather than
// silently pre-filling something wrong. The clinician still reviews and
// saves through the normal form; nothing from this endpoint is persisted
// directly.
const { generate } = require('./ollama');

const VITALS_RANGES = {
  systolicBP:      [60, 260],   // mmHg
  diastolicBP:     [30, 180],   // mmHg
  weight:          [25, 200],   // kg
  height:          [120, 210],  // cm
  temperature:     [33, 43],    // Celsius
  pulseRate:       [30, 220],   // bpm
  respirationRate: [6, 60],     // breaths/min
  fundalHeight:    [5, 50],     // cm
};
const VITALS_FIELDS = Object.keys(VITALS_RANGES);
const SYMPTOM_FIELDS = ['persistentHeadache', 'visualDisturbance', 'epigastricOrRUQPain', 'pulmonaryEdema', 'suddenSwelling'];
const TT_DOSES = ['TT1', 'TT2', 'TT3', 'TT4', 'TT5'];
const IPTP_DOSES = ['IPTp1', 'IPTp2', 'IPTp3'];

const SYSTEM_PROMPT = `You are a clinical data-entry assistant for an antenatal care app in Kenya. You read a clinician's free-text visit note and extract ONLY facts explicitly stated in the text into a fixed JSON schema. Never guess, estimate, round, or infer a value the text does not state - if something is not mentioned, use null (for numbers/enums) or false (for yes/no symptoms). ttDose and iptpDose are independent doses given at different visits - "gave TT2" does NOT imply an IPTp dose was also given, and "gave IPTp2" does NOT imply a TT dose was also given. Only set the one the text actually names; leave the other null. Output must be valid JSON only, matching the schema exactly: no extra keys, no commentary, no markdown fences.`;

const FEW_SHOT = `Schema:
{"vitals":{"systolicBP":number|null,"diastolicBP":number|null,"weight":number|null,"height":number|null,"temperature":number|null,"pulseRate":number|null,"respirationRate":number|null,"fundalHeight":number|null},"symptoms":{"persistentHeadache":boolean,"visualDisturbance":boolean,"epigastricOrRUQPain":boolean,"pulmonaryEdema":boolean,"suddenSwelling":boolean},"preventiveCare":{"ttDose":"TT1"|"TT2"|"TT3"|"TT4"|"TT5"|null,"itnGiven":boolean,"iptpDose":"IPTp1"|"IPTp2"|"IPTp3"|null},"notes":string}

Example note: "BP 118/76, weight 64kg. No headaches or visual issues. Gave TT2 and a mosquito net. Advised iron supplements, review in 4 weeks."
Example output: {"vitals":{"systolicBP":118,"diastolicBP":76,"weight":64,"height":null,"temperature":null,"pulseRate":null,"respirationRate":null,"fundalHeight":null},"symptoms":{"persistentHeadache":false,"visualDisturbance":false,"epigastricOrRUQPain":false,"pulmonaryEdema":false,"suddenSwelling":false},"preventiveCare":{"ttDose":"TT2","itnGiven":true,"iptpDose":null},"notes":"Advised iron supplements, review in 4 weeks."}

Example note 2: "Routine visit. BP 118/76, weight 64kg. Gave IPTp2. Fundal height 28cm. Continue iron supplements."
Example output 2: {"vitals":{"systolicBP":118,"diastolicBP":76,"weight":64,"height":null,"temperature":null,"pulseRate":null,"respirationRate":null,"fundalHeight":28},"symptoms":{"persistentHeadache":false,"visualDisturbance":false,"epigastricOrRUQPain":false,"pulmonaryEdema":false,"suddenSwelling":false},"preventiveCare":{"ttDose":null,"itnGiven":false,"iptpDose":"IPTp2"},"notes":"Continue iron supplements."}
(Note: only IPTp2 was mentioned in example 2, so ttDose stays null - it is NOT set to TT1 or any other value just because a dose of something was given.)

Note "notes" holds only qualitative findings/decisions/plan - do not repeat numbers already captured in vitals/preventiveCare.`;

function buildPrompt(text) {
  return `${FEW_SHOT}\n\nNow extract from this note:\n"""${text}"""`;
}

function coerceNumber(value, range) {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const [min, max] = range;
  if (n < min || n > max) return null;
  return n;
}

function extractJsonBlock(raw) {
  try {
    return JSON.parse(raw);
  } catch (err) {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch (err2) {
      return null;
    }
  }
}

// Whitelists every field against the form's own enums/ranges - a value that
// doesn't survive this is dropped rather than trusted, since it either came
// out malformed or the model invented it.
function sanitize(raw, originalText) {
  const v = raw?.vitals || {};
  const vitals = {};
  for (const key of VITALS_FIELDS) vitals[key] = coerceNumber(v[key], VITALS_RANGES[key]);

  const s = raw?.symptoms || {};
  const symptoms = {};
  for (const key of SYMPTOM_FIELDS) symptoms[key] = s[key] === true;

  const p = raw?.preventiveCare || {};
  const preventiveCare = {
    ttDose: TT_DOSES.includes(p.ttDose) ? p.ttDose : null,
    iptpDose: IPTP_DOSES.includes(p.iptpDose) ? p.iptpDose : null,
    itnGiven: p.itnGiven === true,
  };

  const notes = typeof raw?.notes === 'string' && raw.notes.trim() ? raw.notes.trim().slice(0, 2000) : originalText.trim();

  const fieldsFound =
    Object.values(vitals).filter((x) => x != null).length +
    Object.values(symptoms).filter(Boolean).length +
    (preventiveCare.ttDose ? 1 : 0) + (preventiveCare.iptpDose ? 1 : 0) + (preventiveCare.itnGiven ? 1 : 0);

  return { vitals, symptoms, preventiveCare, notes, fieldsFound };
}

async function structureVisitNotes(text) {
  const prompt = buildPrompt(text);
  const raw = await generate({ system: SYSTEM_PROMPT, prompt, json: true, temperature: 0.1, numCtx: 4096 });
  const parsed = extractJsonBlock(raw);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('The AI assistant returned something unreadable. Try rephrasing the note, or enter the fields manually.');
  }
  return sanitize(parsed, text);
}

module.exports = { structureVisitNotes, VITALS_FIELDS, SYMPTOM_FIELDS, TT_DOSES, IPTP_DOSES };
