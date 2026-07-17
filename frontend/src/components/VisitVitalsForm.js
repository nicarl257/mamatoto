// Shared vitals/symptoms/preventive-care/notes form used by both the Doctor
// Portal (DoctorMotherView.js, alongside lab orders + prescriptions) and the
// Nurse Portal (NurseMotherView.js, vitals-entry only) - the same Visit
// fields either can write, kept in one place instead of copy-pasted twice.
import { useState } from "react";

export const VISIT_TYPES = ["ANC", "Emergency", "Postnatal", "General"];
export const PRESENTATIONS = ["Vertex", "Breech", "Transverse"];
export const TT_DOSES = ["TT1", "TT2", "TT3", "TT4", "TT5"];
export const IPTP_DOSES = ["IPTp1", "IPTp2", "IPTp3"];
export const SYMPTOM_FIELDS = [
  { key: "persistentHeadache",  label: "Persistent severe headache" },
  { key: "visualDisturbance",   label: "Visual disturbance (scotomata/blurred vision)" },
  { key: "epigastricOrRUQPain", label: "Epigastric / right upper quadrant pain" },
  { key: "pulmonaryEdema",      label: "Pulmonary edema" },
  { key: "suddenSwelling",      label: "Sudden/progressive face, hand, or leg swelling" },
];
export const FETAL_ASSESSMENT_FIELDS = [
  { key: "iugrSuspected",   label: "IUGR suspected (ultrasound)" },
  { key: "oligohydramnios", label: "Oligohydramnios (ultrasound)" },
];

export function initialVitalsState(visit) {
  return {
    systolicBP:      visit.vitals?.systolicBP ?? "",
    diastolicBP:     visit.vitals?.diastolicBP ?? "",
    weight:          visit.vitals?.weight ?? "",
    height:          visit.vitals?.height ?? "",
    temperature:     visit.vitals?.temperature ?? "",
    pulseRate:       visit.vitals?.pulseRate ?? "",
    respirationRate: visit.vitals?.respirationRate ?? "",
    fundalHeight:    visit.vitals?.fundalHeight ?? "",
    fetalHeartRate:  visit.vitals?.fetalHeartRate ?? "",
    presentation:    visit.vitals?.presentation || "",
    urineOutput24h:  visit.vitals?.urineOutput24h ?? "",
  };
}

// weight/height aren't stored as a stand-alone BMI — computed here from
// whatever the form currently holds so it can't drift out of sync with them.
export function computeBMI(weightKg, heightCm) {
  const w = Number(weightKg);
  const h = Number(heightCm);
  if (!w || !h) return null;
  const meters = h / 100;
  return Math.round((w / (meters * meters)) * 10) / 10;
}

// Standard adult WHO BMI bands, not a pregnancy-specific scale — this BMI is
// computed from the mother's *current* weight, which normally rises through
// pregnancy, so a shift toward "yellow" late in pregnancy reflects expected
// gestational weight gain, not necessarily a new concern. Pre-pregnancy BMI
// as a pre-eclampsia risk factor is tracked separately (Mother.riskFactors).
function bmiDotColor(bmi) {
  if (bmi == null) return null;
  if (bmi < 18.5) return "yellow";  // underweight
  if (bmi < 25) return "green";     // normal
  if (bmi < 30) return "yellow";    // overweight
  return "red";                     // obese
}

function BMIValue({ weight, height, placeholder = "Enter weight + height" }) {
  const bmi = computeBMI(weight, height);
  const color = bmiDotColor(bmi);
  return (
    <span className="md-bmi-value">
      {color && <span className={`md-bmi-dot md-bmi-dot--${color}`} />}
      {bmi ?? placeholder}
    </span>
  );
}

export function initialPreventiveCareState(visit) {
  return {
    ttDose:      visit.preventiveCare?.ttDose || "",
    ifasTablets: visit.preventiveCare?.ifasTablets ?? "",
    itnGiven:    visit.preventiveCare?.itnGiven || false,
    iptpDose:    visit.preventiveCare?.iptpDose || "",
  };
}

export function initialSymptomsState(visit) {
  return SYMPTOM_FIELDS.reduce((acc, f) => { acc[f.key] = !!visit.symptoms?.[f.key]; return acc; }, {});
}

