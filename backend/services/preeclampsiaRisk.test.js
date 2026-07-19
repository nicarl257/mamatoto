const test = require('node:test');
const assert = require('node:assert/strict');
const {
  assessPreeclampsiaRisk,
  meanGestationalAgeAtDelivery,
  evaluateNiceChecklist,
  normalCdf,
  SIGMA,
} = require('./preeclampsiaRisk');

// The published reference woman: white, 69 kg, 164 cm, nulliparous,
// spontaneous conception, no family history, no diabetes/SLE/APS, under 35.
function referenceWoman(overrides = {}) {
  return {
    age: 30,
    weight: 69,
    height: 164,
    racialOrigin: 'white',
    obstetricHistory: 'nulliparous',
    conception: 'spontaneous',
    ...overrides,
  };
}

function mu(overrides = {}) {
  return meanGestationalAgeAtDelivery({
    ...referenceWoman(overrides),
    // meanGestationalAgeAtDelivery consumes normalised input, so booleans
    // must already be present rather than undefined.
    chronicHypertension: false,
    diabetes: false,
    sleOrAps: false,
    familyHistoryPreeclampsia: false,
    previousDeliveryGestationWeeks: null,
    interPregnancyIntervalYears: null,
    ...overrides,
  });
}

test('normalCdf matches known standard normal values', () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 1e-4);
  assert.ok(Math.abs(normalCdf(-1.96) - 0.025) < 1e-4);
  assert.ok(Math.abs(normalCdf(-3) - 0.0013499) < 1e-6);
});

test('reference woman reproduces the published constant', () => {
  assert.ok(Math.abs(mu() - 54.3637) < 1e-9);
});

test('SD is the published 6.8833 weeks', () => {
  assert.equal(SIGMA, 6.8833);
});

test('reference woman gets clinically plausible risks', () => {
  const result = assessPreeclampsiaRisk(referenceWoman());
  assert.equal(result.ok, true);

  // Background preterm-PE incidence is around 0.5-0.8%, and all-PE around 3%.
  const preterm = result.risks.pretermPreeclampsia.risk;
  const any = result.risks.anyPreeclampsia.risk;
  assert.ok(preterm > 0.003 && preterm < 0.01, `preterm risk out of range: ${preterm}`);
  assert.ok(any > 0.02 && any < 0.05, `any-PE risk out of range: ${any}`);

  // Nested cut-offs must stay ordered.
  assert.ok(result.risks.earlyPreeclampsia.risk < preterm);
  assert.ok(preterm < any);
});

test('age has no effect below 35 and increases risk above it', () => {
  assert.equal(mu({ age: 20 }), mu({ age: 35 }));
  assert.ok(Math.abs(mu({ age: 40 }) - (54.3637 - 0.206886 * 5)) < 1e-9);
  // Lower mu means pre-eclampsia arrives earlier, i.e. higher risk.
  assert.ok(mu({ age: 40 }) < mu({ age: 30 }));
});

test('weight, height and racial origin move risk in the published direction', () => {
  assert.ok(mu({ weight: 90 }) < mu({ weight: 69 }));   // heavier -> higher risk
  assert.ok(mu({ height: 175 }) > mu({ height: 164 })); // taller  -> lower risk
  assert.ok(mu({ racialOrigin: 'afro_caribbean' }) < mu({ racialOrigin: 'white' }));
  assert.ok(mu({ racialOrigin: 'south_asian' }) < mu({ racialOrigin: 'white' }));
  // Not significant in the source model, so they fall back to the reference.
  assert.equal(mu({ racialOrigin: 'east_asian' }), mu({ racialOrigin: 'white' }));
});

test('previous pre-eclampsia raises risk; an unaffected previous pregnancy lowers it', () => {
  const prevPE = mu({ obstetricHistory: 'parous_previous_pe', previousDeliveryGestationWeeks: 30 });
  assert.ok(Math.abs(prevPE - (54.3637 - 8.1667 + 0.0271988 * 36)) < 1e-9);
  assert.ok(prevPE < mu(), 'previous PE should increase risk relative to nulliparous');

  const prevHealthy = mu({
    obstetricHistory: 'parous_no_previous_pe',
    previousDeliveryGestationWeeks: 40,
    interPregnancyIntervalYears: 2,
  });
  assert.ok(prevHealthy > mu(), 'an unaffected previous pregnancy should lower risk');
});

