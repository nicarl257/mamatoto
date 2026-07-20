const Mother = require('../models/Mother');
const Visit = require('../models/Visit');
const LabVisit = require('../models/LabVisit');
const { sendPreeclampsiaAlertSMS } = require('./sms');
const { notifyMother, describeRecipients, joinList } = require('./motherNotify');

const ALERT_COOLDOWN_MS = 30 * 60 * 1000; // matches healthController's SMS cooldown convention

const SEVERE_FEATURE_LABELS = {
  SEVERE_HYPERTENSION: 'Severe hypertension (≥160/110 mmHg)',
  MASSIVE_PROTEINURIA: 'Proteinuria ≥3 g/24h',
  RENAL_INSUFFICIENCY: 'Renal insufficiency (creatinine >1.2 mg/dL)',
  OLIGURIA: 'Oliguria (<500 mL/24h)',
  THROMBOCYTOPENIA: 'Thrombocytopenia (platelets <150,000/mm³)',
  ELEVATED_LDH: 'Elevated LDH (≥600 IU)',
  ELEVATED_LIVER_ENZYMES: 'Elevated liver enzymes (ALT/AST)',
  RUQ_EPIGASTRIC_PAIN: 'Right upper quadrant / epigastric pain',
  PERSISTENT_HEADACHE: 'Persistent severe headache',
  VISUAL_DISTURBANCE: 'Visual disturbance (scotomata/blurred vision)',
  PULMONARY_EDEMA: 'Pulmonary edema',
  IUGR: 'Intrauterine growth restriction',
  OLIGOHYDRAMNIOS: 'Oligohydramnios',
};

const DIAGNOSTIC_CRITERIA_LABELS = {
  THROMBOCYTOPENIA_DIAGNOSTIC: 'Platelet count <100,000/mm³',
  RENAL_INSUFFICIENCY_DIAGNOSTIC: 'Creatinine >1.1 mg/dL or doubled from baseline',
  LIVER_IMPAIRMENT_DIAGNOSTIC: 'Liver transaminases >2× normal',
  PULMONARY_EDEMA_DIAGNOSTIC: 'Pulmonary edema',
  CEREBRAL_VISUAL_SYMPTOMS_DIAGNOSTIC: 'Severe headache, blurred vision, or other cerebral symptoms',
};

// Upper bound of the normal range, U/L - mirrors frontend/src/data/labTests.js
// LAB_REFERENCE_RANGES. Keep both in sync if reference ranges change.
const LIVER_ENZYME_HIGH = { ALT: 56, AST: 40 };

// Lab results are free text (no fixed enum), so match loosely: a leading
// 2, 3, or 4 followed by "+" - covers "2+", "3+", "2 +", etc. "1+"/"Trace"/
// "Negative" don't match, consistent with the old dropdown's semantics.
const PROTEINURIA_SIGNIFICANT_DIPSTICK_PATTERN = /^\s*[2-4]\s*\+/;

function parseNumericResult(result) {
  const match = String(result || '').match(/-?\d+(\.\d+)?/);
  return match ? parseFloat(match[0]) : null;
}

// labVisits must be sorted newest-first (as reassessMother fetches them).
function getLatestLabValue(labVisits, testName) {
  for (const visit of labVisits) {
    const test = (visit.tests || []).find((t) => t.name === testName);
    if (test && test.result) {
      const value = parseNumericResult(test.result);
      if (value != null) return value;
    }
  }
  return null;
}

function getEarliestLabValue(labVisits, testName) {
  for (let i = labVisits.length - 1; i >= 0; i--) {
    const test = (labVisits[i].tests || []).find((t) => t.name === testName);
    if (test && test.result) {
      const value = parseNumericResult(test.result);
      if (value != null) return value;
    }
  }
  return null;
}

// Raw (non-numeric) latest result - for qualitative tests like the urine
// protein dipstick ("Negative"/"1+"/"2+"/...).
function getLatestLabResult(labVisits, testName) {
  for (const visit of labVisits) {
    const test = (visit.tests || []).find((t) => t.name === testName);
    if (test && test.result) return test.result;
  }
  return null;
}

function evaluateLiverEnzymes(labVisits) {
  let elevated = false;
  let severelyElevated = false;
  for (const [name, high] of Object.entries(LIVER_ENZYME_HIGH)) {
    const value = getLatestLabValue(labVisits, name);
    if (value == null) continue;
    if (value > high) elevated = true;
    if (value > high * 2) severelyElevated = true;
  }
  return { elevated, severelyElevated };
}

// Proteinuria is requested and resulted through the Lab system like every
// other test here (Urine Protein (Dipstick)/(24h), Protein/Creatinine
// Ratio) - not entered directly on the visit, so nurses/doctors go through
// the same request-then-result flow as platelets, creatinine, etc.
function isProteinuriaPresent({ labVisits }) {
  const dipstick = getLatestLabResult(labVisits, 'Urine Protein (Dipstick)');
  if (dipstick && PROTEINURIA_SIGNIFICANT_DIPSTICK_PATTERN.test(dipstick)) return true;
  const ratio = getLatestLabValue(labVisits, 'Urine Protein/Creatinine Ratio');
  if (ratio != null && ratio >= 0.3) return true;
  const h24 = getLatestLabValue(labVisits, 'Urine Protein (24h)');
  if (h24 != null && h24 >= 0.3) return true;
  return false;
}