export function initialFetalAssessmentState(visit) {
  return FETAL_ASSESSMENT_FIELDS.reduce((acc, f) => { acc[f.key] = !!visit.fetalAssessment?.[f.key]; return acc; }, {});
}

export function vitalsPayload(vitals) {
  return {
    systolicBP:      vitals.systolicBP === "" ? undefined : Number(vitals.systolicBP),
    diastolicBP:     vitals.diastolicBP === "" ? undefined : Number(vitals.diastolicBP),
    weight:          vitals.weight === "" ? undefined : Number(vitals.weight),
    height:          vitals.height === "" ? undefined : Number(vitals.height),
    temperature:     vitals.temperature === "" ? undefined : Number(vitals.temperature),
    pulseRate:       vitals.pulseRate === "" ? undefined : Number(vitals.pulseRate),
    respirationRate: vitals.respirationRate === "" ? undefined : Number(vitals.respirationRate),
    fundalHeight:    vitals.fundalHeight === "" ? undefined : Number(vitals.fundalHeight),
    fetalHeartRate:  vitals.fetalHeartRate === "" ? undefined : Number(vitals.fetalHeartRate),
    presentation:    vitals.presentation || undefined,
    urineOutput24h:  vitals.urineOutput24h === "" ? undefined : Number(vitals.urineOutput24h),
  };
}

export function preventiveCarePayload(preventiveCare) {
  return {
    ttDose:      preventiveCare.ttDose || undefined,
    ifasTablets: preventiveCare.ifasTablets === "" ? undefined : Number(preventiveCare.ifasTablets),
    itnGiven:    preventiveCare.itnGiven,
    iptpDose:    preventiveCare.iptpDose || undefined,
  };
}

function InfoRow({ label, value }) {
  return (
    <div className="md-info-row">
      <span className="md-info-label">{label}</span>
      <span className="md-info-value">{value}</span>
    </div>
  );
}

