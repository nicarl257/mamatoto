import React, { useRef, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { register } from "../services/api";
import { KENYA_HOSPITALS } from "../data/kenyaHospitals";
import { STAFF_ROLES } from "../data/staffRoles";
import "./StaffLogin.css";

// Self-signup hospitals are the Level 6 and Level 5 referral hospitals.
const HOSPITAL_GROUPS = [
  { level: 6, label: "Level 6 · National Referral / Teaching" },
  { level: 5, label: "Level 5 · County Referral" },
].map((group) => ({ ...group, hospitals: KENYA_HOSPITALS.filter((h) => h.level === group.level) }));

// Mirrors COUNTRY_CODES in frontend/src/components/StaffDashboard.js - the
// phone is stored server-side as countryCode + digits.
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

export default function StaffSignup() {
  const [role, setRole]                 = useState("");
  const [hospitalName, setHospitalName] = useState("");
  const [details, setDetails]           = useState({});
  const [name, setName]                 = useState("");
  const [email, setEmail]               = useState("");
  const [nationalId, setNationalId]     = useState("");
  const [countryCode, setCountryCode]   = useState("+254");
  const [phoneDigits, setPhoneDigits]   = useState("");
  const [password, setPassword]         = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [error, setError]               = useState("");
  const [submitted, setSubmitted]       = useState(false);
  const [pulses, setPulses]             = useState([]);

  const ecgRef = useRef(null);

  const roleConfig = STAFF_ROLES.find((r) => r.value === role);
  const hospital = KENYA_HOSPITALS.find((h) => h.name === hospitalName);
  // Only roles that can sign in with email + password get a password; the rest
  // use National ID + phone on the HW tab, so a password would go unused.
  const needsPassword = !!roleConfig?.usesPassword;

  const isFormComplete =
    !!roleConfig &&
    roleConfig.details.every(({ key }) => details[key]) &&
    !!hospital &&
    name.trim() &&
    email.trim() &&
    nationalId.trim() &&
    phoneDigits.trim() &&
    (!needsPassword || (
      password.trim() &&
      confirmPassword.trim() &&
      password === confirmPassword &&
      password.length >= 6
    ));

  const stripState = useMemo(() => {
    if (error) return "error";
    const filled = [role, hospitalName, name.trim(), email.trim(), nationalId.trim(), phoneDigits.trim(), password.trim(), confirmPassword.trim()].filter(Boolean).length;
    if (filled === 0) return "empty";
    if (isFormComplete) return "ready";
    return "partial";
  }, [role, hospitalName, name, email, nationalId, phoneDigits, password, confirmPassword, isFormComplete, error]);

  function triggerPulse() {
    if (!ecgRef.current) return;
    const width = ecgRef.current.getBoundingClientRect().width;
    setPulses((prev) => [...prev, { id: Date.now() + Math.random(), to: width + 80 }]);
  }

  function removePulse(id) {
    setPulses((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (!roleConfig) {
      setError("Please select your role.");
      return;
    }
    if (!hospital) {
      setError("Please select your hospital.");
      return;
    }
    if (!name.trim() || !email.trim() || !nationalId.trim() || !phoneDigits.trim() || roleConfig.details.some(({ key }) => !details[key])) {
      setError("Please fill in all required fields.");
      return;
    }
    if (needsPassword) {
      if (!password.trim()) {
        setError("Please fill in all required fields.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    try {
      await register({
        role,
        name: name.trim(),
        email: email.trim(),
        ...(needsPassword ? { password } : {}),
        nationalId: nationalId.trim(),
        // HW sign-in strips a leading 0 before joining the country code, so it
        // has to be stored the same way or ID + phone would never match.
        phoneNumber: countryCode + phoneDigits.trim().replace(/^0/, ""),
        facility: { name: hospital.name, county: hospital.county, level: hospital.level },
        ...Object.fromEntries(roleConfig.details.map(({ key }) => [key, details[key]])),
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        "We couldn't create your account. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="staff-login">

      {/* Left panel - navy brand */}
      <div className="sl-left">
        <div className="sl-brand">
          <div className="sl-brand__mark">
            <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M 38 12 C 38 10, 42 10, 46 10 L 54 10 C 58 10, 62 10, 62 14
                   L 62 38 C 62 48, 54 54, 42 57 C 28 60, 16 60, 10 59
                   C 10 55, 10 47, 10 44 C 10 40, 12 38, 16 38 L 38 38 Z"
                fill="#4493f8"
              />
              <path
                d="M 44 60 C 56 57, 64 52, 64 42 L 64 38 C 64 38, 76 38, 84 38
                   C 88 38, 90 40, 90 44 L 90 56 C 90 60, 88 62, 84 62 L 62 62
                   C 62 62, 62 76, 62 84 C 62 88, 60 90, 56 90 L 44 90
                   C 40 90, 38 88, 38 84 L 38 64 C 39 63, 41 61, 44 60 Z"
                fill="#1f5fc4"
              />
            </svg>
          </div>
          <h1 className="sl-brand__name">MamaToto Link</h1>
          <p className="sl-brand__sub">Maternal Monitoring</p>
          <p className="sl-brand__tagline">
            Catching risk early before it becomes an emergency.
          </p>
        </div>

        {/* ECG - one new pulse per keystroke, all travel simultaneously */}
        <div className="sl-ecg" ref={ecgRef} aria-hidden="true">
          <svg className="sl-ecg__svg" height="60">
            <line className="sl-ecg__baseline" x1="0" y1="30" x2="100%" y2="30" />
            {pulses.map(({ id, to }) => (
              <g
                key={id}
                className="sl-ecg__pulse"
                style={{ "--pulse-to": `${to}px` }}
                onAnimationEnd={() => removePulse(id)}
              >
                <path
                  className="sl-ecg__qrs"
                  d="M0,30 L15,30 L20,26 L24,30 L26,33 L30,5 L34,54 L38,30 L44,23 L52,30 L68,30"
                />
              </g>
            ))}
          </svg>
        </div>

        <p className="sl-left__byline">MamaToto Link · Nandi County Health</p>
      </div>

      {/* Right panel - signup form */}
      <div className="sl-right">
        {submitted ? (
          <div className="sl-card sl-card--ready">
            <h2 className="sl-card__title">Request submitted</h2>
            <p className="sl-card__subtitle">
              An admin will review and approve your account before you can sign in.
              No need to submit again.{" "}
              {needsPassword
                ? "Once approved, sign in with your email and password, or with your National ID and phone number on the HW tab."
                : "Once approved, sign in on the HW tab with your National ID and phone number."}
            </p>
            <Link to="/login" className="sl-card__submit" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
              Back to sign in
            </Link>
          </div>
        ) : (
          <form
            className={`sl-card sl-card--${stripState}`}
            onSubmit={handleSubmit}
            noValidate
          >
            <h2 className="sl-card__title">Create account</h2>
            <p className="sl-card__subtitle">
              Register to join your hospital's care team. Your account will need admin approval before you can sign in.
            </p>

            <label className="sl-field" htmlFor="role">
              <span className="sl-field__label">Role</span>
              <select
                id="role"
                name="role"
                value={role}
                onChange={(e) => { setRole(e.target.value); setDetails({}); triggerPulse(); }}
                disabled={isLoading}
              >
                <option value="">Select your role</option>
                {STAFF_ROLES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>

            {roleConfig?.details.map(({ key, label, options }) => (
              <label className="sl-field" htmlFor={key} key={`${role}-${key}`}>
                <span className="sl-field__label">{label}</span>
                <select
                  id={key}
                  name={key}
                  value={details[key] || ""}
                  onChange={(e) => { setDetails((prev) => ({ ...prev, [key]: e.target.value })); triggerPulse(); }}
                  disabled={isLoading}
                >
                  <option value="">Select {label.toLowerCase()}</option>
                  {options.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
            ))}

            <label className="sl-field" htmlFor="hospital">
              <span className="sl-field__label">Hospital</span>
              <select
                id="hospital"
                name="hospital"
                value={hospitalName}
                onChange={(e) => { setHospitalName(e.target.value); triggerPulse(); }}
                disabled={isLoading}
              >
                <option value="">Select your hospital</option>
                {HOSPITAL_GROUPS.map(({ level, label, hospitals }) => (
                  <optgroup key={level} label={label}>
                    {hospitals.map((h) => <option key={h.name} value={h.name}>{h.name} · {h.county}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>

            <label className="sl-field" htmlFor="name">
              <span className="sl-field__label">Full name</span>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => { setName(e.target.value); triggerPulse(); }}
                disabled={isLoading}
                placeholder="Your full name"
              />
            </label>

            <label className="sl-field" htmlFor="email">
              <span className="sl-field__label">Work email</span>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); triggerPulse(); }}
                disabled={isLoading}
                placeholder="you@mamatotolink.org"
              />
            </label>

            <label className="sl-field" htmlFor="nationalId">
              <span className="sl-field__label">National ID number</span>
              <input
                id="nationalId"
                name="nationalId"
                type="text"
                value={nationalId}
                onChange={(e) => { setNationalId(e.target.value); triggerPulse(); }}
                disabled={isLoading}
                placeholder="27725393"
              />
            </label>

            <label className="sl-field" htmlFor="signupPhone">
              <span className="sl-field__label">Phone number</span>
              <div className="sl-field__phone-row">
                <select
                  className="sl-field__cc"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  disabled={isLoading}
                  aria-label="Country code"
                >
                  {COUNTRY_CODES.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select>
                <input
                  id="signupPhone"
                  name="signupPhone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={phoneDigits}
                  onChange={(e) => { setPhoneDigits(e.target.value.replace(/\D/g, "")); triggerPulse(); }}
                  disabled={isLoading}
                  placeholder="712 345 678"
                  maxLength={10}
                />
              </div>
            </label>

            {needsPassword && (
              <>
                <label className="sl-field" htmlFor="password">
                  <span className="sl-field__label">Password</span>
                  <div className="sl-field__row">
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); triggerPulse(); }}
                      disabled={isLoading}
                      placeholder="Create a password"
                    />
                    <button
                      type="button"
                      className="sl-field__toggle"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </label>

                <label className="sl-field" htmlFor="confirmPassword">
                  <span className="sl-field__label">Confirm password</span>
                  <div className="sl-field__row">
                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); triggerPulse(); }}
                      disabled={isLoading}
                      placeholder="Confirm your password"
                    />
                    <button
                      type="button"
                      className="sl-field__toggle"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    >
                      {showConfirmPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </label>
              </>
            )}

            {roleConfig && !needsPassword && (
              <p className="sl-card__subtitle" style={{ margin: 0 }}>
                No password needed - once approved you'll sign in on the HW tab with your National ID and phone number.
              </p>
            )}

            {error && <p className="sl-card__error" role="alert">{error}</p>}

            <button
              type="submit"
              className="sl-card__submit"
              disabled={isLoading || !isFormComplete}
            >
              {isLoading ? "Creating account..." : "Sign up"}
            </button>

            <div className="sl-card__footer">
              <span>Already have an account?</span>
              <Link to="/login" className="sl-card__link">Sign in</Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
