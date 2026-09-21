import React, { useRef, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { login } from "../services/api";
import { clearAllCache } from "../services/cache";
import { loginHealthWorker } from "../services/api_healthworker";
import { loginMother } from "../services/api_mother";
import "./StaffLogin.css";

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

export default function StaffLogin() {
  const navigate = useNavigate();
  const [mode, setMode]                 = useState("staff"); // "staff" | "healthworker" | "mother"
  const [email, setEmail]               = useState("");
  const [password, setPassword]         = useState("");
  const [nationalId, setNationalId]     = useState("");
  const [countryCode, setCountryCode]   = useState("+254");
  const [phone, setPhone]               = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [error, setError]               = useState("");
  const [pulses, setPulses]             = useState([]);

  const ecgRef = useRef(null);
  const isIdMode = mode === "healthworker" || mode === "mother";

  const primaryValue   = mode === "staff" ? email : nationalId;
  const secondaryValue = mode === "staff" ? password : phone;

  const stripState = useMemo(() => {
    if (error) return "error";
    const filled = [primaryValue.trim(), secondaryValue.trim()].filter(Boolean).length;
    if (filled === 0) return "empty";
    if (filled === 1) return "partial";
    return "ready";
  }, [primaryValue, secondaryValue, error]);

  function switchMode(next) {
    if (next === mode) return;
    setMode(next);
    setError("");
  }

  function triggerPulse() {
    if (!ecgRef.current) return;
    const width = ecgRef.current.getBoundingClientRect().width;
    // Each pulse is independent - no lock, multiple can coexist
    setPulses(prev => [...prev, { id: Date.now() + Math.random(), to: width + 80 }]);
  }

  function removePulse(id) {
    setPulses(prev => prev.filter(p => p.id !== id));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!primaryValue.trim() || !secondaryValue.trim() || isLoading) return;
    setError("");
    setIsLoading(true);
    try {
      if (mode === "staff") {
        const response = await login(email.trim(), password);
        const { token, user } = response?.data || {};
        if (!token) throw new Error("Sign-in succeeded but no session token was returned.");
        clearAllCache();
        if (user?.role === "nurse") {
          // Same credential, different portal - nurses no longer land in the
          // general Staff Dashboard, regardless of which tab they signed in from.
          localStorage.setItem("mamatoto_nurse_token", token);
          navigate("/nurse/dashboard");
        } else {
          localStorage.setItem("mamatoto_link_token", token);
          navigate("/dashboard");
        }
      } else if (mode === "healthworker") {
        const digits = phone.trim().replace(/^0/, "");
        const response = await loginHealthWorker(nationalId.trim(), countryCode + digits);
        const { token, workerType } = response?.data || {};
        if (!token) throw new Error("Sign-in succeeded but no session token was returned.");
        if (workerType === "labScientist") {
          localStorage.setItem("mamatoto_labscientist_token", token);
          navigate("/lab/dashboard");
        } else if (workerType === "radiologist") {
          localStorage.setItem("mamatoto_radiologist_token", token);
          navigate("/radiologist/dashboard");
        } else if (workerType === "nurse") {
          localStorage.setItem("mamatoto_nurse_token", token);
          navigate("/nurse/dashboard");
        } else {
          localStorage.setItem("mamatoto_clinician_token", token);
          navigate("/doctor/dashboard");
        }
      } else {
        const digits = phone.trim().replace(/^0/, "");
        const response = await loginMother(nationalId.trim(), countryCode + digits);
        const token = response?.data?.token;
        if (!token) throw new Error("Sign-in succeeded but no session token was returned.");
        localStorage.setItem("mamatoto_mother_token", token);
        navigate("/mother/portal");
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        (mode === "staff"
          ? "We couldn't sign you in. Check your email and password."
          : "We couldn't sign you in. Check your ID number and phone number.")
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
            {/* Flat baseline - always visible */}
            <line className="sl-ecg__baseline" x1="0" y1="30" x2="100%" y2="30" />

            {/* Each pulse mounts fresh → its CSS animation starts immediately */}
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

      {/* Right panel - login form */}
      <div className="sl-right">
        <form
          className={`sl-card sl-card--${stripState}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <h2 className="sl-card__title">Sign in</h2>
          <p className="sl-card__subtitle">
            {mode === "staff"
              ? "Use the credentials issued by your facility coordinator."
              : mode === "healthworker"
              ? "Sign in with your National ID and phone number. We'll recognize whether you're a doctor or a lab scientist."
              : "Sign in with the National ID and phone number your health facility has on file."}
          </p>

          <div className="sl-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "staff"}
              className={"sl-tab" + (mode === "staff" ? " sl-tab--active" : "")}
              onClick={() => switchMode("staff")}
            >
              ADMIN
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "healthworker"}
              className={"sl-tab" + (mode === "healthworker" ? " sl-tab--active" : "")}
              onClick={() => switchMode("healthworker")}
            >
              HW
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "mother"}
              className={"sl-tab" + (mode === "mother" ? " sl-tab--active" : "")}
              onClick={() => switchMode("mother")}
            >
              Mother
            </button>
          </div>

          {mode === "staff" && (
            <>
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

              <label className="sl-field" htmlFor="password">
                <span className="sl-field__label">Password</span>
                <div className="sl-field__row">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); triggerPulse(); }}
                    disabled={isLoading}
                    placeholder="Enter your password"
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
            </>
          )}

          {isIdMode && (
            <>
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

              <label className="sl-field" htmlFor="idModePhone">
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
                    id="idModePhone"
                    name="idModePhone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); triggerPulse(); }}
                    disabled={isLoading}
                    placeholder="712 345 678"
                    maxLength={10}
                  />
                </div>
              </label>
            </>
          )}

          {error && <p className="sl-card__error" role="alert">{error}</p>}

          <button
            type="submit"
            className="sl-card__submit"
            disabled={isLoading || !primaryValue.trim() || !secondaryValue.trim()}
          >
            {isLoading ? "Signing in..." : "Sign in"}
          </button>

          <div className="sl-card__footer" style={mode === "healthworker" ? { flexDirection: "column", gap: 10 } : undefined}>
            {mode === "staff" && (
              <>
                <a className="sl-card__link" href="/help/password">Forgot password?</a>
                <span className="sl-card__sep">·</span>
                <Link to="/signup" className="sl-card__link">Create account</Link>
              </>
            )}
            {mode === "healthworker" && (
              <>
                <span>
                  New staff member?{" "}
                  <Link to="/signup" className="sl-card__link">Create account</Link>
                </span>
                <span className="sl-card__link sl-card__link--muted">
                  OTP verification is coming soon - for now this confirms your identity.
                </span>
              </>
            )}
            {mode === "mother" && (
              <span className="sl-card__link sl-card__link--muted">
                Not registered yet? Visit your health facility to get set up.
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
