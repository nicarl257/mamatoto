import React, { useRef, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { register } from "../services/api";
import "./StaffLogin.css";

// Mirrors COUNTRY_CODES in frontend/src/components/StaffDashboard.js — the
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

  const isFormComplete =
    name.trim() &&
    email.trim() &&
    nationalId.trim() &&
    phoneDigits.trim() &&
    password.trim() &&
    confirmPassword.trim() &&
    password === confirmPassword &&
    password.length >= 6;

  const stripState = useMemo(() => {
    if (error) return "error";
    const filled = [name.trim(), email.trim(), nationalId.trim(), phoneDigits.trim(), password.trim(), confirmPassword.trim()].filter(Boolean).length;
    if (filled === 0) return "empty";
    if (isFormComplete) return "ready";
    return "partial";
  }, [name, email, nationalId, phoneDigits, password, confirmPassword, isFormComplete, error]);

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

    if (!name.trim() || !email.trim() || !nationalId.trim() || !phoneDigits.trim() || !password.trim()) {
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setIsLoading(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        nationalId: nationalId.trim(),
        phoneNumber: countryCode + phoneDigits.trim(),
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

      {/* ── Left panel — navy brand ── */}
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

        {/* ECG — one new pulse per keystroke, all travel simultaneously */}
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

      {/* ── Right panel — signup form ── */}
      <div className="sl-right">
        {submitted ? (
          <div className="sl-card sl-card--ready">
            <h2 className="sl-card__title">Request submitted</h2>
            <p className="sl-card__subtitle">
              An admin will review and approve your account before you can sign in.
              You'll be notified once it's ready — no need to submit again.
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
              Register as a nurse to join your facility's care team. Your account will need admin approval before you can sign in.
            </p>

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

            {error && <p className="sl-card__error" role="alert">{error}</p>}

            <button
              type="submit"
              className="sl-card__submit"
              disabled={isLoading || !isFormComplete}
            >
              {isLoading ? "Creating account…" : "Sign up"}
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
