import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createMother, getCHWs, getLatestReading, getMothers } from "../services/api";
import "./StaffDashboard.css";

/* ─── helpers ─── */
function getInitials(name = "") {
  return name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
}

function getStatus(reading) {
  if (!reading) return "unmonitored";
  if (reading.alerts?.some((a) => a.severity === "high")) return "urgent";
  if (reading.alerts?.length) return "monitor";
  if (reading.heartRate > 100 || reading.bloodOxygen < 95 || reading.bodyTemperature >= 38 || reading.stressLevel >= 65)
    return "urgent";
  return "stable";
}

const STATUS_LABELS = { unmonitored: "No Device Data", stable: "Stable", monitor: "Monitor", urgent: "Urgent" };
const RISK_MAP      = { unmonitored: "Unknown", stable: "Low", monitor: "Medium", urgent: "High" };
const PAGE_SIZE = 5;

/* ─── main registry component ─── */
export default function StaffDashboard() {
  const navigate = useNavigate();
  const [dbMothers, setDbMothers]       = useState([]);
  const [readings, setReadings]         = useState({});
  const [loading, setLoading]           = useState(true);
  const [loadError, setLoadError]       = useState("");
  const [search, setSearch]             = useState("");
  const [page, setPage]                 = useState(1);
  const [showAdd, setShowAdd]           = useState(false);
  const [isCreating, setIsCreating]     = useState(false);
  const [createError, setCreateError]   = useState("");

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res  = await getMothers();
        const all  = res.data || [];
        if (!mounted) return;
        setDbMothers(all);
        const pairs = await Promise.all(
          all.map(async (m) => {
            const id = m._id || m.id;
            try { const r = await getLatestReading(id); return [id, r.data]; }
            catch { return [id, null]; }
          })
        );
        if (mounted) setReadings(Object.fromEntries(pairs));
      } catch (err) {
        if (mounted) setLoadError(err?.response?.data?.message || "Failed to load mothers.");
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  const rows = useMemo(() =>
    dbMothers.map((m) => {
      const id      = m._id || m.id;
      const reading = readings[id];
      const status  = getStatus(reading);
      const lastTs  = reading?.createdAt || reading?.timestamp;
      return {
        id,
        name:       m.name || "Unnamed",
        initials:   getInitials(m.name),
        nationalId: m.nationalId || "---",
        week:       m.weekOfPregnancy,
        age:        m.age ?? "---",
        phone:      m.phoneNumber || "---",
        risk:       RISK_MAP[status],
        status,
        lastVisit:  lastTs ? new Date(lastTs).toISOString().split("T")[0] : "---",
      };
    }),
    [dbMothers, readings]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.nationalId.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged      = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => setPage(1), [search]);

  async function handleCreate(payload) {
    setIsCreating(true);
    setCreateError("");
    try {
      const res = await createMother(payload);
      const nm  = res.data;
      setDbMothers((prev) => [nm, ...prev]);
      setReadings((prev) => ({ ...prev, [nm._id || nm.id]: null }));
      setShowAdd(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || "Unable to register mother.");
    } finally {
      setIsCreating(false);
    }
  }

  if (loading) {
    return (
      <div className="sd-loader">
        <div className="sd-loader__spinner" />
        <p>Loading mothers registry...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="sd-loader">
        <p style={{ color: "#C0392B" }}>{loadError}</p>
        <button onClick={() => window.location.reload()}>Retry</button>
      </div>
    );
  }

  return (
    <div className="sd">
      {/* Header */}
      <div className="sd-header">
        <div>
          <h1>Mothers</h1>
          <p>{dbMothers.length} registered {dbMothers.length === 1 ? "mother" : "mothers"}</p>
        </div>
        <button
          className="sd-register-btn"
          type="button"
          onClick={() => { setCreateError(""); setShowAdd(true); }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="8.5" cy="7" r="4"/>
            <line x1="20" y1="8" x2="20" y2="14"/>
            <line x1="23" y1="11" x2="17" y2="11"/>
          </svg>
          Register New Mother
        </button>
      </div>

      {/* Search */}
      <div className="sd-search-bar">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
        </svg>
        <input
          type="text"
          className="sd-search-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or National ID"
        />
      </div>

      {/* Table */}
      <div className="sd-card">
        <div className="sd-table-wrap">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Full Name</th>
                <th>National ID</th>
                <th>Week</th>
                <th>Age</th>
                <th>Phone</th>
                <th>Risk Level</th>
                <th>Last Visit</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan="9" className="sd-empty">
                    {search ? "No mothers match your search." : "No mothers registered yet."}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr
                    key={row.id}
                    className="sd-row"
                    onClick={() => navigate("/dashboard/patients/" + row.id)}
                  >
                    <td>
                      <div className="sd-name-cell">
                        <span className="sd-avatar">{row.initials}</span>
                        {row.name}
                      </div>
                    </td>
                    <td className="sd-mono">{row.nationalId}</td>
                    <td>{row.week ? "Wk " + row.week : "---"}</td>
                    <td>{row.age}</td>
                    <td>{row.phone}</td>
                    <td>
                      <span className={"sd-risk sd-risk--" + row.risk.toLowerCase()}>{row.risk}</span>
                    </td>
                    <td>{row.lastVisit}</td>
                    <td>
                      <span className={"sd-status sd-status--" + row.status}>
                        {STATUS_LABELS[row.status]}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="sd-actions">
                        <button
                          className="sd-action-btn"
                          title="View profile"
                          onClick={() => navigate("/dashboard/patients/" + row.id)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                            <circle cx="12" cy="12" r="3"/>
                          </svg>
                        </button>
                        <button
                          className="sd-action-btn"
                          title="Edit"
                          onClick={() => {}}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="sd-pagination">
          <span>Page {page} of {totalPages} &middot; {filtered.length} results</span>
          <div className="sd-pagination__btns">
            <button
              className="sd-page-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6"/>
              </svg>
              Prev
            </button>
            <button
              className="sd-page-btn"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Register modal */}
      {showAdd && (
        <AddMotherModal
          error={createError}
          isSubmitting={isCreating}
          onClose={() => { setCreateError(""); setShowAdd(false); }}
          onSubmit={handleCreate}
        />
      )}
    </div>
  );
}

/* ════════════════ AddMotherModal (unchanged) ════════════════ */

const COUNTRY_CODES = [
  { code: "+254", label: "KE +254" },
  { code: "+256", label: "UG +256" },
  { code: "+255", label: "TZ +255" },
  { code: "+250", label: "RW +250" },
  { code: "+251", label: "ET +251" },
  { code: "+211", label: "SS +211" },
  { code: "+257", label: "BI +257" },
  { code: "+243", label: "CD +243" },
  { code: "+1",   label: "US +1"   },
  { code: "+44",  label: "GB +44"  },
];

const COUNTY_SUBCOUNTIES = {
  "Baringo":["Baringo Central","Baringo North","Baringo South","Eldama Ravine","Mogotio","Tiaty"],
  "Bomet":["Bomet Central","Bomet East","Chepalungu","Konoin","Sotik"],
  "Bungoma":["Bumula","Kabuchai","Kanduyi","Kimilili","Mt Elgon","Sirisia","Tongaren","Webuye East","Webuye West"],
  "Busia":["Budalangi","Butula","Funyula","Nambale","Teso North","Teso South"],
  "Elgeyo-Marakwet":["Keiyo North","Keiyo South","Marakwet East","Marakwet West"],
  "Embu":["Embu East","Embu North","Embu West","Manyatta","Mbeere North","Mbeere South","Runyenjes"],
  "Garissa":["Balambala","Dadaab","Fafi","Garissa Township","Hulugho","Ijara","Lagdera"],
  "Homa Bay":["Homabay Town","Kabondo Kasipul","Karachuonyo","Kasipul","Mbita","Ndhiwa","Rachuonyo North","Rachuonyo South","Suba North","Suba South"],
  "Isiolo":["Garbatulla","Isiolo","Merti"],
  "Kajiado":["Kajiado Central","Kajiado East","Kajiado North","Kajiado South","Loitokitok"],
  "Kakamega":["Butere","Ikolomani","Khwisero","Likuyani","Lugari","Lurambi","Malava","Matete","Mumias East","Mumias West","Navakholo","Shinyalu"],
  "Kericho":["Ainamoi","Belgut","Bureti","Kipkelion East","Kipkelion West","Soin/Sigowet"],
  "Kiambu":["Gatundu North","Gatundu South","Githunguri","Juja","Kabete","Kiambaa","Kiambu","Kikuyu","Lari","Limuru","Ruiru","Thika Town"],
  "Kilifi":["Ganze","Kaloleni","Kilifi North","Kilifi South","Magarini","Malindi","Rabai"],
  "Kirinyaga":["Gichugu","Kirinyaga Central","Mwea East","Mwea West","Ndia"],
  "Kisii":["Bobasi","Bomachoge Borabu","Bomachoge Chache","Bonchari","Kitutu Chache North","Kitutu Chache South","Nyaribari Chache","Nyaribari Masaba","South Mugirango","West Mugirango"],
  "Kisumu":["Kisumu Central","Kisumu East","Kisumu West","Muhoroni","Nyakach","Nyando","Seme"],
  "Kitui":["Kitui Central","Kitui East","Kitui Rural","Kitui South","Kitui West","Mwingi Central","Mwingi North","Mwingi West"],
  "Kwale":["Kinango","Lungalunga","Matuga","Msambweni"],
  "Laikipia":["Laikipia East","Laikipia North","Laikipia West","Nanyuki","Nyahururu"],
  "Lamu":["Lamu East","Lamu West"],
  "Machakos":["Kathiani","Machakos Town","Masinga","Matungulu","Mavoko","Mwala","Yatta"],
  "Makueni":["Kaiti","Kibwezi East","Kibwezi West","Kilome","Makueni","Mbooni"],
  "Mandera":["Banissa","Lafey","Mandera East","Mandera North","Mandera South","Mandera West"],
  "Marsabit":["Laisamis","Moyale","North Horr","Saku"],
  "Meru":["Buuri","Igembe Central","Igembe North","Igembe South","Imenti North","Imenti South","Tigania East","Tigania West"],
  "Migori":["Awendo","Kuria East","Kuria West","Mabera","Ntimaru","Nyatike","Rongo","Suna East","Suna West","Uriri"],
  "Mombasa":["Changamwe","Jomvu","Kisauni","Likoni","Mvita","Nyali"],
  "Murang'a":["Gatanga","Kahuro","Kandara","Kangema","Kigumo","Kiharu","Mathioya","Murang'a South"],
  "Nairobi":["Dagoretti North","Dagoretti South","Embakasi Central","Embakasi East","Embakasi North","Embakasi South","Embakasi West","Githurai","Highridge","Kabete","Kamukunji","Kasarani","Kibra","Lang'ata","Makadara","Mathare","Njiru","Roysambu","Ruaraka","Starehe","Westlands"],
  "Nakuru":["Bahati","Gilgil","Kuresoi North","Kuresoi South","Molo","Naivasha","Nakuru Town East","Nakuru Town West","Njoro","Rongai","Subukia"],
  "Nandi":["Aldai","Chesumei","Emgwen","Mosop","Nandi Hills","Tindiret"],
  "Narok":["Emurua Dikirr","Kilgoris","Narok East","Narok North","Narok South","Narok West"],
  "Nyamira":["Borabu","Manga","Masaba North","Nyamira North","Nyamira South"],
  "Nyandarua":["Kinangop","Kipipiri","Ndaragwa","Ol Kalou","Ol Joro Orok"],
  "Nyeri":["Kieni East","Kieni West","Mathira East","Mathira West","Mukurweini","Nyeri Town","Tetu"],
  "Samburu":["Samburu East","Samburu North","Samburu West"],
  "Siaya":["Alego Usonga","Bondo","Gem","Rarieda","Ugenya","Ugunja"],
  "Taita-Taveta":["Mwatate","Taveta","Voi","Wundanyi"],
  "Tana River":["Bura","Galole","Garsen"],
  "Tharaka-Nithi":["Chuka/Igambang'ombe","Maara","Tharaka North","Tharaka South"],
  "Trans Nzoia":["Cherangany","Endebess","Kiminini","Kwanza","Saboti"],
  "Turkana":["Loima","Turkana Central","Turkana East","Turkana North","Turkana South","Turkana West"],
  "Uasin Gishu":["Ainabkoi","Kapseret","Kesses","Moiben","Soy","Turbo"],
  "Vihiga":["Emuhaya","Hamisi","Luanda","Sabatia","Vihiga"],
  "Wajir":["Eldas","Tarbaj","Wajir East","Wajir North","Wajir South","Wajir West"],
  "West Pokot":["Kacheliba","Kapenguria","Pokot South","West Pokot"],
};

const KENYA_COUNTIES = Object.keys(COUNTY_SUBCOUNTIES).sort();
const BLOOD_GROUPS   = ["A+","A-","B+","B-","AB+","AB-","O+","O-"];

function AddMotherModal({ onClose, error, isSubmitting, onSubmit }) {
  const [form, setForm] = useState({
    name:"", nationalId:"", dateOfBirth:"",
    countryCode:"+254", phoneDigits:"", nhifNumber:"",
    county:"", subCounty:"",
    nextOfKinName:"", nextOfKinCountryCode:"+254", nextOfKinPhoneDigits:"",
    bloodType:"", weekOfPregnancy:"", dueDate:"", deviceSuffix:"",
  });
  const [showErrors, setShowErrors] = useState(false);
  const [chws, setChws]             = useState([]);
  const [selectedCHW, setSelectedCHW] = useState(null);
  const [chwLoading, setChwLoading] = useState(false);

  useEffect(() => {
    if (!form.subCounty) { setChws([]); setSelectedCHW(null); return; }
    setChwLoading(true);
    getCHWs({ subCounty: form.subCounty })
      .then((res) => setChws(res.data))
      .catch(() => setChws([]))
      .finally(() => setChwLoading(false));
  }, [form.subCounty]);

  function update(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "county") { next.subCounty = ""; setSelectedCHW(null); }
      return next;
    });
  }

  function calcAge(dob) {
    if (!dob) return null;
    return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  }

  const isReady =
    form.name.trim() && form.nationalId.trim() && form.dateOfBirth &&
    form.phoneDigits.trim() && form.county && form.subCounty.trim() &&
    form.nextOfKinName.trim() && form.nextOfKinPhoneDigits.trim() &&
    form.bloodType &&
    Number(form.weekOfPregnancy) >= 1 && Number(form.weekOfPregnancy) <= 42 &&
    form.dueDate && form.deviceSuffix.trim();

  const fe = showErrors ? {
    name:           !form.name.trim(),
    nationalId:     !form.nationalId.trim(),
    dateOfBirth:    !form.dateOfBirth,
    phoneDigits:    !form.phoneDigits.trim(),
    county:         !form.county,
    subCounty:      !form.subCounty.trim(),
    nextOfKinName:  !form.nextOfKinName.trim(),
    nextOfKinPhone: !form.nextOfKinPhoneDigits.trim(),
    bloodType:      !form.bloodType,
    weekOfPregnancy:!(Number(form.weekOfPregnancy) >= 1 && Number(form.weekOfPregnancy) <= 42),
    dueDate:        !form.dueDate,
    deviceSuffix:   !form.deviceSuffix.trim(),
  } : {};

  function err(f) { return fe[f] ? " reg-field--error" : ""; }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({
      name:           form.name.trim(),
      nationalId:     form.nationalId.trim(),
      dateOfBirth:    form.dateOfBirth || undefined,
      age:            calcAge(form.dateOfBirth),
      phoneNumber:    form.phoneDigits ? form.countryCode + form.phoneDigits : "",
      nhifNumber:     form.nhifNumber.trim() || undefined,
      county:         form.county || undefined,
      subCounty:      form.subCounty.trim() || undefined,
      nextOfKinName:  form.nextOfKinName.trim() || undefined,
      nextOfKinPhone: form.nextOfKinPhoneDigits ? form.nextOfKinCountryCode + form.nextOfKinPhoneDigits : undefined,
      bloodType:      form.bloodType || undefined,
      weekOfPregnancy:Number(form.weekOfPregnancy),
      dueDate:        form.dueDate || undefined,
      deviceId:       form.deviceSuffix ? "MTL-" + form.deviceSuffix.toUpperCase() : "",
      assignedCHW:    selectedCHW ? { name: selectedCHW.name, phone: selectedCHW.phone } : undefined,
    });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">Register New Mother</h2>
            <p className="reg-modal__sub">Capture demographics and clinical baseline.</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>&#x2715;</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={"reg-field" + err("name")}>
              <span>Full Name <em>*</em></span>
              <input type="text" value={form.name} onChange={(e) => update("name", e.target.value)} placeholder="e.g. Amina Ochieng" />
            </label>
            <label className={"reg-field" + err("nationalId")}>
              <span>National ID Number <em>*</em></span>
              <input type="text" inputMode="numeric" value={form.nationalId} onChange={(e) => update("nationalId", e.target.value.replace(/\D/g,""))} placeholder="e.g. 12345678" />
            </label>
            <label className={"reg-field" + err("dateOfBirth")}>
              <span>Date of Birth <em>*</em></span>
              <input type="date" value={form.dateOfBirth} onChange={(e) => update("dateOfBirth", e.target.value)} />
            </label>
            <label className={"reg-field" + err("phoneDigits")}>
              <span>Phone Number <em>*</em></span>
              <div className="reg-prefixed">
                <select className="reg-country-select" value={form.countryCode} onChange={(e) => update("countryCode", e.target.value)}>
                  {COUNTRY_CODES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
                <input type="tel" inputMode="numeric" value={form.phoneDigits} onChange={(e) => update("phoneDigits", e.target.value.replace(/\D/g,""))} placeholder="712 345 678" />
              </div>
            </label>
            <label className="reg-field">
              <span>NHIF Number <span className="reg-optional">(optional)</span></span>
              <input type="text" value={form.nhifNumber} onChange={(e) => update("nhifNumber", e.target.value)} />
            </label>
            <label className={"reg-field" + err("county")}>
              <span>County <em>*</em></span>
              <select value={form.county} onChange={(e) => update("county", e.target.value)}>
                <option value="">Select county</option>
                {KENYA_COUNTIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className={"reg-field" + err("subCounty")}>
              <span>Sub-County <em>*</em></span>
              <select value={form.subCounty} onChange={(e) => update("subCounty", e.target.value)} disabled={!form.county}>
                <option value="">{form.county ? "Select sub-county" : "Select county first"}</option>
                {(COUNTY_SUBCOUNTIES[form.county] || []).map((sc) => <option key={sc} value={sc}>{sc}</option>)}
              </select>
            </label>
            {form.subCounty && (
              <div className="reg-field reg-chw-section">
                <span>Assign Community Health Worker <span className="reg-optional">(optional)</span></span>
                {chwLoading && <p className="reg-chw-hint">Loading CHWs in {form.subCounty}...</p>}
                {!chwLoading && chws.length === 0 && <p className="reg-chw-hint">No CHWs registered for {form.subCounty} yet.</p>}
                {!chwLoading && chws.length > 0 && (
                  <div className="reg-chw-list">
                    {chws.map((chw) => (
                      <button key={chw._id} type="button"
                        className={"reg-chw-card" + (selectedCHW?._id === chw._id ? " reg-chw-card--selected" : "")}
                        onClick={() => setSelectedCHW(selectedCHW?._id === chw._id ? null : chw)}>
                        <strong>{chw.name}</strong>
                        <span>{chw.phone}</span>
                        {selectedCHW?._id === chw._id && <span className="reg-chw-badge">Assigned</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <label className={"reg-field" + err("nextOfKinName")}>
              <span>Next of Kin Name <em>*</em></span>
              <input type="text" value={form.nextOfKinName} onChange={(e) => update("nextOfKinName", e.target.value)} />
            </label>
            <label className={"reg-field" + err("nextOfKinPhone")}>
              <span>Next of Kin Phone <em>*</em></span>
              <div className="reg-prefixed">
                <select className="reg-country-select" value={form.nextOfKinCountryCode} onChange={(e) => update("nextOfKinCountryCode", e.target.value)}>
                  {COUNTRY_CODES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
                <input type="tel" inputMode="numeric" value={form.nextOfKinPhoneDigits} onChange={(e) => update("nextOfKinPhoneDigits", e.target.value.replace(/\D/g,""))} placeholder="712 345 678" />
              </div>
            </label>
            <label className={"reg-field" + err("bloodType")}>
              <span>Blood Group <em>*</em></span>
              <select value={form.bloodType} onChange={(e) => update("bloodType", e.target.value)}>
                <option value="">Select</option>
                {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className={"reg-field" + err("weekOfPregnancy")}>
              <span>Week of Pregnancy <em>*</em></span>
              <input type="number" min="1" max="42" value={form.weekOfPregnancy} onChange={(e) => update("weekOfPregnancy", e.target.value)} placeholder="e.g. 22" />
            </label>
            <label className={"reg-field" + err("dueDate")}>
              <span>Expected Delivery Date <em>*</em></span>
              <input type="date" value={form.dueDate} onChange={(e) => update("dueDate", e.target.value)} />
            </label>
            <label className={"reg-field" + err("deviceSuffix")}>
              <span>Device ID <em>*</em></span>
              <div className="reg-prefixed">
                <span className="reg-prefix">MTL-</span>
                <input type="text" value={form.deviceSuffix} onChange={(e) => update("deviceSuffix", e.target.value)} placeholder="NS-3" />
              </div>
            </label>
          </div>
          {showErrors && !isReady && <p className="reg-error" role="alert">Please fill in all required fields highlighted in red.</p>}
          {error && <p className="reg-error" role="alert">{error}</p>}
          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Mother"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
