import { useEffect, useMemo, useState } from 'react';
import './PreeclampsiaRiskCalculator.css';

// First-trimester pre-eclampsia SCREENING (prediction). Distinct from the
// pre-eclampsia classification shown on a mother's record, which reports
// whether she has pre-eclampsia now based on observed BP, labs and symptoms.
// This asks the earlier question: how likely is she to develop it later?
//
// Shared by the Staff, Nurse and Doctor portals. Each portal passes its own
// `calculate` and (optionally) `loadMothers` function, because the three
// authenticate against different API clients.

const RACIAL_ORIGINS = [
  // Defaults to Afro-Caribbean: this is the coefficient the source model
  // fits for women of Black African origin, and leaving it on the White
  // reference group would understate risk for essentially every mother
  // seen here. It stays selectable for mothers who are not.
  { value: 'afro_caribbean', label: 'Black / African' },
  { value: 'white', label: 'White / Caucasian' },
  { value: 'south_asian', label: 'South Asian' },
  { value: 'east_asian', label: 'East Asian' },
  { value: 'mixed', label: 'Mixed' },
];

const CONCEPTION_METHODS = [
  { value: 'spontaneous', label: 'Spontaneous' },
  { value: 'ovulation_drugs', label: 'Ovulation drugs' },
  { value: 'ivf', label: 'In vitro fertilisation' },
];

const OBSTETRIC_HISTORY = [
  { value: 'nulliparous', label: 'First pregnancy (no previous birth after 23 weeks)' },
  { value: 'parous_no_previous_pe', label: 'Previous pregnancy, no pre-eclampsia' },
  { value: 'parous_previous_pe', label: 'Previous pregnancy with pre-eclampsia' },
];

const MEDICAL_HISTORY = [
  { key: 'chronicHypertension', label: 'Chronic hypertension' },
  { key: 'diabetes', label: 'Pre-existing diabetes (type 1 or 2)' },
  { key: 'sleOrAps', label: 'SLE or antiphospholipid syndrome' },
  { key: 'chronicKidneyDisease', label: 'Chronic kidney disease' },
  { key: 'familyHistoryPreeclampsia', label: 'Family history of pre-eclampsia' },
  // "Multiple pregnancy" is about THIS pregnancy (twins/triplets), not about
  // having been pregnant before - the label spells that out because it sat
  // next to "First pregnancy" and read as a contradiction.
  { key: 'multiplePregnancy', label: 'Carrying twins or more (this pregnancy)' },
  { key: 'hiv', label: 'HIV' },
  { key: 'malaria', label: 'Malaria' },
  { key: 'tuberculosis', label: 'Tuberculosis' },
  { key: 'sickleCell', label: 'Sickle cell disease' },
];

const EMPTY_FORM = {
  age: '',
  weight: '',
  height: '',
  currentGestationWeeks: '',
  racialOrigin: 'afro_caribbean',
  conception: 'spontaneous',
  obstetricHistory: 'nulliparous',
  previousDeliveryGestationWeeks: '',
  interPregnancyIntervalYears: '',
  chronicHypertension: false,
  diabetes: false,
  sleOrAps: false,
  chronicKidneyDisease: false,
  familyHistoryPreeclampsia: false,
  multiplePregnancy: false,
  hiv: false,
  malaria: false,
  tuberculosis: false,
  sickleCell: false,
};

