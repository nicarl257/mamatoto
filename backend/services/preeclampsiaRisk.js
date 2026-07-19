// First-trimester PRE-ECLAMPSIA RISK PREDICTION (screening).
//
// This is deliberately a separate module from ./preeclampsia.js. The two
// answer different clinical questions and must not be conflated:
//
//   preeclampsia.js      - DIAGNOSIS. "Does this mother have pre-eclampsia
//                          right now?" Driven by observed BP, labs, symptoms.
//   preeclampsiaRisk.js  - PREDICTION. "How likely is this mother to DEVELOP
//                          pre-eclampsia later in this pregnancy?" Driven by
//                          maternal characteristics captured at booking.
//
// The prediction model is the Fetal Medicine Foundation competing-risks
// model, implemented from the published maternal-factors regression:
//
//   Wright D, Syngelaki A, Akolekar R, Poon LC, Nicolaides KH.
//   "Competing risks model in screening for preeclampsia by maternal
//   characteristics and medical history."
//   Am J Obstet Gynecol 2015;213:62.e1-10. doi:10.1016/j.ajog.2015.02.018
//   Coefficients below are Table 2; SD is from the Results section.
//
// Model shape: a survival-time model in which every pregnancy would
// eventually develop pre-eclampsia if it continued indefinitely. The
// gestational age at delivery WITH pre-eclampsia is Gaussian with a mean
// (mu) predicted from maternal factors and a fixed SD. The risk of
// pre-eclampsia requiring delivery before gestational age t is therefore
// simply the area under that Gaussian below t.
//
// SCOPE LIMIT - READ BEFORE EXTENDING:
// The full FMF calculator additionally applies Bayes' theorem to combine
// this maternal-factors prior with biomarker MoM values (uterine artery PI,
// MAP, PAPP-A, PlGF). Those biomarker parameters - the per-marker log10 MoM
// regressions on gestational age at delivery and the covariance matrix - are
// NOT implemented here, because they are not published in a form that can be
// reproduced exactly, and guessing them would silently corrupt the output.
// This module returns the maternal-factors prior only, and labels it as
// such. Do not add a biomarker layer with approximated constants; either
// source the exact published parameters or leave it out.

// Table 2 coefficients, in weeks.
const C = {
  CONSTANT: 54.3637,
  AGE_OVER_35: -0.206886,      // per year above 35; no effect below 35
  HEIGHT: 0.117110,            // per cm above 164
  AFRO_CARIBBEAN: -2.6786,
  SOUTH_ASIAN: -1.1290,
  CHRONIC_HYPERTENSION: -7.2897,
  SLE_OR_APS: -3.0519,
  IVF: -1.6327,
  PAROUS_PREV_PE_INTERCEPT: -8.1667,
  PAROUS_PREV_PE_GA: 0.0271988,        // x (previous gestation in weeks - 24)^2
  PAROUS_NO_PREV_PE_INTERCEPT: -4.3350,
  PAROUS_NO_PREV_PE_INTERVAL_INV: -4.15137651,      // x interval^-1
  PAROUS_NO_PREV_PE_INTERVAL_INV_SQRT: 9.21473572,  // x interval^-0.5
  PAROUS_NO_PREV_PE_GA: 0.01549673,    // x (previous gestation in weeks - 24)^2
  // The three below apply ONLY to women without chronic hypertension.
  WEIGHT: -0.0694096,          // per kg above 69
  FAMILY_HISTORY_PE: -1.7154,
  DIABETES: -3.3899,
};

const SIGMA = 6.8833; // weeks

// East Asian and "mixed" were not significant in the source model and carry
// no coefficient - they fall back to the white reference group rather than
// being invented.
const RACE_COEFFICIENTS = {
  white: 0,
  afro_caribbean: C.AFRO_CARIBBEAN,
  south_asian: C.SOUTH_ASIAN,
  east_asian: 0,
  mixed: 0,
};

// Gestational-age cut-offs the model is reported against. 42 weeks stands in
// for "any pre-eclampsia at all", since essentially no pregnancy continues
// past it.
const GA_EARLY = 34;
const GA_PRETERM = 37;
const GA_ANY = 42;

