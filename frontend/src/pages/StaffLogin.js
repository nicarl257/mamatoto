import React, { useRef, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { login } from "../services/api";
import { loginHealthWorker } from "../services/api_healthworker";
import "./StaffLogin.css";

export default function StaffLogin() {
  const navigate = useNavigate();
  const [mode, setMode]                 = useState("staff"); // "staff" | "healthworker"
  const [email, setEmail]               = useState("");
  const [password, setPassword]         = useState("");
  const [nationalId, setNationalId]     = useState("");
  const [phone, setPhone]               = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading]       = useState(false);
  const [error, setError]               = useState("");
  const [pulses, setPulses]             = useState([]);

  const ecgRef = useRef(null);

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
    // Each pulse is independent — no lock, multiple can coexist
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
        const token = response?.data?.token;
        if (!token) throw new Error("Sign-in succeeded but no session token was returned.");
        localStorage.setItem("mamatoto_link_token", token);
        navigate("/dashboard");
      } else {
        const digits = phone.trim().replace(/^0/, "");
        const response = await loginHealthWorker(nationalId.trim(), "+254" + digits);
        const { token, workerType } = response?.data || {};
        if (!token) throw new Error("Sign-in succeeded but no session token was returned.");
        if (workerType === "labScientist") {
          localStorage.setItem("mamatoto_labscientist_token", token);
          navigate("/lab/dashboard");
        } else {
          localStorage.setItem("mamatoto_clinician_token", token);
          navigate("/doctor/dashboard");
        }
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

      {/* ── Left panel — navy brand ── */}
      <div className="sl-left">
        <div className="sl-brand">
          <div className="sl-brand__mark">M</div>
          <h1 className="sl-brand__name">MamaToto Link</h1>
          <p className="sl-brand__sub">Maternal Monitoring</p>
          <p className="sl-brand__tagline">
            Catching risk early before it becomes an emergency.
          </p>
        </div>

        {/* ECG — one new pulse per keystroke, all travel simultaneously */}
        <div className="sl-ecg" ref={ecgRef} aria-hidden="true">
          <svg className="sl-ecg__svg" height="60">
            {/* Flat baseline — always visible */}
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

      {/* ── Right panel — login form ── */}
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
              : "Sign in with your National ID and phone number. We'll recognize whether you're a doctor or a lab scientist."}
          </p>

          <div className="sl-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "staff"}
              className={"sl-tab" + (mode === "staff" ? " sl-tab--active" : "")}
              onClick={() => switchMode("staff")}
            >
              Staff
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "healthworker"}
              className={"sl-tab" + (mode === "healthworker" ? " sl-tab--active" : "")}
              onClick={() => switchMode("healthworker")}
            >
              Health Worker
            </button>
          </div>

          {mode === "staff" ? (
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
          ) : (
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

              <label className="sl-field" htmlFor="healthWorkerPhone">
                <span className="sl-field__label">Phone number</span>
                <div className="sl-field__row">
                  <input
                    id="healthWorkerPhone"
                    name="healthWorkerPhone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); triggerPulse(); }}
                    disabled={isLoading}
                    placeholder="0718 827 638"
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
            {isLoading ? "Signing in…" : "Sign in"}
          </button>

          <div className="sl-card__footer">
            {mode === "staff" ? (
              <>
                <a className="sl-card__link" href="/help/password">Forgot password?</a>
                <span className="sl-card__sep">·</span>
                <Link to="/signup" className="sl-card__link">Create account</Link>
              </>
            ) : (
              <span className="sl-card__link sl-card__link--muted">
                OTP verification is coming soon — for now this confirms your identity.
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
