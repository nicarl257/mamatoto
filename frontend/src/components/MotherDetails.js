import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useOutletContext } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import {
  ComposedChart, Area, Line, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { getMother, getLatestReading, getReadings, getLabVisits, createLabVisit, getVisits, createVisit, getPrescriptions, createPrescription, getClinicians, notifyMother, updateMother, getMotherLocation, summarizeMotherVitals } from "../services/api";
import { findNearestFacility } from "../data/kenyaHospitals";
import { LAB_TEST_CATALOG, LAB_STATUSES, evaluateLabResult } from "../data/labTests";
import { SEVERE_FEATURE_LABELS, DIAGNOSTIC_CRITERIA_LABELS, CLASSIFICATION_LABELS, CLASSIFICATION_CSS, emptyPreeclampsiaAssessment } from "../data/preeclampsia";
import "./MotherDetails.css";
import { getStatus, STATUS_LABELS, isStale, formatAge } from "../data/monitoringStatus";

const VISIT_TYPES = ["ANC", "Emergency", "Postnatal", "General"];
const BLOOD_GROUPS = ["A+","A-","B+","B-","AB+","AB-","O+","O-"];
// Pre-eclampsia risk-factor checklist - mirrors backend/models/Mother.js riskFactorsSchema.
const RISK_FACTOR_FIELDS = [
  { key: "familyHistoryPreeclampsia",     label: "Family history of pre-eclampsia" },
  { key: "previousPreeclampsia",          label: "Previous pre-eclampsia" },
  { key: "nulliparity",                   label: "Nulliparity (first pregnancy)" },
  { key: "changeOfPartner",               label: "Change of partner since last pregnancy" },
  { key: "diabetes",                      label: "Diabetes mellitus" },
  { key: "chronicHypertension",           label: "Chronic hypertension" },
  { key: "chronicKidneyDisease",          label: "Chronic kidney disease" },
  { key: "collagenVascularDisease",       label: "Collagen vascular disease" },
  { key: "antiphospholipidSyndrome",      label: "Antiphospholipid syndrome" },
  { key: "periodontalDisease",            label: "Periodontal disease" },
  { key: "vitaminDDeficiency",            label: "Vitamin D deficiency" },
  { key: "inheritedThrombophilia",        label: "Inherited thrombophilia" },
  { key: "interPregnancyIntervalOver10y", label: "Inter-pregnancy interval >10 years" },
  { key: "chromosomalAbnormality",        label: "Chromosomal abnormality (this pregnancy)" },
  { key: "hydatidiformMole",              label: "Hydatidiform mole (this pregnancy)" },
  { key: "multiplePregnancy",             label: "Multiple pregnancy" },
  { key: "artConception",                 label: "Conceived via ART (IVF/oocyte donation/donor insemination)" },
];

const MARITAL_STATUSES = ["Single","Married","Divorced","Separated","Widowed"];
const EDUCATION_LEVELS = ["None","Primary","Secondary","Tertiary","University"];
const COUNTRY_CODES = ["+254","+255","+256","+250","+251","+252","+253","+211","+20","+27","+1","+44"];
const COUNTY_SUBCOUNTIES = {"Baringo":["Baringo Central","Baringo North","Baringo South","Eldama Ravine","Mogotio","Tiaty"],"Bomet":["Bomet Central","Bomet East","Chepalungu","Konoin","Sotik"],"Bungoma":["Bumula","Kabuchai","Kanduyi","Kimilili","Mt Elgon","Sirisia","Tongaren","Webuye East","Webuye West"],"Busia":["Budalangi","Butula","Funyula","Nambale","Teso North","Teso South"],"Elgeyo-Marakwet":["Keiyo North","Keiyo South","Marakwet East","Marakwet West"],"Embu":["Embu East","Embu North","Embu West","Manyatta","Mbeere North","Mbeere South","Runyenjes"],"Garissa":["Balambala","Dadaab","Fafi","Garissa Township","Hulugho","Ijara","Lagdera"],"Homa Bay":["Homabay Town","Kabondo Kasipul","Karachuonyo","Kasipul","Mbita","Ndhiwa","Rachuonyo North","Rachuonyo South","Suba North","Suba South"],"Isiolo":["Garbatulla","Isiolo","Merti"],"Kajiado":["Kajiado Central","Kajiado East","Kajiado North","Kajiado South","Loitokitok"],"Kakamega":["Butere","Ikolomani","Khwisero","Likuyani","Lugari","Lurambi","Malava","Matete","Mumias East","Mumias West","Navakholo","Shinyalu"],"Kericho":["Ainamoi","Belgut","Bureti","Kipkelion East","Kipkelion West","Soin/Sigowet"],"Kiambu":["Gatundu North","Gatundu South","Githunguri","Juja","Kabete","Kiambaa","Kiambu","Kikuyu","Lari","Limuru","Ruiru","Thika Town"],"Kilifi":["Ganze","Kaloleni","Kilifi North","Kilifi South","Magarini","Malindi","Rabai"],"Kirinyaga":["Gichugu","Kirinyaga Central","Mwea East","Mwea West","Ndia"],"Kisii":["Bobasi","Bomachoge Borabu","Bomachoge Chache","Bonchari","Kitutu Chache North","Kitutu Chache South","Nyaribari Chache","Nyaribari Masaba","South Mugirango","West Mugirango"],"Kisumu":["Kisumu Central","Kisumu East","Kisumu West","Muhoroni","Nyakach","Nyando","Seme"],"Kitui":["Kitui Central","Kitui East","Kitui Rural","Kitui South","Kitui West","Mwingi Central","Mwingi North","Mwingi West"],"Kwale":["Kinango","Lungalunga","Matuga","Msambweni"],"Laikipia":["Laikipia East","Laikipia North","Laikipia West","Nanyuki","Nyahururu"],"Lamu":["Lamu East","Lamu West"],"Machakos":["Kathiani","Machakos Town","Masinga","Matungulu","Mavoko","Mwala","Yatta"],"Makueni":["Kaiti","Kibwezi East","Kibwezi West","Kilome","Makueni","Mbooni"],"Mandera":["Banissa","Lafey","Mandera East","Mandera North","Mandera South","Mandera West"],"Marsabit":["Laisamis","Moyale","North Horr","Saku"],"Meru":["Buuri","Igembe Central","Igembe North","Igembe South","Imenti North","Imenti South","Tigania East","Tigania West"],"Migori":["Awendo","Kuria East","Kuria West","Mabera","Ntimaru","Nyatike","Rongo","Suna East","Suna West","Uriri"],"Mombasa":["Changamwe","Jomvu","Kisauni","Likoni","Mvita","Nyali"],"Murang'a":["Gatanga","Kahuro","Kandara","Kangema","Kigumo","Kiharu","Mathioya","Murang'a South"],"Nairobi":["Dagoretti North","Dagoretti South","Embakasi Central","Embakasi East","Embakasi North","Embakasi South","Embakasi West","Githurai","Highridge","Kabete","Kamukunji","Kasarani","Kibra","Lang'ata","Makadara","Mathare","Njiru","Roysambu","Ruaraka","Starehe","Westlands"],"Nakuru":["Bahati","Gilgil","Kuresoi North","Kuresoi South","Molo","Naivasha","Nakuru Town East","Nakuru Town West","Njoro","Rongai","Subukia"],"Nandi":["Aldai","Chesumei","Emgwen","Mosop","Nandi Hills","Tindiret"],"Narok":["Emurua Dikirr","Kilgoris","Narok East","Narok North","Narok South","Narok West"],"Nyamira":["Borabu","Manga","Masaba North","Nyamira North","Nyamira South"],"Nyandarua":["Kinangop","Kipipiri","Ndaragwa","Ol Kalou","Ol Joro Orok"],"Nyeri":["Kieni East","Kieni West","Mathira East","Mathira West","Mukurweini","Nyeri Town","Tetu"],"Samburu":["Samburu East","Samburu North","Samburu West"],"Siaya":["Alego Usonga","Bondo","Gem","Rarieda","Ugenya","Ugunja"],"Taita-Taveta":["Mwatate","Taveta","Voi","Wundanyi"],"Tana River":["Bura","Galole","Garsen"],"Tharaka-Nithi":["Chuka/Igambang'ombe","Maara","Tharaka North","Tharaka South"],"Trans Nzoia":["Cherangany","Endebess","Kiminini","Kwanza","Saboti"],"Turkana":["Loima","Turkana Central","Turkana East","Turkana North","Turkana South","Turkana West"],"Uasin Gishu":["Ainabkoi","Kapseret","Kesses","Moiben","Soy","Turbo"],"Vihiga":["Emuhaya","Hamisi","Luanda","Sabatia","Vihiga"],"Wajir":["Eldas","Tarbaj","Wajir East","Wajir North","Wajir South","Wajir West"],"West Pokot":["Kacheliba","Kapenguria","Pokot South","West Pokot"]};
const KENYA_COUNTIES = Object.keys(COUNTY_SUBCOUNTIES).sort();


function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function getTrimester(week) {
  const w = Number(week);
  if (w <= 12) return { label: "1st Trimester", weeks: "Wks 1-12" };
  if (w <= 27) return { label: "2nd Trimester", weeks: "Wks 13-27" };
  return { label: "3rd Trimester", weeks: "Wks 28-42" };
}

function getDaysUntilDue(dueDate) {
  if (!dueDate) return null;
  return Math.ceil((new Date(dueDate) - Date.now()) / (1000 * 60 * 60 * 24));
}

function calcAge(dob) {
  if (!dob) return null;
  return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
}

function fmtDateInput(isoOrDate) {
  if (!isoOrDate) return "";
  const d = new Date(isoOrDate);
  if (isNaN(d)) return "";
  return d.toISOString().slice(0, 10);
}

function stripCountryCode(phone) {
  if (!phone) return { code: "+254", digits: "" };
  for (const code of COUNTRY_CODES) {
    if (phone.startsWith(code)) return { code, digits: phone.slice(code.length) };
  }
  return { code: "+254", digits: phone };
}


// Mirrors the color-code thresholds printed on the vitals band itself
// (green/orange/red), so the dashboard status matches the device.
function getBPStatus(reading) {
  const s = reading?.bloodPressureSystolic;
  const d = reading?.bloodPressureDiastolic;
  if (!s || !d) return null;
  if (s >= 160 || d >= 110) return { label: "In need of intervention", tone: "urgent" };
  if (s >= 140 || d >= 90) return { label: "Warning", tone: "monitor" };
  return { label: "Normal", tone: "stable" };
}

// Mirrors mobile/src/components/VitalsChart.js's series switcher, adapted to
// recharts (ComposedChart, so a secondary Line can sit alongside the Area)
// instead of react-native-svg.
const CHART_SERIES = {
  bloodPressure: {
    label: "Blood Pressure",
    unit: "mmHg",
    color: "#E67E22",
    secondaryColor: "#C98A2E",
    dataKey: "sys",
    secondaryDataKey: "dia",
    seriesName: "Systolic",
    secondarySeriesName: "Diastolic",
    domain: [40, (max) => Math.max(max + 10, 160)],
  },
  heartRate: {
    label: "Heart Rate",
    unit: "bpm",
    color: "#ef6f6c",
    dataKey: "hr",
    seriesName: "Heart Rate",
    domain: [40, (max) => Math.max(max + 10, 120)],
  },
  bloodOxygen: {
    label: "Blood Oxygen",
    unit: "%",
    color: "#35b6ba",
    dataKey: "spo2",
    seriesName: "SpO2",
    domain: [80, 100],
  },
};

// Device-only alerts (heart rate, SpO2, temperature, stress) - pre-eclampsia
// signs from clinician-entered vitals are surfaced separately in the
// Clinical Vitals card, not mixed in here.
function buildAlerts(reading, mother) {
  const alerts = [];
  if (!reading) {
    alerts.push({ tone: "unmonitored", title: "No device connected", detail: "No health data has been recorded yet." });
    return alerts;
  }
  // Without this, a device that stopped hours ago still produces "No active
  // alerts - all vitals within current monitoring bands" off its last
  // reading, which reads as reassurance we have no basis for.
  if (isStale(reading)) {
    alerts.push({
      tone: "unmonitored",
      title: "Device not measuring",
      detail: "Last reading was " + formatAge(reading) + ". Vitals below are from that reading and may no longer reflect her condition.",
    });
    return alerts;
  }
  if (reading.bloodOxygen && reading.bloodOxygen < 95)
    alerts.push({ tone: "urgent", title: "Low oxygen saturation", detail: reading.bloodOxygen + "% SpO2 needs immediate confirmation." });
  if (reading.bodyTemperature && reading.bodyTemperature >= 38)
    alerts.push({ tone: "urgent", title: "Fever range temperature", detail: reading.bodyTemperature.toFixed(1) + "C may indicate infection." });
  if (reading.heartRate && reading.heartRate > 100)
    alerts.push({ tone: "monitor", title: "Tachycardia watch", detail: reading.heartRate + " bpm above target band." });
  if (reading.stressLevel && reading.stressLevel >= 65)
    alerts.push({ tone: "monitor", title: "Stress index elevated", detail: "Score " + reading.stressLevel + "/100. Consider rest and follow-up." });
  if (reading.alerts?.length) {
    reading.alerts.forEach((a) =>
      alerts.push({ tone: a.severity === "high" ? "urgent" : "monitor", title: a.type?.replace(/_/g," ") || "Device alert", detail: a.message || "Review reading." })
    );
  }
  if (!alerts.length)
    alerts.push({ tone: "stable", title: "No active alerts", detail: "All vitals within current monitoring bands." });
  return alerts;
}

function buildClinicalSummary(mother, reading, status, vitals) {
  if (!mother) return [];
  const week = mother.weekOfPregnancy;
  const trimester = week ? getTrimester(week).label : "Not recorded";
  const age = mother.age || calcAge(mother.dateOfBirth);
  const daysLeft = getDaysUntilDue(mother.dueDate);
  const dueDate = mother.dueDate
    ? new Date(mother.dueDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })
    : "Not recorded";
  const dueStatus = daysLeft === null
    ? "Not available"
    : daysLeft > 0
      ? `Due in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`
      : daysLeft < 0
        ? `Overdue by ${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? "" : "s"}`
        : "Due today";
  const recommendation = status === "urgent"
    ? "Confirm readings manually, support left lateral rest, repeat BP in 15 minutes, and escalate to an obstetric clinician."
    : status === "monitor"
      ? "Continue monitoring and recheck trending metrics at the next round."
      : status === "unmonitored"
        ? "Connect a monitoring device to begin wearable vitals tracking."
        : status === "stale"
          ? "The wearable has not reported recently, so these vitals may not be current. Check that the device is worn and charged before acting on them."
          : "Continue routine care and scheduled antenatal visits.";

  return [
    {
      heading: "Patient & pregnancy",
      entries: [
        ["Patient", mother.name || "Not recorded"],
        ["Age", age ? `${age} years` : "Not recorded"],
        ["Gestation", week ? `Week ${week}` : "Not recorded"],
        ["Trimester", trimester],
      ],
    },
    {
      heading: "Latest wearable vitals",
      entries: [
        ["Heart rate", reading?.heartRate != null ? `${reading.heartRate} bpm` : "Not available"],
        ["Blood oxygen", reading?.bloodOxygen != null ? `${reading.bloodOxygen}%` : "Not available"],
        ["Blood pressure", vitals?.systolicBP ? `${vitals.systolicBP}/${vitals.diastolicBP || "--"} mmHg` : "Not available"],
        ["Monitoring status", STATUS_LABELS[status] || "Unknown"],
      ],
    },
    {
      heading: "Pregnancy timeline",
      entries: [["Due date", dueDate], ["Timeline", dueStatus]],
    },
    {
      heading: "Suggested follow-up",
      entries: [["Next step", recommendation]],
    },
  ];
}