// The ASPRE trial (Rolnik et al., N Engl J Med 2017) randomised women whose
// preterm-PE risk exceeded 1 in 100 to aspirin 150 mg nightly, and this is
// the threshold the FMF calculator itself flags on.
const ASPIRIN_RISK_THRESHOLD = 1 / 100;

// TRIAGE ONLY - not from any guideline, unlike ASPIRIN_RISK_THRESHOLD above.
// This decides nothing clinical; it only chooses how the mothers registry
// colours a screened mother. A separate cutoff is needed because in this
// population the guideline aspirin threshold sits *below* the local baseline
// (a healthy nulliparous mother already screens at roughly 1 in 60), so
// banding on it alone would paint nearly every mother red and the column
// would carry no information.
//
// 5% is roughly 3x the local baseline. Picked by checking where real
// profiles land rather than for being a round number: at 10% a woman whose
// previous pregnancy ended in pre-eclampsia at 30 weeks still came out as
// merely "elevated", which understates one of the strongest predictors in
// the model. Tune freely - nothing downstream of this is clinical.
const HIGH_RISK_BAND_THRESHOLD = 0.05;

// Aspirin prophylaxis only reduces pre-eclampsia when started before
// placentation completes; benefit is lost if it begins much after 16 weeks.
const ASPIRIN_LATEST_START_WEEKS = 16;

// Standard normal CDF - Abramowitz & Stegun 26.2.17, |absolute error| < 7.5e-8,
// which is far below any threshold this module reports against.
function normalCdf(z) {
  const b1 = 0.319381530;
  const b2 = -0.356563782;
  const b3 = 1.781477937;
  const b4 = -1.821255978;
  const b5 = 1.330274429;
  const p = 0.2316419;

  const x = Math.abs(z);
  const t = 1 / (1 + p * x);
  const poly = t * (b1 + t * (b2 + t * (b3 + t * (b4 + t * b5))));
  const pdf = Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
  const upperTail = pdf * poly; // P(Z > x) for x >= 0

  return z >= 0 ? 1 - upperTail : upperTail;
}