test('earlier previous PE delivery means higher risk this time', () => {
  const at28 = mu({ obstetricHistory: 'parous_previous_pe', previousDeliveryGestationWeeks: 28 });
  const at38 = mu({ obstetricHistory: 'parous_previous_pe', previousDeliveryGestationWeeks: 38 });
  assert.ok(at28 < at38);
});

test('interpregnancy interval benefit peaks around 1-2 years and fades when long', () => {
  const parous = (interval) => mu({
    obstetricHistory: 'parous_no_previous_pe',
    previousDeliveryGestationWeeks: 40,
    interPregnancyIntervalYears: interval,
  });
  // Maximum protection (highest mu) in the 1-2 year band, per the source paper.
  assert.ok(parous(1.5) > parous(0.4));
  assert.ok(parous(1.5) > parous(15));
});

test('chronic hypertension is never protective (the published minimum rule)', () => {
  const heavyWithHistory = {
    weight: 110,
    familyHistoryPreeclampsia: true,
    diabetes: true,
  };
  const withoutCH = mu(heavyWithHistory);
  const withCH = mu({ ...heavyWithHistory, chronicHypertension: true });

  // Taken literally the model would hand this woman a *later* mean
  // gestation - a lower risk - for having chronic hypertension. The minimum
  // rule must clamp that away.
  assert.ok(54.3637 - 7.2897 > withoutCH, 'test case no longer exercises the implausible branch');
  assert.ok(withCH <= withoutCH, 'chronic hypertension must not reduce risk');
  assert.equal(withCH, withoutCH);
});

test('chronic hypertension still raises risk for an otherwise average woman', () => {
  assert.ok(mu({ chronicHypertension: true }) < mu());
  assert.ok(Math.abs(mu({ chronicHypertension: true }) - (54.3637 - 7.2897)) < 1e-9);
});

test('IVF, SLE/APS, diabetes and family history each raise risk', () => {
  assert.ok(mu({ conception: 'ivf' }) < mu());
  assert.ok(mu({ sleOrAps: true }) < mu());
  assert.ok(mu({ diabetes: true }) < mu());
  assert.ok(mu({ familyHistoryPreeclampsia: true }) < mu());
  // Ovulation drugs carry no published coefficient.
  assert.equal(mu({ conception: 'ovulation_drugs' }), mu());
});

test('aspirin is flagged by the 1-in-100 preterm risk threshold', () => {
  const lowRisk = assessPreeclampsiaRisk(referenceWoman());
  assert.equal(lowRisk.aspirin.byFmfRisk, false);

  const highRisk = assessPreeclampsiaRisk(referenceWoman({
    obstetricHistory: 'parous_previous_pe',
    previousDeliveryGestationWeeks: 30,
  }));
  assert.ok(highRisk.risks.pretermPreeclampsia.risk >= 0.01);
  assert.equal(highRisk.aspirin.byFmfRisk, true);
  assert.equal(highRisk.aspirin.indicated, true);
});

test('NICE checklist: one high-risk factor or two moderate ones', () => {
  const oneHigh = evaluateNiceChecklist({ chronicHypertension: true, obstetricHistory: 'parous_no_previous_pe' });
  assert.equal(oneHigh.highRiskFactors.length, 1);
  assert.equal(oneHigh.aspirinIndicated, true);

  const oneModerate = evaluateNiceChecklist({ obstetricHistory: 'nulliparous', age: 30 });
  assert.equal(oneModerate.moderateRiskFactors.length, 1);
  assert.equal(oneModerate.aspirinIndicated, false);

  const twoModerate = evaluateNiceChecklist({ obstetricHistory: 'nulliparous', age: 41 });
  assert.equal(twoModerate.moderateRiskFactors.length, 2);
  assert.equal(twoModerate.aspirinIndicated, true);
});

test('NICE BMI 35 threshold uses computed BMI', () => {
  // 100 kg at 165 cm is BMI 36.7.
  const obese = evaluateNiceChecklist({ weight: 100, height: 165, obstetricHistory: 'parous_no_previous_pe' });
  assert.ok(obese.moderateRiskFactors.some((f) => f.includes('BMI')));

  const notObese = evaluateNiceChecklist({ weight: 65, height: 165, obstetricHistory: 'parous_no_previous_pe' });
  assert.ok(!notObese.moderateRiskFactors.some((f) => f.includes('BMI')));
});