function ageFromDateOfBirth(dob) {
  if (!dob) return '';
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return '';
  const diff = Date.now() - birth.getTime();
  return String(Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

// Pulls across whatever the mother's record already holds, so the clinician
// only fills the gaps. Weight and height are deliberately not prefilled -
// they live on visit vitals and the model wants the measurement taken at
// this booking, not whatever was last recorded.
function prefillFromMother(mother) {
  const rf = mother.riskFactors || {};

  // Only `previousPreeclampsia` is positive evidence of parity. `nulliparity`
  // defaults to false in the Mother schema, so an unfilled booking checklist
  // is indistinguishable from a genuinely parous mother - reading it directly
  // would mark every mother parous. Falling back to nulliparous is also the
  // safer error: nulliparity raises the estimated risk rather than lowering it.
  const obstetricHistory = rf.previousPreeclampsia ? 'parous_previous_pe' : 'nulliparous';

  return {
    ...EMPTY_FORM,
    age: mother.age != null ? String(mother.age) : ageFromDateOfBirth(mother.dateOfBirth),
    currentGestationWeeks: mother.weekOfPregnancy != null ? String(mother.weekOfPregnancy) : '',
    obstetricHistory,
    interPregnancyIntervalYears: rf.interPregnancyIntervalOver10y ? '11' : '',
    chronicHypertension: !!rf.chronicHypertension,
    diabetes: !!rf.diabetes,
    sleOrAps: !!(rf.collagenVascularDisease || rf.antiphospholipidSyndrome),
    chronicKidneyDisease: !!rf.chronicKidneyDisease,
    familyHistoryPreeclampsia: !!rf.familyHistoryPreeclampsia,
    multiplePregnancy: !!rf.multiplePregnancy,
    conception: rf.artConception ? 'ivf' : 'spontaneous',
  };
}

function formatPercent(risk) {
  if (risk == null) return '--';
  if (risk >= 0.1) return `${(risk * 100).toFixed(0)}%`;
  if (risk >= 0.01) return `${(risk * 100).toFixed(1)}%`;
  return `${(risk * 100).toFixed(2)}%`;
}

// Mirrors riskBand in backend/services/preeclampsiaRisk.js.
const BAND_TEXT = {
  low: 'Low risk',
  elevated: 'Elevated risk',
  high: 'High risk',
};

function RiskRow({ label, risk, oneIn }) {
  return (
    <div className="pe-row">
      <span className="pe-row__label">{label}</span>
      <span className="pe-row__odds">{oneIn ? `1 in ${oneIn}` : '—'}</span>
      <span className="pe-row__value">{formatPercent(risk)}</span>
    </div>
  );
}

export default function PreeclampsiaRiskCalculator({ calculate, loadMothers, saveScreening }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [mothers, setMothers] = useState([]);
  const [selectedMotherId, setSelectedMotherId] = useState('');
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error

  useEffect(() => {
    if (!loadMothers) return undefined;
    let mounted = true;
    loadMothers()
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res.data) ? res.data : res.data?.mothers || [];
        setMothers(list);
      })
      .catch(() => { if (mounted) setMothers([]); });
    return () => { mounted = false; };
  }, [loadMothers]);

  const isParous = form.obstetricHistory !== 'nulliparous';
  const needsInterval = form.obstetricHistory === 'parous_no_previous_pe';

  const bmi = useMemo(() => {
    const w = parseFloat(form.weight);
    const h = parseFloat(form.height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || h <= 0) return null;
    return w / ((h / 100) ** 2);
  }, [form.weight, form.height]);

  // The model is derived for screening at 11+0 to 13+6 weeks.
  const outsideScreeningWindow = useMemo(() => {
    const ga = parseFloat(form.currentGestationWeeks);
    return Number.isFinite(ga) && (ga < 11 || ga >= 14);
  }, [form.currentGestationWeeks]);

  // The parity-only fields are cleared when they do not apply, so a value
  // left behind by an earlier selection cannot leak into the model.
  function buildPayload() {
    return {
      ...form,
      previousDeliveryGestationWeeks: isParous ? form.previousDeliveryGestationWeeks : '',
      interPregnancyIntervalYears: needsInterval ? form.interPregnancyIntervalYears : '',
    };
  }

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    // The previous result described the old inputs, so drop it rather than
    // leaving a stale risk on screen next to edited values.
    setResult(null);
    setSaveState('idle');
  }

  function handleSelectMother(id) {
    setSelectedMotherId(id);
    setResult(null);
    setErrors([]);
    setSaveState('idle');
    if (!id) {
      setForm(EMPTY_FORM);
      return;
    }
    const mother = mothers.find((m) => String(m._id) === String(id));
    if (mother) setForm(prefillFromMother(mother));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setErrors([]);
    setSaveState('idle');
    try {
      const res = await calculate(buildPayload());
      setResult(res.data);
    } catch (err) {
      const status = err?.response?.status;
      const payload = err?.response?.data;

      // Distinguish the failure modes. A 404 here means the backend predates
      // this feature, which is not something retrying will ever fix - saying
      // "please try again" for it just sends people hunting for a data bug.
      if (Array.isArray(payload?.errors)) setErrors(payload.errors);
      else if (typeof payload?.message === 'string') setErrors([payload.message]);
      else if (!err?.response) setErrors(['Could not reach the server. Check your connection and try again.']);
      else if (status === 404) setErrors(['Risk screening is not available on this server yet. The backend needs to be updated.']);
      else if (status === 403) setErrors(['Your account does not have access to risk screening.']);
      else setErrors([`The server returned an unexpected error (HTTP ${status}).`]);

      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!saveScreening || !selectedMotherId) return;
    setSaveState('saving');
    try {
      await saveScreening(selectedMotherId, buildPayload());
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      const payload = err?.response?.data;
      setErrors([typeof payload?.message === 'string' ? payload.message : 'Could not save to the record.']);
    }
  }

  function handleReset() {
    setForm(EMPTY_FORM);
    setSelectedMotherId('');
    setResult(null);
    setErrors([]);
    setSaveState('idle');
  }

  const selectedMother = mothers.find((m) => String(m._id) === String(selectedMotherId));

  return (
    <div className="pe-calc">
      <header className="pe-calc__header">
        <h1>Pre-eclampsia Risk Screening</h1>
        <p>First-trimester screening for the risk of developing pre-eclampsia.</p>
      </header>

      <div className="pe-calc__layout">
        <form className="pe-calc__form" onSubmit={handleSubmit}>
          {loadMothers && (
            <section className="pe-calc__section">
              <h2>Mother</h2>
              <label className="pe-field">
                <span>Load a registered mother</span>
                <select value={selectedMotherId} onChange={(e) => handleSelectMother(e.target.value)}>
                  <option value="">Enter details manually</option>
                  {mothers.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name}{m.weekOfPregnancy != null ? ` — ${m.weekOfPregnancy} weeks` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}

          <section className="pe-calc__section">
            <h2>Maternal characteristics</h2>
            <div className="pe-grid">
              <label className="pe-field">
                <span>Maternal age (years)</span>
                <input type="number" min="12" max="60" value={form.age}
                  onChange={(e) => setField('age', e.target.value)} required />
              </label>
              <label className="pe-field">
                <span>Weight (kg)</span>
                <input type="number" min="30" max="250" step="0.1" value={form.weight}
                  onChange={(e) => setField('weight', e.target.value)} required />
              </label>
              <label className="pe-field">
                <span>Height (cm)</span>
                <input type="number" min="120" max="220" step="0.1" value={form.height}
                  onChange={(e) => setField('height', e.target.value)} required />
              </label>
              <label className="pe-field">
                <span>Current gestation (weeks)</span>
                {/* Wide on purpose - a typo guard, not a clinical rule. This
                    value never feeds the model, only the screening-window
                    note, so it must not block recording a post-term
                    gestation or interrupt a half-typed two-digit entry. */}
                <input type="number" min="1" max="50" value={form.currentGestationWeeks}
                  onChange={(e) => setField('currentGestationWeeks', e.target.value)} />
              </label>
              <div className="pe-field pe-field--readout">
                <span>BMI</span>
                <output>{bmi != null ? `${bmi.toFixed(1)} kg/m²` : '—'}</output>
              </div>
            </div>

            <div className="pe-grid">
              <label className="pe-field">
                <span>Racial origin</span>
                <select value={form.racialOrigin} onChange={(e) => setField('racialOrigin', e.target.value)}>
                  {RACIAL_ORIGINS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="pe-field">
                <span>Method of conception</span>
                <select value={form.conception} onChange={(e) => setField('conception', e.target.value)}>
                  {CONCEPTION_METHODS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
          </section>

          <section className="pe-calc__section">
            <h2>Obstetric history</h2>
            <label className="pe-field">
              <span>Previous pregnancies</span>
              <select value={form.obstetricHistory} onChange={(e) => setField('obstetricHistory', e.target.value)}>
                {OBSTETRIC_HISTORY.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>

            {isParous && (
              <div className="pe-grid">
                <label className="pe-field">
                  <span>Gestation at last delivery (weeks)</span>
                  <input type="number" min="16" max="45" value={form.previousDeliveryGestationWeeks}
                    onChange={(e) => setField('previousDeliveryGestationWeeks', e.target.value)} required />
                </label>
                {needsInterval && (
                  <label className="pe-field">
                    <span>Years since last pregnancy</span>
                    <input type="number" min="0.1" max="30" step="0.1" value={form.interPregnancyIntervalYears}
                      onChange={(e) => setField('interPregnancyIntervalYears', e.target.value)} required />
                  </label>
                )}
              </div>
            )}
          </section>

          <section className="pe-calc__section">
            <h2>Medical history</h2>
            <div className="pe-checks">
              {MEDICAL_HISTORY.map((item) => (
                <label key={item.key} className="pe-check">
                  <input type="checkbox" checked={!!form[item.key]}
                    onChange={(e) => setField(item.key, e.target.checked)} />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </section>

          {errors.length > 0 && (
            <div className="pe-calc__errors" role="alert">
              <strong>Please check the following:</strong>
              <ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}

          <div className="pe-calc__actions">
            <button type="submit" className="pe-btn pe-btn--primary" disabled={busy}>
              {busy ? 'Calculating…' : 'Calculate risk'}
            </button>
            <button type="button" className="pe-btn" onClick={handleReset} disabled={busy}>Reset</button>
          </div>
        </form>

        <aside className="pe-calc__result">
          {!result ? (
            <div className="pe-calc__placeholder">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                <polyline points="7.5 12 10 12 11.5 9.5 13 14.5 14.5 12 16.5 12" />
              </svg>
              <p>Results will appear here</p>
            </div>
          ) : (
            <>
              {/* One headline number. Preterm risk leads because it is the
                  figure the aspirin decision actually turns on. */}
              <div className="pe-headline">
                <span className={`pe-band pe-band--${result.riskBand}`}>{BAND_TEXT[result.riskBand]}</span>
                <div className="pe-headline__figure">
                  <strong>{formatPercent(result.risks.pretermPreeclampsia.risk)}</strong>
                  <span>1 in {result.risks.pretermPreeclampsia.oneIn}</span>
                </div>
                <p>Pre-eclampsia requiring delivery before 37 weeks</p>

                <div className={`pe-advice${result.aspirin.indicated ? ' pe-advice--action' : ''}`}>
                  {result.aspirin.indicated ? (
                    <>
                      <strong>Aspirin 150 mg at night</strong>
                      <span>From 11–16 weeks until 36 weeks.</span>
                    </>
                  ) : (
                    <strong>Aspirin prophylaxis not indicated</strong>
                  )}
                </div>
              </div>

              <div className="pe-panel">
                <h3>Other estimates</h3>
                <RiskRow label="Before 34 weeks"
                  risk={result.risks.earlyPreeclampsia.risk} oneIn={result.risks.earlyPreeclampsia.oneIn} />
                <RiskRow label="37 weeks or later"
                  risk={result.risks.termPreeclampsia.risk} oneIn={result.risks.termPreeclampsia.oneIn} />
                <RiskRow label="Any gestation"
                  risk={result.risks.anyPreeclampsia.risk} oneIn={result.risks.anyPreeclampsia.oneIn} />
              </div>

              {(result.nice.highRiskFactors.length > 0 || result.nice.moderateRiskFactors.length > 0
                || (result.nice.comorbidities?.length ?? 0) > 0) && (
                <div className="pe-panel">
                  <h3>Risk factors</h3>
                  {result.nice.highRiskFactors.map((f) => (
                    <div className="pe-factor" key={f}>
                      <span className="pe-factor__tag pe-factor__tag--high">High</span>
                      <span>{f}</span>
                    </div>
                  ))}
                  {result.nice.moderateRiskFactors.map((f) => (
                    <div className="pe-factor" key={f}>
                      <span className="pe-factor__tag">Moderate</span>
                      <span>{f}</span>
                    </div>
                  ))}
                  {/* Recorded comorbidities carry no published weight in the
                      model, so they are listed for the clinician without a
                      severity grade. Optional chaining keeps this compatible
                      with a backend that predates the field. */}
                  {(result.nice.comorbidities || []).map((f) => (
                    <div className="pe-factor" key={f}>
                      <span className="pe-factor__tag pe-factor__tag--noted">Noted</span>
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              )}

              {saveScreening && selectedMotherId && (
                <div className="pe-save">
                  <button type="button" className="pe-btn pe-btn--primary" onClick={handleSave}
                    disabled={saveState === 'saving' || saveState === 'saved'}>
                    {saveState === 'saving' ? 'Saving…'
                      : saveState === 'saved' ? 'Saved to record'
                      : `Save to ${selectedMother?.name?.split(' ')[0] || 'mother'}'s record`}
                  </button>
                  {saveState === 'saved' && (
                    <span className="pe-save__note">Now shown as her risk level in the mothers registry.</span>
                  )}
                </div>
              )}

              {outsideScreeningWindow && (
                <p className="pe-note">
                  Screened at {form.currentGestationWeeks} weeks. This screening is
                  designed for 11–13 weeks of pregnancy, so treat this result as a
                  rough guide rather than a definitive figure.
                </p>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
