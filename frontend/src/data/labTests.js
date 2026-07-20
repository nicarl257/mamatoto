export const LAB_TEST_CATALOG = [
  "Urine Protein (Dipstick)",
  "Urine Protein (24h)",
  "Urine Protein/Creatinine Ratio",
  "Urine Output (24h)",
  "Hemoglobin",
  "Platelet Count",
  "ALT",
  "AST",
  "LDH",
  "Liver Function Test",
  "Serum Creatinine",
  "Urea/BUN",
  "Serum Uric Acid",
  "Sodium",
  "Potassium",
  "Magnesium Level",
  "Blood Glucose",
  "PT",
  "aPTT",
  "Fibrinogen",
  "Coagulation Profile",
  "FDPs",
  "Blood Group & Rh Factor",
];

export const LAB_STATUSES = ["normal", "abnormal", "elevated", "low", "pending"];

// Standard adult reference ranges - a starting point, not a substitute for
// clinical judgment. A few of these shift in pregnancy (e.g. creatinine runs
// lower, fibrinogen runs higher), so the auto-filled range/status stay fully
// editable in the form rather than being locked once suggested.
const LAB_REFERENCE_RANGES = {
  "Urine Protein (Dipstick)":        { type: "qualitative", range: "Negative" },
  "Urine Protein (24h)":             { type: "numeric", low: 0,    high: 0.3,  range: "<0.3 g/24h" },
  "Urine Protein/Creatinine Ratio":  { type: "numeric", low: 0,    high: 0.3,  range: "<0.3 mg/mg" },
  // <500 mL/24h is oliguria - a pre-eclampsia severe feature; the backend
  // rule engine reads this test by name (backend/services/preeclampsia.js).
  "Urine Output (24h)":              { type: "numeric", low: 500,  high: 2000, range: "500-2000 mL/24h" },
  "Hemoglobin":                      { type: "numeric", low: 11,   high: 16,   range: "11-16 g/dL" },
  "Platelet Count":                  { type: "numeric", low: 150,  high: 450,  range: "150-450 x10⁹/L" },
  "ALT":                             { type: "numeric", low: 7,    high: 56,   range: "7-56 U/L" },
  "AST":                             { type: "numeric", low: 10,   high: 40,   range: "10-40 U/L" },
  "LDH":                             { type: "numeric", low: 140,  high: 280,  range: "140-280 U/L" },
  // Ordered as one panel rather than itemized like ALT/AST above when the
  // lab reports it as a single normal/abnormal verdict rather than discrete
  // numbers - see evaluateLabResult's "qualitative" handling below.
  "Liver Function Test":             { type: "qualitative", range: "Normal" },
  "Serum Creatinine":                { type: "numeric", low: 0.5,  high: 1.1,  range: "0.5-1.1 mg/dL" },
  "Urea/BUN":                        { type: "numeric", low: 7,    high: 20,   range: "7-20 mg/dL" },
  "Serum Uric Acid":                 { type: "numeric", low: 2.4,  high: 6.0,  range: "2.4-6.0 mg/dL" },
  "Sodium":                          { type: "numeric", low: 135,  high: 145,  range: "135-145 mmol/L" },
  "Potassium":                       { type: "numeric", low: 3.5,  high: 5.0,  range: "3.5-5.0 mmol/L" },
  // Baseline (non-therapeutic) reference range. Once a mother is on IV
  // magnesium sulfate for seizure prophylaxis the therapeutic target is
  // higher (4-7 mg/dL) and toxicity risk starts around 8-10 mg/dL - that
  // context isn't something this generic per-test range table can express,
  // so treat the auto-suggested status here as a starting point only.
  "Magnesium Level":                 { type: "numeric", low: 1.7,  high: 2.2,  range: "1.7-2.2 mg/dL" },
  "Blood Glucose":                   { type: "numeric", low: 70,   high: 99,   range: "70-99 mg/dL (fasting)" },
  "PT":                              { type: "numeric", low: 11,   high: 13.5, range: "11-13.5 sec" },
  "aPTT":                            { type: "numeric", low: 25,   high: 35,   range: "25-35 sec" },
  "Fibrinogen":                      { type: "numeric", low: 200,  high: 400,  range: "200-400 mg/dL" },
  // Same panel-verdict shape as Liver Function Test above.
  "Coagulation Profile":             { type: "qualitative", range: "Normal" },
  // Fibrin degradation products - a DIC marker relevant to HELLP workups.
  "FDPs":                            { type: "numeric", low: 0,    high: 5,    range: "<5 µg/mL" },
  "Blood Group & Rh Factor":         { type: "informational" },
};

// Given a test name and a typed result, suggest the normal range + status.
// Returns null when the test isn't in the reference table (unrecognized/
// custom test name) - the caller should leave normalRange/status untouched
// in that case so manual entry keeps working.
export function evaluateLabResult(name, result) {
  const ref = LAB_REFERENCE_RANGES[(name || "").trim()];
  if (!ref) return null;
  const resultText = (result || "").trim();
  if (!resultText) return { normalRange: ref.range || "", status: "pending" };

  if (ref.type === "informational") {
    return { normalRange: "", status: "normal" };
  }

  if (ref.type === "qualitative") {
    // Covers both shapes qualitative results come in here: a dipstick-style
    // Negative/Positive, or a panel-style Normal/Abnormal verdict (Liver
    // Function Test, Coagulation Profile).
    const isNormal = /^(neg(ative)?|normal|-)$/i.test(resultText);
    return { normalRange: ref.range, status: isNormal ? "normal" : "abnormal" };
  }

  const match = resultText.match(/-?\d+(\.\d+)?/);
  if (!match) return { normalRange: ref.range, status: "pending" };
  const value = parseFloat(match[0]);

  // Mildly outside the reference range reads as low/elevated. Results at
  // least double (or half) the boundary are flagged as abnormal instead -
  // a stand-in for a "critical value" alert, not a substitute for the lab
  // scientist's own judgment on any individual result.
  let status;
  if (value < ref.low) {
    status = value <= ref.low / 2 ? "abnormal" : "low";
  } else if (value > ref.high) {
    status = value >= ref.high * 2 ? "abnormal" : "elevated";
  } else {
    status = "normal";
  }
  return { normalRange: ref.range, status };
}
