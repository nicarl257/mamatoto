const test = require('node:test');
const assert = require('node:assert/strict');
const {
  getLatestLabValue,
  isProteinuriaPresent,
  evaluateSevereFeatures,
  evaluateDiagnosticCriteria,
  classifyPreeclampsia,
} = require('./preeclampsia');

function labVisit(testsByName, visitDate) {
  return {
    visitDate,
    tests: Object.entries(testsByName).map(([name, result]) => ({ name, result: String(result) })),
  };
}

test('getLatestLabValue picks the newest matching result', () => {
  const labs = [
    labVisit({ 'Platelet Count': '120' }, '2026-06-01'),
    labVisit({ 'Platelet Count': '160' }, '2026-05-01'),
  ];
  assert.equal(getLatestLabValue(labs, 'Platelet Count'), 120);
  assert.equal(getLatestLabValue(labs, 'Serum Creatinine'), null);
});

test('isProteinuriaPresent: dipstick (lab-ordered), ratio, and 24h thresholds', () => {
  assert.equal(isProteinuriaPresent({ labVisits: [labVisit({ 'Urine Protein (Dipstick)': 'Negative' })] }), false);
  assert.equal(isProteinuriaPresent({ labVisits: [labVisit({ 'Urine Protein (Dipstick)': '1+' })] }), false);
  assert.equal(isProteinuriaPresent({ labVisits: [labVisit({ 'Urine Protein (Dipstick)': '2+' })] }), true);
  assert.equal(isProteinuriaPresent({ labVisits: [labVisit({ 'Urine Protein/Creatinine Ratio': '0.2' })] }), false);
  assert.equal(isProteinuriaPresent({ labVisits: [labVisit({ 'Urine Protein/Creatinine Ratio': '0.35' })] }), true);
  assert.equal(isProteinuriaPresent({ labVisits: [labVisit({ 'Urine Protein (24h)': '0.4' })] }), true);
});

test('evaluateSevereFeatures: severe BP threshold (>=160/110)', () => {
  assert.deepEqual(evaluateSevereFeatures({ vitals: { systolicBP: 160, diastolicBP: 90 } }), ['SEVERE_HYPERTENSION']);
  assert.deepEqual(evaluateSevereFeatures({ vitals: { systolicBP: 150, diastolicBP: 110 } }), ['SEVERE_HYPERTENSION']);
  assert.deepEqual(evaluateSevereFeatures({ vitals: { systolicBP: 150, diastolicBP: 95 } }), []);
});

test('evaluateSevereFeatures: liver enzymes elevated vs severely elevated', () => {
  const mild = evaluateSevereFeatures({ labVisits: [labVisit({ ALT: '70' })] }); // >56, <112
  assert.deepEqual(mild, ['ELEVATED_LIVER_ENZYMES']);
  const severe = evaluateDiagnosticCriteria({ labVisits: [labVisit({ ALT: '120' })] }); // >2x56
  assert.deepEqual(severe, ['LIVER_IMPAIRMENT_DIAGNOSTIC']);
});

test('evaluateSevereFeatures: symptoms and fetal findings map to codes', () => {
  const features = evaluateSevereFeatures({
    symptoms: { persistentHeadache: true, epigastricOrRUQPain: true },
    fetalAssessment: { iugrSuspected: true },
  });
  assert.deepEqual(features.sort(), ['IUGR', 'PERSISTENT_HEADACHE', 'RUQ_EPIGASTRIC_PAIN'].sort());
});

test('classifyPreeclampsia: severe hypertension alone is diagnostic and severe (no proteinuria needed)', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 28,
    vitals: { systolicBP: 170, diastolicBP: 115 },
  });
  assert.equal(result.classification, 'with_severe_features');
  assert.ok(result.severeFeatures.includes('SEVERE_HYPERTENSION'));
});