function evaluateSevereFeatures({ vitals = {}, symptoms = {}, fetalAssessment = {}, labVisits = [] }) {
  const features = [];
  const { systolicBP, diastolicBP, urineOutput24h } = vitals;

  if ((systolicBP != null && systolicBP >= 160) || (diastolicBP != null && diastolicBP >= 110)) {
    features.push('SEVERE_HYPERTENSION');
  }

  const h24Protein = getLatestLabValue(labVisits, 'Urine Protein (24h)');
  if (h24Protein != null && h24Protein >= 3) features.push('MASSIVE_PROTEINURIA');

  const creatinine = getLatestLabValue(labVisits, 'Serum Creatinine');
  if (creatinine != null && creatinine > 1.2) features.push('RENAL_INSUFFICIENCY');

  // Urine output moved from the visit vitals to the lab request flow
  // ("Urine Output (24h)" in the catalog); the vitals field is still read so
  // visits recorded before the move keep triggering the check.
  const urineOutputLab = getLatestLabValue(labVisits, 'Urine Output (24h)');
  if ((urineOutput24h != null && urineOutput24h < 500) || (urineOutputLab != null && urineOutputLab < 500)) {
    features.push('OLIGURIA');
  }

  const platelets = getLatestLabValue(labVisits, 'Platelet Count');
  if (platelets != null && platelets < 150) features.push('THROMBOCYTOPENIA');

  const ldh = getLatestLabValue(labVisits, 'LDH');
  if (ldh != null && ldh >= 600) features.push('ELEVATED_LDH');

  if (evaluateLiverEnzymes(labVisits).elevated) features.push('ELEVATED_LIVER_ENZYMES');

  if (symptoms.epigastricOrRUQPain) features.push('RUQ_EPIGASTRIC_PAIN');
  if (symptoms.persistentHeadache) features.push('PERSISTENT_HEADACHE');
  if (symptoms.visualDisturbance) features.push('VISUAL_DISTURBANCE');
  if (symptoms.pulmonaryEdema) features.push('PULMONARY_EDEMA');

  if (fetalAssessment.iugrSuspected) features.push('IUGR');
  if (fetalAssessment.oligohydramnios) features.push('OLIGOHYDRAMNIOS');

  return features;
}

// No-proteinuria diagnostic table: new-onset hypertension plus any one of
// these is sufficient to diagnose pre-eclampsia even without proteinuria.
function evaluateDiagnosticCriteria({ symptoms = {}, labVisits = [] }) {
  const criteria = [];

  const platelets = getLatestLabValue(labVisits, 'Platelet Count');
  if (platelets != null && platelets < 100) criteria.push('THROMBOCYTOPENIA_DIAGNOSTIC');

  const creatinine = getLatestLabValue(labVisits, 'Serum Creatinine');
  const baselineCreatinine = getEarliestLabValue(labVisits, 'Serum Creatinine');
  const doubled = creatinine != null && baselineCreatinine != null && creatinine >= baselineCreatinine * 2;
  if ((creatinine != null && creatinine > 1.1) || doubled) criteria.push('RENAL_INSUFFICIENCY_DIAGNOSTIC');

  if (evaluateLiverEnzymes(labVisits).severelyElevated) criteria.push('LIVER_IMPAIRMENT_DIAGNOSTIC');

  if (symptoms.pulmonaryEdema) criteria.push('PULMONARY_EDEMA_DIAGNOSTIC');
  if (symptoms.persistentHeadache || symptoms.visualDisturbance) criteria.push('CEREBRAL_VISUAL_SYMPTOMS_DIAGNOSTIC');

  return criteria;
}