function formatClinicalSummary(sections) {
  return sections
    .map(({ heading, entries }) => `${heading}\n${entries.map(([label, value]) => `${label}: ${value}`).join("\n")}`)
    .join("\n\n");
}

/* Edit Modal */
function EditMotherModal({ mother, onClose, onSaved }) {
  const ph = stripCountryCode(mother.phoneNumber);
  const nk = stripCountryCode(mother.nextOfKinPhone);

  const [form, setForm] = useState({
    name:                  mother.name || "",
    nationalId:            mother.nationalId || "",
    dateOfBirth:           fmtDateInput(mother.dateOfBirth),
    maritalStatus:         mother.maritalStatus || "",
    educationLevel:        mother.educationLevel || "",
    countryCode:           ph.code,
    phoneDigits:           ph.digits,
    nhifNumber:            mother.nhifNumber || "",
    county:                mother.county || "",
    subCounty:             mother.subCounty || "",
    locationOfResidence:   mother.locationOfResidence || "",
    nearestHealthFacility: mother.nearestHealthFacility || "",
    nextOfKinName:         mother.nextOfKinName || "",
    nextOfKinCountryCode:  nk.code,
    nextOfKinPhoneDigits:  nk.digits,
    bloodType:             mother.bloodType || "",
    weekOfPregnancy:       mother.weekOfPregnancy ? String(mother.weekOfPregnancy) : "",
    dueDate:               fmtDateInput(mother.dueDate),
    deviceId:              mother.deviceId || "",
    prePregnancyBMI:       mother.riskFactors?.prePregnancyBMI ? String(mother.riskFactors.prePregnancyBMI) : "",
    riskFactors: RISK_FACTOR_FIELDS.reduce((acc, f) => {
      acc[f.key] = !!mother.riskFactors?.[f.key];
      return acc;
    }, {}),
  });
  const [saving, setSaving] = useState(false);
  const [err,    setErr]    = useState("");

  function update(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "county") next.subCounty = "";
      return next;
    });
  }

  function updateRiskFactor(key, value) {
    setForm((prev) => ({ ...prev, riskFactors: { ...prev.riskFactors, [key]: value } }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true); setErr("");
    try {
      const payload = {
        name:           form.name.trim(),
        nationalId:     form.nationalId.trim() || undefined,
        dateOfBirth:    form.dateOfBirth || undefined,
        age:            form.dateOfBirth ? calcAge(form.dateOfBirth) : mother.age,
        maritalStatus:  form.maritalStatus || undefined,
        educationLevel: form.educationLevel || undefined,
        phoneNumber:    form.phoneDigits ? form.countryCode + form.phoneDigits : undefined,
        nhifNumber:     form.nhifNumber.trim() || undefined,
        county:         form.county || undefined,
        subCounty:      form.subCounty.trim() || undefined,
        locationOfResidence:   form.locationOfResidence.trim() || undefined,
        nearestHealthFacility: form.nearestHealthFacility.trim() || undefined,
        nextOfKinName:  form.nextOfKinName.trim() || undefined,
        nextOfKinPhone: form.nextOfKinPhoneDigits ? form.nextOfKinCountryCode + form.nextOfKinPhoneDigits : undefined,
        bloodType:      form.bloodType || undefined,
        weekOfPregnancy:form.weekOfPregnancy ? Number(form.weekOfPregnancy) : undefined,
        dueDate:        form.dueDate || undefined,
        deviceId:       form.deviceId.trim() || undefined,
        riskFactors: {
          ...form.riskFactors,
          prePregnancyBMI: form.prePregnancyBMI ? Number(form.prePregnancyBMI) : undefined,
        },
      };
      console.log('[handleSave] form:', JSON.stringify(form));
      console.log('[handleSave] payload:', JSON.stringify(payload));
      const res = await updateMother(mother._id || mother.id, payload);
      console.log('[EditModal] save response status:', res.status, 'data:', res.data);
      onSaved();
    } catch (e2) {
      console.error('[EditModal] save error:', e2?.response?.status, e2?.response?.data, e2?.message);
      setErr(
        e2?.response?.data?.message ||
        (e2?.response?.status ? `Server error ${e2.response.status}` : e2?.message) ||
        "Save failed."
      );
    } finally {
      setSaving(false);
    }
  }

  const subCounties = COUNTY_SUBCOUNTIES[form.county] || [];

  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal">
        <div className="md-modal__head">
          <h2>Edit Mother Profile</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form className="md-modal__body" onSubmit={handleSave}>
          {err && <p className="md-modal__error">{err}</p>}

          <div className="md-edit-grid">
            <label className="md-edit-field">
              <span>Full Name</span>
              <input value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="Full name" />
            </label>
            <label className="md-edit-field">
              <span>National ID</span>
              <input value={form.nationalId} onChange={(e) => update("nationalId", e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="e.g. 12345678" />
            </label>
            <label className="md-edit-field">
              <span>Date of Birth</span>
              <input type="date" value={form.dateOfBirth} onChange={(e) => update("dateOfBirth", e.target.value)} />
            </label>
            <label className="md-edit-field">
              <span>Marital Status</span>
              <select value={form.maritalStatus} onChange={(e) => update("maritalStatus", e.target.value)}>
                <option value="">Select</option>
                {MARITAL_STATUSES.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="md-edit-field">
              <span>Education Level</span>
              <select value={form.educationLevel} onChange={(e) => update("educationLevel", e.target.value)}>
                <option value="">Select</option>
                {EDUCATION_LEVELS.map((ed) => <option key={ed} value={ed}>{ed}</option>)}
              </select>
            </label>
            <label className="md-edit-field">
              <span>Phone Number</span>
              <div className="md-edit-field__row">
                <select value={form.countryCode} onChange={(e) => update("countryCode", e.target.value)} className="md-edit-cc">
                  {COUNTRY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input value={form.phoneDigits} onChange={(e) => update("phoneDigits", e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="712345678" />
              </div>
            </label>
            <label className="md-edit-field">
              <span>NHIF Number</span>
              <input value={form.nhifNumber} onChange={(e) => update("nhifNumber", e.target.value)} placeholder="Optional" />
            </label>
            <label className="md-edit-field">
              <span>Blood Group</span>
              <select value={form.bloodType} onChange={(e) => update("bloodType", e.target.value)}>
                <option value="">Select</option>
                {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className="md-edit-field">
              <span>County</span>
              <select value={form.county} onChange={(e) => update("county", e.target.value)}>
                <option value="">Select county</option>
                {KENYA_COUNTIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="md-edit-field">
              <span>Sub-County</span>
              <select value={form.subCounty} onChange={(e) => update("subCounty", e.target.value)} disabled={!form.county}>
                <option value="">{form.county ? "Select sub-county" : "Select county first"}</option>
                {subCounties.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
              </select>
            </label>
            <label className="md-edit-field">
              <span>Location of Residence</span>
              <input type="text" value={form.locationOfResidence} onChange={(e) => update("locationOfResidence", e.target.value)} placeholder="e.g. Kitui Town, near the market" />
            </label>
            <label className="md-edit-field">
              <span>Nearest Health Facility</span>
              <input type="text" value={form.nearestHealthFacility} onChange={(e) => update("nearestHealthFacility", e.target.value)} placeholder="e.g. Kitui Health Centre" />
            </label>
            <label className="md-edit-field">
              <span>Next of Kin Name</span>
              <input value={form.nextOfKinName} onChange={(e) => update("nextOfKinName", e.target.value)} placeholder="Emergency contact" />
            </label>
            <label className="md-edit-field">
              <span>NOK Phone</span>
              <div className="md-edit-field__row">
                <select value={form.nextOfKinCountryCode} onChange={(e) => update("nextOfKinCountryCode", e.target.value)} className="md-edit-cc">
                  {COUNTRY_CODES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input value={form.nextOfKinPhoneDigits} onChange={(e) => update("nextOfKinPhoneDigits", e.target.value.replace(/\D/g,""))} inputMode="numeric" placeholder="712345678" />
              </div>
            </label>
            <label className="md-edit-field">
              <span>Gestational Week</span>
              <input type="number" min="1" max="42" value={form.weekOfPregnancy} onChange={(e) => update("weekOfPregnancy", e.target.value)} placeholder="1-42" />
            </label>
            <label className="md-edit-field">
              <span>Due Date</span>
              <input type="date" value={form.dueDate} onChange={(e) => update("dueDate", e.target.value)} />
            </label>
            <label className="md-edit-field md-edit-field--full">
              <span>Device ID</span>
              <input value={form.deviceId} onChange={(e) => update("deviceId", e.target.value)} placeholder="e.g. MTL-NS-3" />
            </label>
            <label className="md-edit-field">
              <span>Pre-pregnancy BMI</span>
              <input type="number" step="0.1" min="10" max="70" value={form.prePregnancyBMI} onChange={(e) => update("prePregnancyBMI", e.target.value)} placeholder="e.g. 24.5" />
            </label>
          </div>

          <p className="md-modal__section">Pre-eclampsia Risk Factors</p>
          <div className="md-risk-factor-grid">
            {RISK_FACTOR_FIELDS.map((f) => (
              <label key={f.key} className="md-checkbox-row">
                <input
                  type="checkbox"
                  checked={!!form.riskFactors[f.key]}
                  onChange={(e) => updateRiskFactor(f.key, e.target.checked)}
                />
                <span>{f.label}</span>
              </label>
            ))}
          </div>

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="md-modal__save" disabled={saving || !form.name.trim()}>
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* Add Lab Result Modal */
function AddLabVisitModal({ motherId, onClose, onSaved }) {
  const [visitDate, setVisitDate] = useState(fmtDateInput(new Date()));
  const [tests, setTests] = useState([{ name: "", result: "", normalRange: "", status: "pending" }]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  function updateTest(i, field, value) {
    setTests((prev) => prev.map((t, idx) => {
      if (idx !== i) return t;
      const next = { ...t, [field]: value };
      if (field === "name" || field === "result") {
        const suggestion = evaluateLabResult(next.name, next.result);
        if (suggestion) Object.assign(next, suggestion);
      }
      return next;
    }));
  }
  function addTestRow() {
    setTests((prev) => [...prev, { name: "", result: "", normalRange: "", status: "pending" }]);
  }
  function removeTestRow(i) {
    setTests((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSave(e) {
    e.preventDefault();
    setErr("");
    const cleanTests = tests
      .map((t) => ({ ...t, name: t.name.trim(), result: t.result.trim(), normalRange: t.normalRange.trim() }))
      .filter((t) => t.name && t.result);
    if (!cleanTests.length) {
      setErr("Add at least one test with a name and result.");
      return;
    }
    if (!notes.trim()) {
      setErr("A note is required before saving.");
      return;
    }

    setSaving(true);
    try {
      await createLabVisit({ mother: motherId, visitDate, tests: cleanTests, notes: notes.trim() });
      onSaved();
    } catch (e2) {
      setErr(e2?.response?.data?.message || "Failed to save lab visit.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal">
        <div className="md-modal__head">
          <h2>Add Lab Result</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form className="md-modal__body" onSubmit={handleSave}>
          {err && <p className="md-modal__error">{err}</p>}

          <label className="md-edit-field">
            <span>Visit Date</span>
            <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
          </label>

          <datalist id="labTestCatalog">
            {LAB_TEST_CATALOG.map((n) => <option key={n} value={n} />)}
          </datalist>

          <div className="md-lab-form-rows">
            {tests.map((t, i) => (
              <div key={i} className="md-lab-form-row">
                <input
                  className="md-lab-form-row__name"
                  list="labTestCatalog"
                  value={t.name}
                  onChange={(e) => updateTest(i, "name", e.target.value)}
                  placeholder="Test name"
                />
                <input
                  className="md-lab-form-row__result"
                  value={t.result}
                  onChange={(e) => updateTest(i, "result", e.target.value)}
                  placeholder="Result"
                />
                <input
                  className="md-lab-form-row__range"
                  value={t.normalRange}
                  onChange={(e) => updateTest(i, "normalRange", e.target.value)}
                  placeholder="Normal range"
                />
                <select
                  className="md-lab-form-row__status"
                  value={t.status}
                  onChange={(e) => updateTest(i, "status", e.target.value)}
                >
                  {LAB_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button
                  type="button"
                  className="md-lab-form-row__remove"
                  onClick={() => removeTestRow(i)}
                  disabled={tests.length === 1}
                  aria-label="Remove test"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>

          <button type="button" className="md-lab-form-add" onClick={addTestRow}>
            + Add another test
          </button>

          <p className="md-lab-form-hint">
            Normal range and status are suggested automatically from standard reference values for known tests - adjust them if needed.
          </p>

          <label className="md-edit-field md-edit-field--full">
            <span>Notes *</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clinical notes for this visit" required />
          </label>

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="md-modal__save" disabled={saving}>
              {saving ? "Saving..." : "Save Visit"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* Main page */
export default function MotherDetails() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const outletCtx = useOutletContext();
  const user = outletCtx?.user;
  const isSuperAdmin = user?.role === "super_admin";
  const canEditMother = user?.role === "admin" || user?.role === "super_admin";

  const [mother,    setMother]    = useState(null);
  const [reading,   setReading]   = useState(null);
  const [history,   setHistory]   = useState([]);
  const [vitalsSummary, setVitalsSummary] = useState("");
  const [summaryError, setSummaryError] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [labVisits, setLabVisits] = useState([]);
  const [visits,    setVisits]    = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [clinicians, setClinicians] = useState([]);
  const [location,  setLocation]  = useState(null);
  const [showMapModal, setShowMapModal] = useState(false);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState("");
  const [notifySt,  setNotifySt]  = useState("");
  const [editing,   setEditing]   = useState(false);
  const [addingLab, setAddingLab] = useState(false);
  const [showNewVisit,   setShowNewVisit]   = useState(false);
  const [isCreatingVisit, setIsCreatingVisit] = useState(false);
  const [newVisitError,  setNewVisitError]  = useState("");
  const [showNewRx,      setShowNewRx]      = useState(false);
  const [isCreatingRx,   setIsCreatingRx]   = useState(false);
  const [newRxError,     setNewRxError]     = useState("");
  const [activeSeries,   setActiveSeries]   = useState("bloodPressure");

  useEffect(() => {
    let mounted = true;
    async function load() {
      setVitalsSummary("");
      setSummaryError("");
      try {
        const [mRes, rRes, hRes, lRes, vRes, pRes, cRes, locRes] = await Promise.all([
          getMother(id),
          getLatestReading(id).catch(() => ({ data: null })),
          getReadings(id, { limit: 24 }).catch(() => ({ data: [] })),
          getLabVisits(id).catch(() => ({ data: [] })),
          getVisits(id).catch(() => ({ data: [] })),
          getPrescriptions(id).catch(() => ({ data: [] })),
          getClinicians().catch(() => ({ data: [] })),
          getMotherLocation(id).catch(() => ({ data: null })),
        ]);
        if (!mounted) return;
        setMother(mRes.data);
        setReading(rRes.data);
        setHistory((hRes.data || []).slice().reverse());
        setLabVisits(lRes.data || []);
        setVisits(vRes.data || []);
        setPrescriptions(pRes.data || []);
        setClinicians(cRes.data || []);
        setLocation(locRes.data);
      } catch (err) {
        if (mounted) setError(err?.response?.data?.message || "Unable to load mother profile.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, [id]);

  useEffect(() => {
    if (loading) return undefined;
    let mounted = true;
    setSummaryLoading(true);
    summarizeMotherVitals(id)
      .then((res) => { if (mounted) setVitalsSummary(res.data); })
      .catch((err) => {
        if (mounted) setSummaryError(err?.response?.data?.message || "AI summary is unavailable. Check that local Ollama is running.");
      })
      .finally(() => { if (mounted) setSummaryLoading(false); });
    return () => { mounted = false; };
  }, [id, loading]);

  // Keep the vitals cards (heart rate/SpO2/BP) fresh so a reading the
  // phone just posted shows up without a reload — this page otherwise only
  // fetched once on mount, unlike MotherDashboard.js/DoctorMotherView.js
  // which already poll their lab data the same way.
  useEffect(() => {
    const interval = setInterval(() => {
      getLatestReading(id).then((res) => setReading(res.data)).catch(() => {});
    }, 10000);
    return () => clearInterval(interval);
  }, [id]);

  async function handleCreatePrescription(payload) {
    setIsCreatingRx(true);
    setNewRxError("");
    try {
      const res = await createPrescription({ mother: id, ...payload });
      setPrescriptions((prev) => [{ ...res.data, prescribedBy: { name: user?.name } }, ...prev]);
      setShowNewRx(false);
    } catch (err) {
      setNewRxError(err?.response?.data?.message || "Unable to save prescription.");
    } finally {
      setIsCreatingRx(false);
    }
  }

  async function handleCreateVisit({ clinician, ...payload }) {
    setIsCreatingVisit(true);
    setNewVisitError("");
    try {
      const res = await createVisit({ mother: id, ...payload });
      setVisits((prev) => [res.data, ...prev]);
      if (clinician) {
        const assignedClinician = { name: clinician.name, phone: clinician.phone };
        const mRes = await updateMother(id, { assignedClinician });
        setMother(mRes.data);
      }
      setShowNewVisit(false);
    } catch (err) {
      setNewVisitError(err?.response?.data?.message || "Unable to create visit.");
    } finally {
      setIsCreatingVisit(false);
    }
  }

  const status = getStatus(reading);
  const summaryData = vitalsSummary?.data;
  const summaryWindow = summaryData?.from && summaryData?.to
    ? `${new Date(summaryData.from).toLocaleString()} to ${new Date(summaryData.to).toLocaleString()}`
    : null;
  // visits is sorted newest-first by the API - visits[0] is the latest visit's
  // clinician-entered vitals/labs/symptoms, which is what pre-eclampsia is
  // actually computed from (see backend/services/preeclampsia.js), not the
  // wearable reading - the device has no BP sensor.
  const latestVisit = visits[0];
  const preeclampsia = latestVisit?.preeclampsia || emptyPreeclampsiaAssessment();
  const alerts = useMemo(() => buildAlerts(reading, mother), [reading, mother]);
  // Straight-line distance to the closest listed facility from her last GPS
  // ping - not a substitute for the driving-directions link below, just a
  // quick "how far is she from care" read for staff triaging an alert.
  const nearestFacility = useMemo(
    () => (location ? findNearestFacility(location.lat, location.lng) : null),
    [location]
  );
  // GPS fixes are typically accurate to well under 100m; anything looser than
  // that came from the phone's network/cell-tower fallback (locationTracking.js
  // in the mobile app), which is what produces "wrong town" pings in areas
  // with sparse cell/WiFi coverage - worth flagging rather than presenting as
  // exact.
  const locationAccuracy = useMemo(() => {
    if (!location || location.accuracy == null) return null;
    const precise = location.accuracy <= 100;
    return {
      meters: location.accuracy,
      precise,
      label: precise ? "GPS-precise" : "Approximate (network-based)",
    };
  }, [location]);

  const chartData = useMemo(() =>
    history.map((r) => {
      const d = r.timestamp || r.createdAt;
      const t = d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "---";
      // null (not 0) for missing values, so a gap in one series doesn't draw
      // as a dip to zero on the chart.
      return {
        time: t,
        hr: r.heartRate || null,
        spo2: r.bloodOxygen || null,
        sys: r.bloodPressureSystolic || null,
        dia: r.bloodPressureDiastolic || null,
      };
    }),
    [history]
  );
  const bpStatus = useMemo(() => getBPStatus(reading), [reading]);
  const activeChartSeries = CHART_SERIES[activeSeries];

  async function handleNotify() {
    if (!id) return;
    setNotifySt("sending");
    try {
      const res = await notifyMother(id);
      setNotifySt("Sent to " + res.data.sent + " contact" + (res.data.sent !== 1 ? "s" : ""));
    } catch {
      setNotifySt("Failed to send");
    } finally {
      setTimeout(() => setNotifySt(""), 4000);
    }
  }

  async function handleSummarizeVitals() {
    if (summaryLoading) return;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const res = await summarizeMotherVitals(id);
      setVitalsSummary(res.data);
    } catch (err) {
      setSummaryError(err?.response?.data?.message || "AI summary is unavailable. Check that local Ollama is running.");
    } finally {
      setSummaryLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="md-loader">
        <div className="md-loader__spinner" />
        <p>Loading mother profile...</p>
      </div>
    );
  }

  if (error || !mother) {
    return (
      <div className="md-loader">
        <p style={{ color: "#C0392B" }}>{error || "Mother not found."}</p>
        <button className="md-back-btn" onClick={() => navigate("/dashboard/patients")}>
          Back to Mothers
        </button>
      </div>
    );
  }

  const initials   = getInitials(mother.name);
  const tri        = mother.weekOfPregnancy ? getTrimester(mother.weekOfPregnancy) : null;
  const daysLeft   = getDaysUntilDue(mother.dueDate);
  const age        = mother.age || calcAge(mother.dateOfBirth);
  const clinicalSummary = buildClinicalSummary(mother, reading, status, latestVisit?.vitals);
  const clinicalNote = formatClinicalSummary(clinicalSummary);
  const labVisitTarget = preeclampsia.classification !== "none" ? 11 : 8;
  // Multiple lab results logged on the same day count as one visit - only a
  // new calendar day moves the needle toward the recommended visit count.
  const completedVisits = new Set(
    labVisits.map((v) => new Date(v.visitDate).toISOString().slice(0, 10))
  ).size;
  const completedAncVisits = visits.filter((v) => v.status === "closed").length;

  const vitals = [
    {
      label: "Heart Rate",
      value: reading?.heartRate  ? reading.heartRate + " bpm"  : "---",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
        </svg>
      ),
      accent: "coral",
      state: reading?.heartRate > 100 ? "High" : reading?.heartRate ? "Normal" : null,
    },
    {
      label: "Blood Oxygen",
      value: reading?.bloodOxygen ? reading.bloodOxygen + " %" : "---",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>
        </svg>
      ),
      accent: "sky",
      state: reading?.bloodOxygen < 95 ? "Low" : reading?.bloodOxygen ? "Normal" : null,
    },
    {
      label: "Blood Pressure",
      // HealthReading stores these as two separate numbers - there is no single
      // `bloodPressure` field, so reading one always rendered "---/---".
      value: reading?.bloodPressureSystolic && reading?.bloodPressureDiastolic
        ? `${reading.bloodPressureSystolic}/${reading.bloodPressureDiastolic}`
        : "---/---",
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
        </svg>
      ),
      accent: "amber",
      state: (() => {
        const s = reading?.bloodPressureSystolic;
        const d = reading?.bloodPressureDiastolic;
        if (!s) return null;
        return s >= 140 || d >= 90 ? "High" : "Normal";
      })(),
    },
  ];

  return (
    <div className="md">
      {editing && canEditMother && (
        <EditMotherModal
          mother={mother}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            try {
              const fresh = await getMother(id);
              setMother(fresh.data);
            } catch { /* keep existing state if refetch fails */ }
          }}
        />
      )}

      {addingLab && isSuperAdmin && (
        <AddLabVisitModal
          motherId={id}
          onClose={() => setAddingLab(false)}
          onSaved={async () => {
            setAddingLab(false);
            try {
              const fresh = await getLabVisits(id);
              setLabVisits(fresh.data || []);
            } catch { /* keep existing state if refetch fails */ }
          }}
        />
      )}

      {showMapModal && location && (
        <LocationMapModal
          motherName={mother.name}
          location={location}
          nearestFacility={nearestFacility}
          onClose={() => setShowMapModal(false)}
        />
      )}

      <button className="md-back" onClick={() => navigate("/dashboard/patients")}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6"/>
        </svg>
        Back to Mothers
      </button>

      <div className="md-profile-header">
        <div className="md-avatar">{initials}</div>
        <div className="md-profile-info">
          <div className="md-profile-title">
            <h1>{mother.name}</h1>
            <span className={"md-status-badge md-status-badge--" + status}>{STATUS_LABELS[status]}</span>
            <span className={"md-risk-badge md-risk-badge--" + CLASSIFICATION_CSS[preeclampsia.classification]}>{CLASSIFICATION_LABELS[preeclampsia.classification]}</span>
          </div>
          <p className="md-profile-sub">
            {mother.weekOfPregnancy ? "Week " + mother.weekOfPregnancy : null}
            {mother.weekOfPregnancy && age ? " · " : null}
            {age ? "Age " + age : null}
            {(mother.weekOfPregnancy || age) && mother.county ? " · " : null}
            {mother.county}
            {mother.subCounty ? ", " + mother.subCounty : null}
          </p>
          {reading?.createdAt && (
            <p className="md-last-reading">
              Last reading {formatDistanceToNow(new Date(reading.createdAt || reading.timestamp), { addSuffix: true })}
            </p>
          )}
        </div>
        <div className="md-header-actions">
          {canEditMother && (
            <button
              className="md-edit-btn"
              onClick={() => setEditing(true)}
              type="button"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
              Edit Profile
            </button>
          )}
          <button
            className="md-notify-btn"
            onClick={handleNotify}
            disabled={notifySt === "sending"}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            {notifySt || "Notify Contacts"}
          </button>
        </div>
      </div>

      <div className="md-vitals">
        {vitals.map((v) => (
          <div key={v.label} className={"md-vital md-vital--" + v.accent}>
            <div className="md-vital__icon">{v.icon}</div>
            <div className="md-vital__body">
              <span className="md-vital__label">{v.label}</span>
              <span className="md-vital__value">{v.value}</span>
              {v.state && (
                <span className={"md-vital__state " + (v.state === "Normal" ? "good" : "warn")}>{v.state}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <section className="md-card md-ai-summary" aria-live="polite">
        <div className="md-card__head">
          <h2 className="md-card__title">Bracelet Vitals Summary</h2>
          <button
            type="button"
            className="md-ai-summary__button"
            onClick={handleSummarizeVitals}
            disabled={summaryLoading}
          >
            {summaryLoading ? "Summarizing..." : vitalsSummary ? "Refresh summary" : "Generate summary"}
          </button>
        </div>
        <p className="md-ai-summary__scope">
          Uses up to the latest 24 bracelet readings only. PE Risk Screening, visits, labs, and medications are separate. 
          {summaryData?.latestReadingAge?.isStale
            ? `Historical data: newest reading was recorded ${summaryData.latestReadingAge.label} ago${summaryData.to ? ` (${new Date(summaryData.to).toLocaleString()})` : ""}. It does not show her current condition. `
            : summaryWindow ? `Bracelet readings span ${summaryWindow}. ` : ""}
          Review aid only, not a diagnosis or emergency alert.
        </p>
        {summaryError ? (
          <p className="md-ai-summary__message md-ai-summary__message--error">{summaryError}</p>
        ) : vitalsSummary?.summary ? (
          <p className="md-ai-summary__message">{vitalsSummary.summary}</p>
        ) : (
          <p className="md-ai-summary__empty">{summaryLoading ? "Preparing a summary of bracelet vital readings..." : "A summary of bracelet vital readings and recorded alert patterns will appear here."}</p>
        )}
      </section>

      <div className="md-content">
        <div className="md-col-left">

          <div className="md-card">
            <h2 className="md-card__title">Demographics</h2>
            <div className="md-info-grid">
              <InfoRow label="Full Name"      value={mother.name} />
              <InfoRow label="National ID"    value={mother.nationalId || "---"} mono />
              <InfoRow label="Date of Birth"  value={mother.dateOfBirth ? new Date(mother.dateOfBirth).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" }) : "---"} />
              <InfoRow label="Age"            value={age ? age + " years" : "---"} />
              <InfoRow label="Marital Status" value={mother.maritalStatus || "---"} />
              <InfoRow label="Education Level" value={mother.educationLevel || "---"} />
              <InfoRow label="Phone"          value={mother.phoneNumber || "---"} mono />
              <InfoRow label="NHIF Number"    value={mother.nhifNumber || "---"} mono />
              <InfoRow label="Blood Group"    value={mother.bloodType || "---"} />
              <InfoRow label="County"         value={mother.county || "---"} />
              <InfoRow label="Sub-County"     value={mother.subCounty || "---"} />
              <InfoRow label="Location of Residence"   value={mother.locationOfResidence || "---"} />
              <InfoRow label="Nearest Health Facility" value={mother.nearestHealthFacility || "---"} />
            </div>
          </div>

          <div className="md-card">
            <h2 className="md-card__title">Pregnancy Details</h2>
            <div className="md-info-grid">
              <InfoRow label="Gestational Week" value={mother.weekOfPregnancy ? "Week " + mother.weekOfPregnancy : "---"} />
              <InfoRow label="Trimester"         value={tri ? tri.label + " (" + tri.weeks + ")" : "---"} />
              <InfoRow label="Due Date"          value={mother.dueDate ? new Date(mother.dueDate).toLocaleDateString("en-KE", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "---"} />
              <InfoRow label="Days Until Due"    value={daysLeft !== null ? (daysLeft > 0 ? daysLeft + " days" : daysLeft === 0 ? "Today" : "Overdue " + Math.abs(daysLeft) + " days") : "---"} />
            </div>
          </div>

          <div className="md-card">
            <h2 className="md-card__title">Emergency Contacts</h2>
            <div className="md-info-grid">
              <InfoRow label="Next of Kin"       value={mother.nextOfKinName || "---"} />
              <InfoRow label="NOK Phone"         value={mother.nextOfKinPhone || "---"} mono />
            </div>
          </div>

          <div className="md-card">
            <h2 className="md-card__title">Care Assignment</h2>
            <div className="md-info-grid">
              <InfoRow label="Assigned CHW"       value={mother.assignedCHW?.name || "Not assigned"} />
              <InfoRow label="CHW Phone"          value={mother.assignedCHW?.phone || "---"} mono />
              <InfoRow label="Assigned Doctor"    value={mother.assignedClinician?.name || "Not assigned"} />
              <InfoRow label="Doctor Phone"       value={mother.assignedClinician?.phone || "---"} mono />
              <InfoRow label="Device ID"      value={mother.deviceId || "No device"} mono />
              <InfoRow label="Registered"     value={mother.createdAt ? formatDistanceToNow(new Date(mother.createdAt), { addSuffix: true }) : "---"} />
            </div>
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Last Known Location</h2>
              {location && (
                <div className="md-card__head-badges">
                  {locationAccuracy && (
                    <span
                      className={"md-card__badge " + (locationAccuracy.precise ? "md-card__badge--synced" : "md-card__badge--pending")}
                      title={`Reported accuracy: within ${Math.round(locationAccuracy.meters)}m`}
                    >
                      {locationAccuracy.label}
                    </span>
                  )}
                  <span className="md-card__badge md-card__badge--synced">
                    {formatDistanceToNow(new Date(location.createdAt), { addSuffix: true })}
                  </span>
                </div>
              )}
            </div>
            {location ? (
              <>
                <div
                  className="md-map-thumb"
                  role="button"
                  tabIndex={0}
                  onClick={() => setShowMapModal(true)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setShowMapModal(true); }}
                  aria-label="Enlarge map"
                >
                  <iframe
                    title="Mother's last known location"
                    src={`https://www.google.com/maps?q=${location.lat},${location.lng}&z=14&output=embed`}
                    loading="lazy"
                  />
                  <span className="md-map-thumb__hint">Click to enlarge</span>
                </div>
                {locationAccuracy && !locationAccuracy.precise && (
                  <p className="md-nearest-facility md-location-accuracy-note">
                    This is an approximate, network-based location (accurate to roughly {Math.round(locationAccuracy.meters / 1000) || 1}km) -
                    the phone likely couldn&#39;t get a clear GPS/satellite fix. Treat the pin as a rough area, not an exact address.
                  </p>
                )}
                {nearestFacility && (
                  <p className="md-nearest-facility">
                    Nearest listed facility: <strong>{nearestFacility.name}</strong>
                    {" "}({nearestFacility.distanceKm.toFixed(1)} km away, straight-line)
                  </p>
                )}
                <a
                  className="md-map-directions-btn"
                  href={`https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Get driving directions
                </a>
              </>
            ) : (
              <p className="md-lab-empty">No location data yet. The mobile app hasn't sent a GPS ping.</p>
            )}
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Clinical Vitals (Latest Visit)</h2>
              <span className={"md-risk-badge md-risk-badge--" + CLASSIFICATION_CSS[preeclampsia.classification]}>
                {CLASSIFICATION_LABELS[preeclampsia.classification]}
              </span>
            </div>
            {latestVisit ? (
              <>
                <div className="md-info-grid">
                  <InfoRow label="Blood Pressure" value={latestVisit.vitals?.systolicBP ? `${latestVisit.vitals.systolicBP}/${latestVisit.vitals.diastolicBP || "--"} mmHg` : "---"} />
                  <InfoRow label="Weight" value={latestVisit.vitals?.weight ? `${latestVisit.vitals.weight} kg` : "---"} />
                  <InfoRow label="Fundal Height" value={latestVisit.vitals?.fundalHeight ? `${latestVisit.vitals.fundalHeight} cm` : "---"} />
                  <InfoRow label="Fetal Heart Rate" value={latestVisit.vitals?.fetalHeartRate ? `${latestVisit.vitals.fetalHeartRate} bpm` : "---"} />
                  <InfoRow label="Urine Output" value={latestVisit.vitals?.urineOutput24h ? `${latestVisit.vitals.urineOutput24h} mL/24h` : "---"} />
                  <InfoRow label="Recorded" value={latestVisit.visitDate ? new Date(latestVisit.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" }) : "---"} />
                </div>
                {(preeclampsia.severeFeatures.length > 0 || preeclampsia.diagnosticCriteria.length > 0) && (
                  <ul className="md-preeclampsia-flags">
                    {preeclampsia.severeFeatures.map((code) => (
                      <li key={code} className="md-preeclampsia-flags__item md-preeclampsia-flags__item--severe">
                        {SEVERE_FEATURE_LABELS[code] || code}
                      </li>
                    ))}
                    {preeclampsia.diagnosticCriteria.map((code) => (
                      <li key={code} className="md-preeclampsia-flags__item">
                        {DIAGNOSTIC_CRITERIA_LABELS[code] || code}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="md-lab-empty">No ANC visit recorded yet.</p>
            )}
          </div>

        </div>

        <div className="md-col-right">

          <div className="md-card md-card--chart">
            <div className="md-card__head">
              <h2 className="md-card__title">{activeChartSeries.label} History</h2>
              {bpStatus ? (
                <span className={"md-bp-status md-bp-status--" + bpStatus.tone}>
                  <span className="md-bp-status__dot" />
                  {bpStatus.label}
                </span>
              ) : (
                <span className="md-card__sub">No BP data yet</span>
              )}
            </div>

            <div className="md-chart-tabs">
              {Object.entries(CHART_SERIES).map(([key, sr]) => (
                <button
                  key={key}
                  type="button"
                  className={"md-chart-tab" + (activeSeries === key ? " md-chart-tab--active" : "")}
                  style={activeSeries === key ? { background: sr.color, borderColor: sr.color } : undefined}
                  onClick={() => setActiveSeries(key)}
                >
                  {sr.label}
                </button>
              ))}
            </div>

            <div className="md-chart-frame">
              {chartData.length === 0 ? (
                <div className="md-chart-empty">No readings recorded yet</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mdSeriesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%"  stopColor={activeChartSeries.color} stopOpacity={0.3}/>
                        <stop offset="95%" stopColor={activeChartSeries.color} stopOpacity={0.02}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#e8eef4" strokeDasharray="4 8"/>
                    <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 11 }}/>
                    <YAxis domain={activeChartSeries.domain} tickLine={false} axisLine={false} tick={{ fill: "#5e777a", fontSize: 11 }} allowDecimals={false}/>
                    <Tooltip
                      contentStyle={{ border: "1px solid #dde6ed", borderRadius: 8, fontSize: 13 }}
                      formatter={(v, name) => [v + " " + activeChartSeries.unit, name]}
                    />
                    <Area
                      type="monotone" dataKey={activeChartSeries.dataKey} name={activeChartSeries.seriesName}
                      stroke={activeChartSeries.color} strokeWidth={2.5} fill="url(#mdSeriesFill)"
                      dot={{ fill: activeChartSeries.color, r: 3, strokeWidth: 0 }} activeDot={{ r: 5 }}
                      connectNulls
                    />
                    {activeChartSeries.secondaryDataKey && (
                      <Line
                        type="monotone" dataKey={activeChartSeries.secondaryDataKey} name={activeChartSeries.secondarySeriesName}
                        stroke={activeChartSeries.secondaryColor} strokeWidth={2} strokeDasharray="4 3"
                        dot={false} activeDot={{ r: 4 }} connectNulls
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>

            {activeChartSeries.secondaryDataKey && (
              <div className="md-chart-legend">
                <span className="md-chart-legend__item">
                  <span className="md-chart-legend__swatch" style={{ background: activeChartSeries.color }} />
                  Systolic
                </span>
                <span className="md-chart-legend__item">
                  <span className="md-chart-legend__swatch" style={{ background: activeChartSeries.secondaryColor }} />
                  Diastolic
                </span>
              </div>
            )}
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Active Alerts</h2>
              <span className="md-card__sub">{alerts.length} item{alerts.length !== 1 ? "s" : ""}</span>
            </div>
            <div className="md-alerts">
              {alerts.map((a, i) => (
                <div key={i} className={"md-alert md-alert--" + a.tone}>
                  <div className="md-alert__dot"/>
                  <div>
                    <strong>{a.title}</strong>
                    <p>{a.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Laboratory Visits</h2>
              <div className="md-lab-head-actions">
                <span className={"md-card__badge " + (completedVisits > 0 ? "md-card__badge--synced" : "md-card__badge--pending")}>
                  {completedVisits > 0 ? completedVisits + " logged" : "Awaiting Lab Data"}
                </span>
                {isSuperAdmin && (
                  <button type="button" className="md-lab-add-btn" onClick={() => setAddingLab(true)}>
                    + Add Result
                  </button>
                )}
              </div>
            </div>

            {labVisits.length > 0 ? (
              <div className="md-lab-visits">
                {labVisits.map((v) => (
                  <div key={v._id} className="md-lab-visit">
                    <div className="md-lab-visit__date">
                      {new Date(v.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                    </div>
                    {v.tests.map((t, i) => (
                      <div key={i} className="md-lab-test-row">
                        <span className="md-lab-test-row__name">{t.name}</span>
                        <span className="md-lab-test-row__result">
                          {t.result}
                          {t.normalRange ? <span className="md-lab-test-row__range"> · ref {t.normalRange}</span> : null}
                        </span>
                        <span className={"md-lab-test-row__flag md-lab-test-row__flag--" + t.status}>{t.status}</span>
                      </div>
                    ))}
                    {v.notes && <p className="md-lab-visit__notes">{v.notes}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="md-lab-empty">No lab visits recorded yet. Results will appear here once tests are logged.</p>
            )}
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Clinical Summary</h2>
              <span className="md-card__badge md-card__badge--template">Template</span>
            </div>
            <div className="md-clinical-summary">
              {clinicalSummary.map((section) => (
                <section key={section.heading} className="md-clinical-summary__section">
                  <h3>{section.heading}</h3>
                  <dl>
                    {section.entries.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
            <div className="md-clinical-actions">
              <button className="md-copy-btn" onClick={() => navigator.clipboard?.writeText(clinicalNote)}>
                Copy to clipboard
              </button>
            </div>
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Prescriptions</h2>
              {canEditMother && (
                <button
                  type="button"
                  className="md-lab-add-btn"
                  onClick={() => { setNewRxError(""); setShowNewRx(true); }}
                >
                  + Prescribe
                </button>
              )}
            </div>

            {prescriptions.length > 0 ? (
              <div className="md-lab-visits">
                {prescriptions.map((p) => (
                  <div key={p._id || p.id} className="md-lab-visit">
                    <div className="md-lab-visit__date">
                      {new Date(p.date).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                      {p.prescribedBy?.name ? ` - ${p.prescribedBy.name}` : ""}
                    </div>
                    {p.drugs.map((d, i) => (
                      <div key={i} className="md-lab-test-row">
                        <span className="md-lab-test-row__name">{d.name}</span>
                        <span className="md-lab-test-row__result">
                          {d.dosage}
                          {d.quantity ? <span className="md-lab-test-row__range"> · {d.quantity}</span> : null}
                        </span>
                      </div>
                    ))}
                    {p.notes && <p className="md-lab-visit__notes">{p.notes}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="md-lab-empty">No medicines prescribed yet.</p>
            )}
          </div>

          <div className="md-card">
            <div className="md-card__head">
              <h2 className="md-card__title">Visit</h2>
              {canEditMother && (
                <button
                  type="button"
                  className="md-lab-add-btn"
                  onClick={() => { setNewVisitError(""); setShowNewVisit(true); }}
                >
                  + New Visit
                </button>
              )}
            </div>

            <div className="md-lab-stats">
              <div className="md-lab-stat">
                <span className="md-lab-stat__value">{labVisitTarget}</span>
                <span className="md-lab-stat__label">Recommended visits</span>
              </div>
              <div className="md-lab-stat">
                <span className={"md-lab-stat__value" + (completedAncVisits === 0 ? " md-lab-stat__value--muted" : "")}>
                  {completedAncVisits}
                </span>
                <span className="md-lab-stat__label">Completed</span>
              </div>
            </div>

            <p className="md-lab-basis">
              Based on <strong>{CLASSIFICATION_LABELS[preeclampsia.classification]}</strong> - {labVisitTarget} visits recommended across the pregnancy.
            </p>

            <div className="md-lab-dots">
              {Array.from({ length: labVisitTarget }).map((_, i) => (
                <span key={i} className={"md-lab-dot" + (i < completedAncVisits ? " md-lab-dot--done" : "")} title={"Visit " + (i + 1)} />
              ))}
            </div>

            {visits.length > 0 ? (
              <div className="md-visit-list">
                {visits.map((v) => (
                  <div key={v._id || v.id} className="md-visit-row">
                    <div>
                      <strong>{v.type} Visit #{v.visitNumber}</strong>
                      <span className="md-visit-row__date">
                        {new Date(v.visitDate).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}
                      </span>
                    </div>
                    <span className={"md-visit-status md-visit-status--" + v.status}>{v.status}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="md-lab-empty">No visits recorded yet. Start a visit to begin tracking this mother's care.</p>
            )}
          </div>

        </div>
      </div>

      {showNewVisit && canEditMother && (
        <NewVisitModal
          error={newVisitError}
          isSubmitting={isCreatingVisit}
          clinicians={clinicians}
          currentClinicianPhone={mother.assignedClinician?.phone}
          onClose={() => { setNewVisitError(""); setShowNewVisit(false); }}
          onSubmit={handleCreateVisit}
        />
      )}

      {showNewRx && canEditMother && (
        <NewPrescriptionModal
          error={newRxError}
          isSubmitting={isCreatingRx}
          onClose={() => { setNewRxError(""); setShowNewRx(false); }}
          onSubmit={handleCreatePrescription}
        />
      )}
    </div>
  );
}

/* Location Map Modal */
function LocationMapModal({ motherName, location, nearestFacility, onClose }) {
  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal md-modal--map">
        <div className="md-modal__head">
          <h2>{motherName}'s Last Known Location</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <iframe
          title="Mother's last known location, enlarged"
          className="md-map-modal__frame"
          src={`https://www.google.com/maps?q=${location.lat},${location.lng}&z=16&output=embed`}
        />
        {nearestFacility && (
          <p className="md-nearest-facility">
            Nearest listed facility: <strong>{nearestFacility.name}</strong>
            {" "}({nearestFacility.distanceKm.toFixed(1)} km away, straight-line)
          </p>
        )}
        <div className="md-map-modal__footer">
          <span>Updated {formatDistanceToNow(new Date(location.createdAt), { addSuffix: true })}</span>
          <a
            className="md-map-directions-btn"
            href={`https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open in Google Maps for directions
          </a>
        </div>
      </div>
    </div>
  );
}

/* New Visit Modal */
function NewVisitModal({ onClose, error, isSubmitting, onSubmit, clinicians = [], currentClinicianPhone }) {
  const [type, setType] = useState("ANC");
  const [visitDate, setVisitDate] = useState(fmtDateInput(new Date()));

  const deptDoctors = useMemo(
    () => clinicians.filter((c) => c.department === type && c.status === "Active"),
    [clinicians, type]
  );

  const [doctorPhone, setDoctorPhone] = useState(currentClinicianPhone || "");

  useEffect(() => {
    if (doctorPhone && !deptDoctors.some((c) => c.phone === doctorPhone)) {
      setDoctorPhone("");
    }
  }, [deptDoctors, doctorPhone]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    const clinician = deptDoctors.find((c) => c.phone === doctorPhone) || null;
    await onSubmit({ type, visitDate, clinician });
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

          <label className="md-edit-field md-edit-field--full">
            <span>Assign to Doctor</span>
            <select value={doctorPhone} onChange={(e) => setDoctorPhone(e.target.value)}>
              <option value="">Not assigned yet</option>
              {deptDoctors.map((c) => (
                <option key={c._id} value={c.phone}>{c.name} - {c.specialty}</option>
              ))}
            </select>
          </label>
          {deptDoctors.length === 0 && (
            <p className="md-lab-form-hint">No active doctors registered in the {type} department yet.</p>
          )}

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

function NewPrescriptionModal({ onClose, error, isSubmitting, onSubmit }) {
  const [drugs, setDrugs] = useState([{ name: "", dosage: "", quantity: "" }]);
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState("");

  function updateDrug(i, field, value) {
    setDrugs((prev) => prev.map((d, idx) => (idx === i ? { ...d, [field]: value } : d)));
  }
  function addDrugRow() {
    setDrugs((prev) => [...prev, { name: "", dosage: "", quantity: "" }]);
  }
  function removeDrugRow(i) {
    setDrugs((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError("");
    const cleanDrugs = drugs
      .map((d) => ({ ...d, name: d.name.trim(), dosage: d.dosage.trim(), quantity: d.quantity.trim() }))
      .filter((d) => d.name);
    if (!cleanDrugs.length) {
      setLocalError("Add at least one drug with a name.");
      return;
    }
    await onSubmit({ drugs: cleanDrugs, notes: notes.trim() });
  }

  return (
    <div className="md-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md-modal">
        <div className="md-modal__head">
          <h2>New Prescription</h2>
          <button className="md-modal__close" onClick={onClose} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form className="md-modal__body" onSubmit={handleSubmit}>
          {(localError || error) && <p className="md-modal__error">{localError || error}</p>}

          <div className="md-lab-form-rows">
            {drugs.map((d, i) => (
              <div key={i} className="md-rx-form-row">
                <input
                  value={d.name}
                  onChange={(e) => updateDrug(i, "name", e.target.value)}
                  placeholder="Drug name"
                />
                <input
                  value={d.dosage}
                  onChange={(e) => updateDrug(i, "dosage", e.target.value)}
                  placeholder="Dosage (e.g. 500mg twice daily)"
                />
                <input
                  value={d.quantity}
                  onChange={(e) => updateDrug(i, "quantity", e.target.value)}
                  placeholder="Quantity"
                />
                <button
                  type="button"
                  className="md-lab-form-row__remove"
                  onClick={() => removeDrugRow(i)}
                  disabled={drugs.length === 1}
                  aria-label="Remove drug"
                >
                  &times;
                </button>
              </div>
            ))}
          </div>

          <button type="button" className="md-lab-form-add" onClick={addDrugRow}>
            + Add another drug
          </button>

          <label className="md-edit-field md-edit-field--full">
            <span>Notes</span>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Instructions or clinical notes (optional)" />
          </label>

          <div className="md-modal__actions">
            <button type="button" className="md-modal__cancel" onClick={onClose} disabled={isSubmitting}>Cancel</button>
            <button type="submit" className="md-modal__save" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Prescription"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InfoRow({ label, value, mono }) {
  return (
    <div className="md-info-row">
      <span className="md-info-label">{label}</span>
      <span className={"md-info-value" + (mono ? " mono" : "")}>{value}</span>
    </div>
  );
}