test('aspirin can be indicated by the checklist even when FMF risk is below threshold', () => {
  // Nulliparous and 41: two moderate NICE factors, but FMF preterm risk stays low.
  const result = assessPreeclampsiaRisk(referenceWoman({ age: 41 }));
  assert.equal(result.aspirin.byFmfRisk, false);
  assert.equal(result.aspirin.byNiceChecklist, true);
  assert.equal(result.aspirin.indicated, true);
});

test('riskBand: high above the triage cutoff, elevated when aspirin is indicated', () => {
  const { HIGH_RISK_BAND_THRESHOLD } = require('./preeclampsiaRisk');

  // Healthy white nulliparous woman - below the aspirin threshold entirely.
  const low = assessPreeclampsiaRisk(referenceWoman());
  assert.equal(low.riskBand, 'low');
  assert.equal(low.aspirin.indicated, false);

  // Nulliparous at 41: NICE fires, FMF risk does not, so this is the
  // elevated band rather than high.
  const elevated = assessPreeclampsiaRisk(referenceWoman({ age: 41 }));
  assert.equal(elevated.aspirin.indicated, true);
  assert.ok(elevated.risks.pretermPreeclampsia.risk < HIGH_RISK_BAND_THRESHOLD);
  assert.equal(elevated.riskBand, 'elevated');

  // Previous PE delivered at 30 weeks pushes preterm risk well past the cutoff.
  const high = assessPreeclampsiaRisk(referenceWoman({
    obstetricHistory: 'parous_previous_pe',
    previousDeliveryGestationWeeks: 30,
  }));
  assert.ok(high.risks.pretermPreeclampsia.risk >= HIGH_RISK_BAND_THRESHOLD);
  assert.equal(high.riskBand, 'high');
});

test('riskBand is only ever one of the three known values', () => {
  const bands = [
    assessPreeclampsiaRisk(referenceWoman()),
    assessPreeclampsiaRisk(referenceWoman({ age: 41 })),
    assessPreeclampsiaRisk(referenceWoman({ chronicHypertension: true })),
    assessPreeclampsiaRisk(referenceWoman({ racialOrigin: 'afro_caribbean' })),
  ].map((r) => r.riskBand);
  bands.forEach((b) => assert.ok(['low', 'elevated', 'high'].includes(b), `unexpected band: ${b}`));
});

test('missing and out-of-range inputs are rejected with messages', () => {
  const missing = assessPreeclampsiaRisk({});
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.includes('age')));
  assert.ok(missing.errors.some((e) => e.includes('weight')));
  assert.ok(missing.errors.some((e) => e.includes('height')));

  const absurd = assessPreeclampsiaRisk(referenceWoman({ age: 5 }));
  assert.equal(absurd.ok, false);

  const parousIncomplete = assessPreeclampsiaRisk(referenceWoman({ obstetricHistory: 'parous_previous_pe' }));
  assert.equal(parousIncomplete.ok, false);
  assert.ok(parousIncomplete.errors.some((e) => e.includes('previous delivery')));
});

test('caveats flag the screening window, late aspirin and the missing biomarkers', () => {
  const inWindow = assessPreeclampsiaRisk(referenceWoman({ currentGestationWeeks: 12 }));
  assert.ok(!inWindow.caveats.some((c) => c.includes('11+0 to 13+6')));

  const late = assessPreeclampsiaRisk(referenceWoman({ currentGestationWeeks: 24 }));
  assert.ok(late.caveats.some((c) => c.includes('11+0 to 13+6')));
  assert.ok(late.caveats.some((c) => c.includes('most effective when started')));

  // The biomarker limitation must always be stated.
  assert.ok(inWindow.caveats.some((c) => c.includes('PlGF')));
});

test('risk is reported as a 1-in-N denominator as well as a probability', () => {
  const result = assessPreeclampsiaRisk(referenceWoman());
  const preterm = result.risks.pretermPreeclampsia;
  assert.equal(preterm.oneIn, Math.round(1 / preterm.risk));
  assert.ok(preterm.oneIn > 100);
});