function classifyPreeclampsia({
  gestationalAgeWeeks,
  hasChronicHypertension = false,
  vitals = {},
  symptoms = {},
  fetalAssessment = {},
  labVisits = [],
}) {
  const severeFeatures = evaluateSevereFeatures({ vitals, symptoms, fetalAssessment, labVisits });
  const diagnosticCriteria = evaluateDiagnosticCriteria({ symptoms, labVisits });

  const { systolicBP, diastolicBP } = vitals;
  const pastViabilityGate = gestationalAgeWeeks != null && gestationalAgeWeeks >= 20;

  // Before 20 weeks, pre-eclampsia is ruled out by definition regardless of
  // BP - a confident "none", not "unknown".
  if (gestationalAgeWeeks != null && !pastViabilityGate) {
    return { severeFeatures, diagnosticCriteria, classification: 'none' };
  }

  // No BP has ever been recorded for this mother - we cannot assess
  // hypertension status at all, so this is genuinely "unknown", not a
  // confirmed "none" (which would wrongly read as "assessed, no signs").
  if (systolicBP == null && diastolicBP == null) {
    return { severeFeatures, diagnosticCriteria, classification: 'unknown' };
  }

  const isHypertensive = (systolicBP != null && systolicBP >= 140) || (diastolicBP != null && diastolicBP >= 90);
  // "New-onset" = hypertensive at >=20 weeks and not already flagged as
  // chronic hypertension on the mother's risk-factor checklist. Superimposed
  // pre-eclampsia on chronic HTN is a distinct entity the source spec
  // doesn't cover, so those mothers are excluded here rather than misdiagnosed.
  const isNewOnsetHTN = isHypertensive && !hasChronicHypertension && pastViabilityGate;

  let classification = 'none';
  if (isNewOnsetHTN) {
    const proteinuriaPresent = isProteinuriaPresent({ labVisits });
    // Severe-range BP (>=160/110) is, by standard obstetric practice,
    // sufficient on its own to diagnose pre-eclampsia with severe features
    // even without proteinuria - the source spec lists it under "severe
    // features" without restating it in the no-proteinuria diagnostic table.
    const diagnosed = proteinuriaPresent || diagnosticCriteria.length > 0 || severeFeatures.includes('SEVERE_HYPERTENSION');
    if (diagnosed) {
      classification = severeFeatures.length > 0 ? 'with_severe_features' : 'without_severe_features';
    }
  }

  return { severeFeatures, diagnosticCriteria, classification };
}

// Loads the mother's latest visit + full lab history, computes the
// assessment, persists it on the visit, and - mirroring
// healthController.ingestReading's compute/store/emit/SMS pattern - alerts
// staff when the classification escalates to severe, cooldown-gated the
// same way as HealthReading alerts.
async function reassessMother(motherId, { io, visitId } = {}) {
  const mother = await Mother.findById(motherId);
  if (!mother) return null;

  // Prefer the visit the caller was actually updating (e.g. the visit a lab
  // result was ordered against); fall back to the most recent visit when the
  // caller has no specific one in mind.
  const latestVisit = visitId
    ? await Visit.findOne({ _id: visitId, mother: motherId })
    : await Visit.findOne({ mother: motherId }).sort({ visitDate: -1 });
  if (!latestVisit) return null;

  const labVisits = await LabVisit.find({ mother: motherId }).sort({ visitDate: -1 });

  const result = classifyPreeclampsia({
    gestationalAgeWeeks: mother.weekOfPregnancy,
    hasChronicHypertension: !!mother.riskFactors?.chronicHypertension,
    vitals: latestVisit.vitals?.toObject?.() || latestVisit.vitals || {},
    symptoms: latestVisit.symptoms?.toObject?.() || latestVisit.symptoms || {},
    fetalAssessment: latestVisit.fetalAssessment?.toObject?.() || latestVisit.fetalAssessment || {},
    labVisits,
  });

  latestVisit.preeclampsia = { ...result, computedAt: new Date() };
  await latestVisit.save();

  const motherUpdate = { lastPreeclampsiaClassification: result.classification };
  const escalated = result.classification === 'with_severe_features'
    && mother.lastPreeclampsiaClassification !== 'with_severe_features';

  if (escalated) {
    const lastSent = mother.lastPreeclampsiaAlertAt?.getTime() || 0;
    if (Date.now() - lastSent > ALERT_COOLDOWN_MS) {
      const featureSummary = result.severeFeatures.map((code) => SEVERE_FEATURE_LABELS[code] || code).join(', ');
      sendPreeclampsiaAlertSMS(mother, featureSummary).catch((err) =>
        console.error('Pre-eclampsia alert SMS failed:', err.message)
      );
      const recipients = describeRecipients(mother);
      if (recipients.length > 0) {
        notifyMother(
          motherId, 'PREECLAMPSIA_ALERT',
          `An SMS about signs of severe pre-eclampsia (${featureSummary}) was sent to ${joinList(recipients)}.`
        ).catch((err) => console.error('Mother notification failed:', err.message));
      }
      motherUpdate.lastPreeclampsiaAlertAt = new Date();
    }
    if (io) {
      io.emit('alert', {
        motherId: String(motherId),
        alerts: [{
          type: 'PREECLAMPSIA_SEVERE_FEATURES',
          severity: 'high',
          message: `${mother.name} shows severe pre-eclampsia features`,
        }],
        timestamp: new Date(),
      });
    }
  }

  await Mother.findByIdAndUpdate(motherId, motherUpdate);

  return { visit: latestVisit, classification: result.classification };
}

module.exports = {
  getLatestLabValue,
  getLatestLabResult,
  isProteinuriaPresent,
  evaluateSevereFeatures,
  evaluateDiagnosticCriteria,
  classifyPreeclampsia,
  reassessMother,
  SEVERE_FEATURE_LABELS,
  DIAGNOSTIC_CRITERIA_LABELS,
};