test('classifyPreeclampsia: new HTN + proteinuria (lab-ordered dipstick), no severe features -> without_severe_features', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    vitals: { systolicBP: 145, diastolicBP: 92 },
    labVisits: [labVisit({ 'Urine Protein (Dipstick)': '2+' })],
  });
  assert.equal(result.classification, 'without_severe_features');
  assert.deepEqual(result.severeFeatures, []);
});

test('classifyPreeclampsia: platelets 90k, new HTN, no proteinuria -> diagnosed AND severe (both thresholds crossed)', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    vitals: { systolicBP: 140, diastolicBP: 90 },
    labVisits: [labVisit({ 'Platelet Count': '90' })],
  });
  assert.ok(result.diagnosticCriteria.includes('THROMBOCYTOPENIA_DIAGNOSTIC'));
  assert.ok(result.severeFeatures.includes('THROMBOCYTOPENIA'));
  assert.equal(result.classification, 'with_severe_features');
});

test('classifyPreeclampsia: platelets 120k alone, new HTN, no proteinuria -> not yet diagnosed', () => {
  // 120k crosses the severe-feature threshold (<150k) but not the stricter
  // no-proteinuria diagnostic threshold (<100k), and BP isn't severe-range —
  // so this mother isn't diagnosed with pre-eclampsia yet, even though the
  // severe-features list is non-empty.
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    vitals: { systolicBP: 140, diastolicBP: 90 },
    labVisits: [labVisit({ 'Platelet Count': '120' })],
  });
  assert.deepEqual(result.severeFeatures, ['THROMBOCYTOPENIA']);
  assert.equal(result.classification, 'none');
});

test('classifyPreeclampsia: creatinine doubling from baseline diagnoses without crossing the severe threshold', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    vitals: { systolicBP: 140, diastolicBP: 90 },
    labVisits: [
      labVisit({ 'Serum Creatinine': '1.05' }, '2026-06-01'), // latest
      labVisit({ 'Serum Creatinine': '0.5' }, '2026-01-01'),  // baseline
    ],
  });
  assert.ok(result.diagnosticCriteria.includes('RENAL_INSUFFICIENCY_DIAGNOSTIC'));
  assert.deepEqual(result.severeFeatures, []); // 1.05 is not >1.2, so not severe
  assert.equal(result.classification, 'without_severe_features');
});

test('classifyPreeclampsia: cerebral symptom alone (headache) is diagnostic and severe', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 26,
    vitals: { systolicBP: 142, diastolicBP: 91 },
    symptoms: { persistentHeadache: true },
  });
  assert.ok(result.diagnosticCriteria.includes('CEREBRAL_VISUAL_SYMPTOMS_DIAGNOSTIC'));
  assert.equal(result.classification, 'with_severe_features');
});

test('classifyPreeclampsia: gated out before 20 weeks even with severe BP', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 16,
    vitals: { systolicBP: 170, diastolicBP: 115 },
  });
  assert.equal(result.classification, 'none');
});

test('classifyPreeclampsia: chronic hypertension excludes "new-onset" (not misdiagnosed as PE)', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    hasChronicHypertension: true,
    vitals: { systolicBP: 150, diastolicBP: 95 },
  });
  assert.equal(result.classification, 'none');
});

test('classifyPreeclampsia: no hypertension at all -> none, regardless of other findings', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    vitals: { systolicBP: 118, diastolicBP: 76 },
    labVisits: [labVisit({ 'Platelet Count': '90' })],
  });
  assert.equal(result.classification, 'none');
});

test('classifyPreeclampsia: no BP ever recorded (no visit yet) -> unknown, not a confirmed "none"', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 30,
    vitals: {},
  });
  assert.equal(result.classification, 'unknown');
});

test('classifyPreeclampsia: no BP recorded but before 20 weeks -> none (ruled out by gestational age, not unknown)', () => {
  const result = classifyPreeclampsia({
    gestationalAgeWeeks: 12,
    vitals: {},
  });
  assert.equal(result.classification, 'none');
});

test('classifyPreeclampsia: no gestational age and no BP -> unknown', () => {
  const result = classifyPreeclampsia({
    vitals: {},
  });
  assert.equal(result.classification, 'unknown');
});
