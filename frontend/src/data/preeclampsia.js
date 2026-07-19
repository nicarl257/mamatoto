// Display-side mirror of backend/services/preeclampsia.js - keep both in sync.
// The backend computes and stores classification/severeFeatures/diagnosticCriteria
// as stable codes on each Visit; this file only maps those codes to human text.

export const SEVERE_FEATURE_LABELS = {
  SEVERE_HYPERTENSION: "Severe hypertension (≥160/110 mmHg)",
  MASSIVE_PROTEINURIA: "Proteinuria ≥3 g/24h",
  RENAL_INSUFFICIENCY: "Renal insufficiency (creatinine >1.2 mg/dL)",
  OLIGURIA: "Oliguria (<500 mL/24h)",
  THROMBOCYTOPENIA: "Thrombocytopenia (platelets <150,000/mm³)",
  ELEVATED_LDH: "Elevated LDH (≥600 IU)",
  ELEVATED_LIVER_ENZYMES: "Elevated liver enzymes (ALT/AST)",
  RUQ_EPIGASTRIC_PAIN: "Right upper quadrant / epigastric pain",
  PERSISTENT_HEADACHE: "Persistent severe headache",
  VISUAL_DISTURBANCE: "Visual disturbance (scotomata/blurred vision)",
  PULMONARY_EDEMA: "Pulmonary edema",
  IUGR: "Intrauterine growth restriction",
  OLIGOHYDRAMNIOS: "Oligohydramnios",
};

export const DIAGNOSTIC_CRITERIA_LABELS = {
  THROMBOCYTOPENIA_DIAGNOSTIC: "Platelet count <100,000/mm³",
  RENAL_INSUFFICIENCY_DIAGNOSTIC: "Creatinine >1.1 mg/dL or doubled from baseline",
  LIVER_IMPAIRMENT_DIAGNOSTIC: "Liver transaminases >2× normal",
  PULMONARY_EDEMA_DIAGNOSTIC: "Pulmonary edema",
  CEREBRAL_VISUAL_SYMPTOMS_DIAGNOSTIC: "Severe headache, blurred vision, or other cerebral symptoms",
};

export const CLASSIFICATION_LABELS = {
  unknown: "Unknown",
  none: "No pre-eclampsia signs",
  without_severe_features: "Pre-eclampsia (no severe features)",
  with_severe_features: "Pre-eclampsia with severe features",
};

// Reuses the existing md-risk-badge--{unknown|low|medium|high} CSS already defined for the old wearable-risk badge.
export const CLASSIFICATION_CSS = {
  unknown: "unknown",
  none: "low",
  without_severe_features: "medium",
  with_severe_features: "high",
};

// First-trimester SCREENING bands (prediction) - distinct from the
// CLASSIFICATION codes above, which are the DIAGNOSIS. A mother can be
// screened "high risk" long before she has any signs of disease, so these
// labels always say "screened" to keep the two readable apart at a glance.
// Mirrors riskBand in backend/services/preeclampsiaRisk.js.
export const SCREENING_BAND_LABELS = {
  low: "Screened low risk",
  elevated: "Screened elevated risk",
  high: "Screened high risk",
};

export const SCREENING_BAND_CSS = {
  low: "low",
  elevated: "medium",
  high: "high",
};

// No visit/BP recorded yet -> "unknown", not a confirmed "none" (which would
// wrongly read as "assessed, no signs").
export function emptyPreeclampsiaAssessment() {
  return { classification: "unknown", severeFeatures: [], diagnosticCriteria: [] };
}