function num(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// Terms that apply to every woman regardless of chronic-hypertension status.
function baseTerms({
  age,
  height,
  racialOrigin,
  sleOrAps,
  conception,
  obstetricHistory,
  previousDeliveryGestationWeeks,
  interPregnancyIntervalYears,
}) {
  let mu = C.CONSTANT;

  // Broken-stick at 35: no age effect below the change point.
  if (age != null && age > 35) mu += C.AGE_OVER_35 * (age - 35);

  if (height != null) mu += C.HEIGHT * (height - 164);

  mu += RACE_COEFFICIENTS[racialOrigin] ?? 0;

  if (sleOrAps) mu += C.SLE_OR_APS;
  if (conception === 'ivf') mu += C.IVF;

  if (obstetricHistory === 'parous_previous_pe') {
    mu += C.PAROUS_PREV_PE_INTERCEPT;
    if (previousDeliveryGestationWeeks != null) {
      mu += C.PAROUS_PREV_PE_GA * Math.pow(previousDeliveryGestationWeeks - 24, 2);
    }
  } else if (obstetricHistory === 'parous_no_previous_pe') {
    mu += C.PAROUS_NO_PREV_PE_INTERCEPT;
    if (previousDeliveryGestationWeeks != null) {
      mu += C.PAROUS_NO_PREV_PE_GA * Math.pow(previousDeliveryGestationWeeks - 24, 2);
    }
    if (interPregnancyIntervalYears != null && interPregnancyIntervalYears > 0) {
      // Fractional polynomial in the interval; the two terms together produce
      // the published U shape, with maximum benefit around a 1-2 year gap.
      mu += C.PAROUS_NO_PREV_PE_INTERVAL_INV / interPregnancyIntervalYears;
      mu += C.PAROUS_NO_PREV_PE_INTERVAL_INV_SQRT / Math.sqrt(interPregnancyIntervalYears);
    }
  }

  return mu;
}

/**
 * Mean gestational age (weeks) at delivery with pre-eclampsia.
 *
 * Chronic hypertension is handled the way the source paper instructs. Its
 * coefficient replaces - rather than adds to - the weight, family-history
 * and diabetes effects. Taken literally that lets a heavy woman with a
 * family history and diabetes come out *better* for having chronic
 * hypertension, which the authors call implausible and tell implementers to
 * avoid "by taking the minimum of the means from the model with and without
 * chronic hypertension". That minimum is what we do here.
 */
function meanGestationalAgeAtDelivery(input) {
  const base = baseTerms(input);

  let muWithoutChronicHypertension = base;
  if (input.weight != null) muWithoutChronicHypertension += C.WEIGHT * (input.weight - 69);
  if (input.familyHistoryPreeclampsia) muWithoutChronicHypertension += C.FAMILY_HISTORY_PE;
  if (input.diabetes) muWithoutChronicHypertension += C.DIABETES;

  if (!input.chronicHypertension) return muWithoutChronicHypertension;

  return Math.min(base + C.CHRONIC_HYPERTENSION, muWithoutChronicHypertension);
}

// P(pre-eclampsia requiring delivery before `weeks`).
function riskBefore(weeks, mu) {
  return normalCdf((weeks - mu) / SIGMA);
}

// NICE NG133 / ACOG prophylaxis checklist. This is kept alongside the FMF
// model on purpose: it needs no biomarkers and no calculator, so it remains
// the fallback wherever the FMF inputs are incomplete, and it is the
// criterion most local guidelines are actually written against.
const NICE_HIGH_RISK = {
  previousPreeclampsia: 'Hypertensive disease in a previous pregnancy',
  chronicHypertension: 'Chronic hypertension',
  chronicKidneyDisease: 'Chronic kidney disease',
  diabetes: 'Type 1 or type 2 diabetes',
  autoimmuneDisease: 'Autoimmune disease (SLE or antiphospholipid syndrome)',
};

const NICE_MODERATE_RISK = {
  nulliparity: 'First pregnancy',
  ageOver40: 'Age 40 or older',
  bmiOver35: 'BMI 35 kg/m² or above at booking',
  familyHistoryPreeclampsia: 'Family history of pre-eclampsia',
  multiplePregnancy: 'Twin or multiple pregnancy (this pregnancy)',
  intervalOver10Years: 'More than 10 years since last pregnancy',
};

// Comorbidities common in this population that the clinical team wants
// captured at screening. Neither the FMF regression nor the NICE checklist
// publishes a weight for any of them, so they are recorded and shown on the
// result but do not move the calculated risk or the aspirin decision -
// inventing coefficients would silently corrupt the output (see the scope
// note at the top of this file). If the medical team decides one of these
// should count towards aspirin prophylaxis, move its label into
// NICE_HIGH_RISK or NICE_MODERATE_RISK and add the matching `if` in
// evaluateNiceChecklist; that alone changes the aspirin logic.
const COMORBIDITIES = {
  hiv: 'HIV',
  malaria: 'Malaria',
  tuberculosis: 'Tuberculosis',
  sickleCell: 'Sickle cell disease',
};

function evaluateNiceChecklist(input) {
  const bmi = computeBMI(input.weight, input.height);

  const high = [];
  if (input.obstetricHistory === 'parous_previous_pe') high.push(NICE_HIGH_RISK.previousPreeclampsia);
  if (input.chronicHypertension) high.push(NICE_HIGH_RISK.chronicHypertension);
  if (input.chronicKidneyDisease) high.push(NICE_HIGH_RISK.chronicKidneyDisease);
  if (input.diabetes) high.push(NICE_HIGH_RISK.diabetes);
  if (input.sleOrAps) high.push(NICE_HIGH_RISK.autoimmuneDisease);

  const moderate = [];
  if (input.obstetricHistory === 'nulliparous') moderate.push(NICE_MODERATE_RISK.nulliparity);
  if (input.age != null && input.age >= 40) moderate.push(NICE_MODERATE_RISK.ageOver40);
  if (bmi != null && bmi >= 35) moderate.push(NICE_MODERATE_RISK.bmiOver35);
  if (input.familyHistoryPreeclampsia) moderate.push(NICE_MODERATE_RISK.familyHistoryPreeclampsia);
  if (input.multiplePregnancy) moderate.push(NICE_MODERATE_RISK.multiplePregnancy);
  if (input.interPregnancyIntervalYears != null && input.interPregnancyIntervalYears > 10) {
    moderate.push(NICE_MODERATE_RISK.intervalOver10Years);
  }

  const comorbidities = [];
  if (input.hiv) comorbidities.push(COMORBIDITIES.hiv);
  if (input.malaria) comorbidities.push(COMORBIDITIES.malaria);
  if (input.tuberculosis) comorbidities.push(COMORBIDITIES.tuberculosis);
  if (input.sickleCell) comorbidities.push(COMORBIDITIES.sickleCell);

  return {
    highRiskFactors: high,
    moderateRiskFactors: moderate,
    comorbidities,
    // NICE: offer aspirin for one high-risk factor or two moderate ones.
    aspirinIndicated: high.length >= 1 || moderate.length >= 2,
  };
}

function computeBMI(weightKg, heightCm) {
  if (weightKg == null || heightCm == null || heightCm <= 0) return null;
  const metres = heightCm / 100;
  return weightKg / (metres * metres);
}

function normaliseInput(raw = {}) {
  return {
    age: num(raw.age),
    weight: num(raw.weight),
    height: num(raw.height),
    racialOrigin: raw.racialOrigin || 'white',
    conception: raw.conception || 'spontaneous',
    obstetricHistory: raw.obstetricHistory || 'nulliparous',
    previousDeliveryGestationWeeks: num(raw.previousDeliveryGestationWeeks),
    interPregnancyIntervalYears: num(raw.interPregnancyIntervalYears),
    currentGestationWeeks: num(raw.currentGestationWeeks),
    chronicHypertension: !!raw.chronicHypertension,
    diabetes: !!raw.diabetes,
    sleOrAps: !!raw.sleOrAps,
    chronicKidneyDisease: !!raw.chronicKidneyDisease,
    familyHistoryPreeclampsia: !!raw.familyHistoryPreeclampsia,
    multiplePregnancy: !!raw.multiplePregnancy,
    hiv: !!raw.hiv,
    malaria: !!raw.malaria,
    tuberculosis: !!raw.tuberculosis,
    sickleCell: !!raw.sickleCell,
  };
}

// Inputs the regression genuinely needs. Everything else only shifts mu if
// present, so its absence degrades the estimate rather than invalidating it.
function validateInput(input) {
  const errors = [];
  if (input.age == null) errors.push('Maternal age is required');
  else if (input.age < 12 || input.age > 60) errors.push('Maternal age must be between 12 and 60 years');

  if (input.weight == null) errors.push('Maternal weight is required');
  else if (input.weight < 30 || input.weight > 250) errors.push('Maternal weight must be between 30 and 250 kg');

  if (input.height == null) errors.push('Maternal height is required');
  else if (input.height < 120 || input.height > 220) errors.push('Maternal height must be between 120 and 220 cm');

  if (!Object.prototype.hasOwnProperty.call(RACE_COEFFICIENTS, input.racialOrigin)) {
    errors.push('Unrecognised racial origin');
  }

  if (input.obstetricHistory === 'parous_previous_pe' || input.obstetricHistory === 'parous_no_previous_pe') {
    if (input.previousDeliveryGestationWeeks == null) {
      errors.push('Gestational age at the previous delivery is required for parous women');
    } else if (input.previousDeliveryGestationWeeks < 16 || input.previousDeliveryGestationWeeks > 45) {
      errors.push('Gestational age at the previous delivery must be between 16 and 45 weeks');
    }
  }

  if (input.obstetricHistory === 'parous_no_previous_pe' && input.interPregnancyIntervalYears == null) {
    errors.push('Interval since the previous pregnancy is required');
  }

  return errors;
}

// Notes about how far the result can be trusted, kept separate from
// validation errors - these do not block a calculation, they qualify it.
function buildCaveats(input) {
  const caveats = [];
  const ga = input.currentGestationWeeks;

  if (ga != null && (ga < 11 || ga >= 14)) {
    caveats.push(
      `This mother is at ${ga} weeks. The model was derived for screening at 11+0 to 13+6 weeks, so treat a result outside that window as indicative only.`
    );
  }

  if (ga != null && ga > ASPIRIN_LATEST_START_WEEKS) {
    caveats.push(
      `Aspirin prophylaxis is most effective when started before ${ASPIRIN_LATEST_START_WEEKS} weeks; at ${ga} weeks the expected benefit is reduced.`
    );
  }

  caveats.push(
    'Based on maternal factors only. Uterine artery Doppler PI, MAP, PAPP-A and PlGF are not included, so this is the prior risk rather than the full FMF combined-screening result.'
  );

  return caveats;
}

function toOddsDenominator(risk) {
  if (!risk || risk <= 0) return null;
  return Math.round(1 / risk);
}

/**
 * Full risk assessment. Returns validation errors instead of throwing so the
 * route can hand them straight back to the form.
 */
function assessPreeclampsiaRisk(raw = {}) {
  const input = normaliseInput(raw);
  const errors = validateInput(input);
  if (errors.length) return { ok: false, errors };

  const mu = meanGestationalAgeAtDelivery(input);

  const riskEarly = riskBefore(GA_EARLY, mu);
  const riskPreterm = riskBefore(GA_PRETERM, mu);
  const riskAny = riskBefore(GA_ANY, mu);
  // Term PE is the residual: developed pre-eclampsia, but not before 37 weeks.
  const riskTerm = Math.max(riskAny - riskPreterm, 0);

  const nice = evaluateNiceChecklist(input);
  const fmfAspirinIndicated = riskPreterm >= ASPIRIN_RISK_THRESHOLD;
  const aspirinIndicated = fmfAspirinIndicated || nice.aspirinIndicated;

  let riskBand = 'low';
  if (riskPreterm >= HIGH_RISK_BAND_THRESHOLD) riskBand = 'high';
  else if (aspirinIndicated) riskBand = 'elevated';

  return {
    ok: true,
    model: 'FMF competing-risks (maternal factors only)',
    meanGestationalAgeAtDelivery: mu,
    sigma: SIGMA,
    riskBand,
    bmi: computeBMI(input.weight, input.height),
    risks: {
      earlyPreeclampsia: { beforeWeeks: GA_EARLY, risk: riskEarly, oneIn: toOddsDenominator(riskEarly) },
      pretermPreeclampsia: { beforeWeeks: GA_PRETERM, risk: riskPreterm, oneIn: toOddsDenominator(riskPreterm) },
      termPreeclampsia: { fromWeeks: GA_PRETERM, risk: riskTerm, oneIn: toOddsDenominator(riskTerm) },
      anyPreeclampsia: { risk: riskAny, oneIn: toOddsDenominator(riskAny) },
    },
    aspirin: {
      // Either route to prophylaxis is sufficient on its own; they are
      // different guidelines, not a two-of-two test.
      indicated: aspirinIndicated,
      byFmfRisk: fmfAspirinIndicated,
      byNiceChecklist: nice.aspirinIndicated,
      threshold: ASPIRIN_RISK_THRESHOLD,
      regimen: 'Aspirin 150 mg at night, from 11-16 weeks until 36 weeks',
      latestUsefulStartWeeks: ASPIRIN_LATEST_START_WEEKS,
    },
    nice,
    caveats: buildCaveats(input),
  };
}

module.exports = {
  assessPreeclampsiaRisk,
  meanGestationalAgeAtDelivery,
  evaluateNiceChecklist,
  computeBMI,
  normalCdf,
  riskBefore,
  SIGMA,
  COEFFICIENTS: C,
  ASPIRIN_RISK_THRESHOLD,
  HIGH_RISK_BAND_THRESHOLD,
};