// Controlled form - the parent owns all state (useState + setters passed in)
// so both portals' save/close flows can combine this with their own extra
// fields (e.g. the Doctor Portal's lab orders/prescriptions, sandwiched
// between this and the Notes/Next Visit sections each page renders itself)
// in one submit.
export default function VisitVitalsForm({
  visit, isOpen,
  vitals, setVitals,
  preventiveCare, setPreventiveCare,
  symptoms, setSymptoms,
  fetalAssessment, setFetalAssessment,
}) {
  return (
    <>
      <p className="md-modal__section">Vitals &amp; Fetal Tracking</p>
      {isOpen ? (
        <div className="md-edit-grid">
          <label className="md-edit-field">
            <span>Systolic BP (mmHg)</span>
            <input type="number" value={vitals.systolicBP} onChange={(e) => setVitals((v) => ({ ...v, systolicBP: e.target.value }))} placeholder="120" />
          </label>
          <label className="md-edit-field">
            <span>Diastolic BP (mmHg)</span>
            <input type="number" value={vitals.diastolicBP} onChange={(e) => setVitals((v) => ({ ...v, diastolicBP: e.target.value }))} placeholder="80" />
          </label>
          <label className="md-edit-field">
            <span>Weight (kg)</span>
            <input type="number" step="0.1" value={vitals.weight} onChange={(e) => setVitals((v) => ({ ...v, weight: e.target.value }))} placeholder="62.5" />
          </label>
          <label className="md-edit-field">
            <span>Height (cm)</span>
            <input type="number" step="0.1" value={vitals.height} onChange={(e) => setVitals((v) => ({ ...v, height: e.target.value }))} placeholder="160" />
          </label>
          <div className="md-edit-field">
            <span>BMI</span>
            <p className="md-lab-visit__notes" style={{ margin: 0 }}>
              <BMIValue weight={vitals.weight} height={vitals.height} />
            </p>
          </div>
          <label className="md-edit-field">
            <span>Temperature (°C)</span>
            <input type="number" step="0.1" value={vitals.temperature} onChange={(e) => setVitals((v) => ({ ...v, temperature: e.target.value }))} placeholder="36.8" />
          </label>
          <label className="md-edit-field">
            <span>Pulse Rate (bpm)</span>
            <input type="number" value={vitals.pulseRate} onChange={(e) => setVitals((v) => ({ ...v, pulseRate: e.target.value }))} placeholder="78" />
          </label>
          <label className="md-edit-field">
            <span>Respiration Rate (breaths/min)</span>
            <input type="number" value={vitals.respirationRate} onChange={(e) => setVitals((v) => ({ ...v, respirationRate: e.target.value }))} placeholder="16" />
          </label>
          <label className="md-edit-field">
            <span>Fundal Height (cm)</span>
            <input type="number" value={vitals.fundalHeight} onChange={(e) => setVitals((v) => ({ ...v, fundalHeight: e.target.value }))} placeholder="28" />
          </label>
          <label className="md-edit-field">
            <span>Fetal Heart Rate (bpm)</span>
            <input type="number" value={vitals.fetalHeartRate} onChange={(e) => setVitals((v) => ({ ...v, fetalHeartRate: e.target.value }))} placeholder="140" />
          </label>
          <label className="md-edit-field">
            <span>Presentation</span>
            <select value={vitals.presentation} onChange={(e) => setVitals((v) => ({ ...v, presentation: e.target.value }))}>
              <option value="">Not assessed</option>
              {PRESENTATIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="md-edit-field">
            <span>Urine Output (mL/24h)</span>
            <input type="number" value={vitals.urineOutput24h} onChange={(e) => setVitals((v) => ({ ...v, urineOutput24h: e.target.value }))} placeholder="e.g. 1200" />
          </label>
        </div>
      ) : (
        <div className="md-info-grid">
          <InfoRow label="Blood Pressure" value={visit.vitals?.systolicBP ? `${visit.vitals.systolicBP}/${visit.vitals.diastolicBP || "--"} mmHg` : "---"} />
          <InfoRow label="Weight" value={visit.vitals?.weight ? `${visit.vitals.weight} kg` : "---"} />
          <InfoRow label="Height" value={visit.vitals?.height ? `${visit.vitals.height} cm` : "---"} />
          <InfoRow label="BMI" value={<BMIValue weight={visit.vitals?.weight} height={visit.vitals?.height} placeholder="---" />} />
          <InfoRow label="Temperature" value={visit.vitals?.temperature ? `${visit.vitals.temperature} °C` : "---"} />
          <InfoRow label="Pulse Rate" value={visit.vitals?.pulseRate ? `${visit.vitals.pulseRate} bpm` : "---"} />
          <InfoRow label="Respiration Rate" value={visit.vitals?.respirationRate ? `${visit.vitals.respirationRate} breaths/min` : "---"} />
          <InfoRow label="Fundal Height" value={visit.vitals?.fundalHeight ? `${visit.vitals.fundalHeight} cm` : "---"} />
          <InfoRow label="Fetal Heart Rate" value={visit.vitals?.fetalHeartRate ? `${visit.vitals.fetalHeartRate} bpm` : "---"} />
          <InfoRow label="Presentation" value={visit.vitals?.presentation || "---"} />
          <InfoRow label="Urine Output" value={visit.vitals?.urineOutput24h ? `${visit.vitals.urineOutput24h} mL/24h` : "---"} />
        </div>
      )}

      <p className="md-modal__section">Pre-eclampsia Symptoms &amp; Fetal Findings</p>
      {isOpen ? (
        <div className="md-risk-factor-grid">
          {SYMPTOM_FIELDS.map((f) => (
            <label key={f.key} className="md-checkbox-row">
              <input type="checkbox" checked={!!symptoms[f.key]} onChange={(e) => setSymptoms((s) => ({ ...s, [f.key]: e.target.checked }))} />
              <span>{f.label}</span>
            </label>
          ))}
          {FETAL_ASSESSMENT_FIELDS.map((f) => (
            <label key={f.key} className="md-checkbox-row">
              <input type="checkbox" checked={!!fetalAssessment[f.key]} onChange={(e) => setFetalAssessment((s) => ({ ...s, [f.key]: e.target.checked }))} />
              <span>{f.label}</span>
            </label>
          ))}
        </div>
      ) : (
        <div className="md-info-grid">
          {[...SYMPTOM_FIELDS, ...FETAL_ASSESSMENT_FIELDS]
            .filter((f) => visit.symptoms?.[f.key] || visit.fetalAssessment?.[f.key])
            .map((f) => <InfoRow key={f.key} label={f.label} value="Present" />)}
          {![...SYMPTOM_FIELDS, ...FETAL_ASSESSMENT_FIELDS].some((f) => visit.symptoms?.[f.key] || visit.fetalAssessment?.[f.key]) && (
            <InfoRow label="Symptoms" value="None reported" />
          )}
        </div>
      )}

      <p className="md-modal__section">Preventive Care</p>
      {isOpen ? (
        <div className="md-edit-grid">
          <label className="md-edit-field">
            <span>Tetanus Toxoid Dose</span>
            <select value={preventiveCare.ttDose} onChange={(e) => setPreventiveCare((p) => ({ ...p, ttDose: e.target.value }))}>
              <option value="">Not given</option>
              {TT_DOSES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="md-edit-field">
            <span>IFAS Tablets Dispensed</span>
            <input type="number" value={preventiveCare.ifasTablets} onChange={(e) => setPreventiveCare((p) => ({ ...p, ifasTablets: e.target.value }))} placeholder="30" />
          </label>
          <label className="md-edit-field">
            <span>IPTp Dose</span>
            <select value={preventiveCare.iptpDose} onChange={(e) => setPreventiveCare((p) => ({ ...p, iptpDose: e.target.value }))}>
              <option value="">Not given</option>
              {IPTP_DOSES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <div className="md-edit-field md-edit-field--checkbox">
            <span>&nbsp;</span>
            <div className="md-checkbox-row">
              <input type="checkbox" checked={preventiveCare.itnGiven} onChange={(e) => setPreventiveCare((p) => ({ ...p, itnGiven: e.target.checked }))} />
              Insecticide-Treated Net (ITN) given
            </div>
          </div>
        </div>
      ) : (
        <div className="md-info-grid">
          <InfoRow label="TT Dose"  value={visit.preventiveCare?.ttDose || "---"} />
          <InfoRow label="IFAS"     value={visit.preventiveCare?.ifasTablets ? `${visit.preventiveCare.ifasTablets} tablets` : "---"} />
          <InfoRow label="IPTp Dose" value={visit.preventiveCare?.iptpDose || "---"} />
          <InfoRow label="ITN Given" value={visit.preventiveCare?.itnGiven ? "Yes" : "No"} />
        </div>
      )}
    </>
  );
}

// Nurse-facing subset — general nursing vitals only (BP, weight/height/BMI,
// temperature, pulse, respiration, fundal height). Fetal heart rate,
// presentation, urine output, pre-eclampsia symptoms/fetal findings, and
// preventive care are doctor-only and simply don't appear here. Because
// `vitals` is still initialized from the full initialVitalsState(visit) and
// vitalsPayload() sends whatever the state object holds, any doctor-entered
// values for the fields not shown here pass through unchanged when a nurse
// saves — nothing gets cleared just because this form doesn't render them.
export function NurseVitalsForm({ visit, isOpen, vitals, setVitals }) {
  return (
    <>
      <p className="md-modal__section">Vitals</p>
      {isOpen ? (
        <div className="md-edit-grid">
          <label className="md-edit-field">
            <span>Systolic BP (mmHg)</span>
            <input type="number" value={vitals.systolicBP} onChange={(e) => setVitals((v) => ({ ...v, systolicBP: e.target.value }))} placeholder="120" />
          </label>
          <label className="md-edit-field">
            <span>Diastolic BP (mmHg)</span>
            <input type="number" value={vitals.diastolicBP} onChange={(e) => setVitals((v) => ({ ...v, diastolicBP: e.target.value }))} placeholder="80" />
          </label>
          <label className="md-edit-field">
            <span>Weight (kg)</span>
            <input type="number" step="0.1" value={vitals.weight} onChange={(e) => setVitals((v) => ({ ...v, weight: e.target.value }))} placeholder="62.5" />
          </label>
          <label className="md-edit-field">
            <span>Height (cm)</span>
            <input type="number" step="0.1" value={vitals.height} onChange={(e) => setVitals((v) => ({ ...v, height: e.target.value }))} placeholder="160" />
          </label>
          <div className="md-edit-field">
            <span>BMI</span>
            <p className="md-lab-visit__notes" style={{ margin: 0 }}>
              <BMIValue weight={vitals.weight} height={vitals.height} />
            </p>
          </div>
          <label className="md-edit-field">
            <span>Temperature (°C)</span>
            <input type="number" step="0.1" value={vitals.temperature} onChange={(e) => setVitals((v) => ({ ...v, temperature: e.target.value }))} placeholder="36.8" />
          </label>
          <label className="md-edit-field">
            <span>Pulse Rate (bpm)</span>
            <input type="number" value={vitals.pulseRate} onChange={(e) => setVitals((v) => ({ ...v, pulseRate: e.target.value }))} placeholder="78" />
          </label>
          <label className="md-edit-field">
            <span>Respiration Rate (breaths/min)</span>
            <input type="number" value={vitals.respirationRate} onChange={(e) => setVitals((v) => ({ ...v, respirationRate: e.target.value }))} placeholder="16" />
          </label>
          <label className="md-edit-field">
            <span>Fundal Height (cm)</span>
            <input type="number" value={vitals.fundalHeight} onChange={(e) => setVitals((v) => ({ ...v, fundalHeight: e.target.value }))} placeholder="28" />
          </label>
        </div>
      ) : (
        <div className="md-info-grid">
          <InfoRow label="Blood Pressure" value={visit.vitals?.systolicBP ? `${visit.vitals.systolicBP}/${visit.vitals.diastolicBP || "--"} mmHg` : "---"} />
          <InfoRow label="Weight" value={visit.vitals?.weight ? `${visit.vitals.weight} kg` : "---"} />
          <InfoRow label="Height" value={visit.vitals?.height ? `${visit.vitals.height} cm` : "---"} />
          <InfoRow label="BMI" value={<BMIValue weight={visit.vitals?.weight} height={visit.vitals?.height} placeholder="---" />} />
          <InfoRow label="Temperature" value={visit.vitals?.temperature ? `${visit.vitals.temperature} °C` : "---"} />
          <InfoRow label="Pulse Rate" value={visit.vitals?.pulseRate ? `${visit.vitals.pulseRate} bpm` : "---"} />
          <InfoRow label="Respiration Rate" value={visit.vitals?.respirationRate ? `${visit.vitals.respirationRate} breaths/min` : "---"} />
          <InfoRow label="Fundal Height" value={visit.vitals?.fundalHeight ? `${visit.vitals.fundalHeight} cm` : "---"} />
        </div>
      )}
    </>
  );
}

// Notes + next-visit-date - kept separate from the form above because the
// Doctor Portal sandwiches its Lab Orders/Prescriptions sections between
// the two; each page renders this after whatever it needs in between.
export function VisitNotesForm({ visit, isOpen, notes, setNotes, nextVisitDate, setNextVisitDate }) {
  return (
    <>
      <p className="md-modal__section">Findings / Decisions</p>
      {isOpen ? (
        <label className="md-edit-field md-edit-field--full">
          <textarea
            rows={5}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What did you observe, discuss, or decide during this visit?"
          />
        </label>
      ) : (
        <div className="md-edit-field md-edit-field--full">
          <p className="md-lab-visit__notes">{visit.notes || "No notes were recorded for this visit."}</p>
        </div>
      )}

      <p className="md-modal__section">Next Visit</p>
      {isOpen ? (
        <label className="md-edit-field">
          <span>Recommended Return Date</span>
          <input type="date" value={nextVisitDate} onChange={(e) => setNextVisitDate(e.target.value)} />
        </label>
      ) : (
        <div className="md-info-grid">
          <InfoRow
            label="Next Visit"
            value={visit.nextVisitDate ? new Date(visit.nextVisitDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" }) : "Not scheduled"}
          />
        </div>
      )}
    </>
  );
}

function fmtDateInput(isoOrDate) {
  if (!isoOrDate) return "";
  const d = new Date(isoOrDate);
  if (isNaN(d)) return "";
  return d.toISOString().split("T")[0];
}

// "Start Visit" modal - used by both the Doctor and Nurse portals.
export function NewVisitModal({ onClose, error, isSubmitting, onSubmit }) {
  const [type, setType] = useState("ANC");
  const [visitDate, setVisitDate] = useState(fmtDateInput(new Date()));

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    await onSubmit({ type, visitDate });
  }

  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal">
        <div className="md-modal__head">
          <h2>New Visit</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form className="md-modal__body" onSubmit={handleSubmit}>
          {error && <p className="md-modal__error">{error}</p>}

          <label className="md-edit-field">
            <span>Visit Type</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {VISIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>

          <label className="md-edit-field">
            <span>Visit Date</span>
            <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
          </label>

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={isSubmitting}>Cancel</button>
            <button type="submit" className="md-modal__save" disabled={isSubmitting}>
              {isSubmitting ? "Starting..." : "Start Visit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
