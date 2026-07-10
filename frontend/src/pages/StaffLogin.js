import React, { useState, useMemo, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { login } from "../services/api";
import "./StaffLogin.css";

const STRIP_STATE = {
  EMPTY: "empty",
  PARTIAL: "partial",
  READY: "ready",
  ERROR: "error",
};

export default function StaffLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const typingTimer = useRef(null);

  const stripState = useMemo(() => {
    if (error) return STRIP_STATE.ERROR;
    const filledCount = [email.trim(), password.trim()].filter(Boolean).length;
    if (filledCount === 0) return STRIP_STATE.EMPTY;
    if (filledCount === 1) return STRIP_STATE.PARTIAL;
    return STRIP_STATE.READY;
  }, [email, password, error]);

  function handleTyping() {
    setIsTyping(true);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setIsTyping(false), 800);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password.trim() || isLoading) return;
    setError("");
    setIsLoading(true);
    try {
      const response = await login(email.trim(), password);
      const token = response?.data?.token;
      if (!token) throw new Error("Sign-in succeeded but no session token was returned.");
      localStorage.setItem("mamatoto_link_token", token);
      navigate("/dashboard");
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "We couldn't sign you in. Check your email and password.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  const ecgClass = `vitals-line${isTyping ? ` vitals-line--active vitals-line--${stripState}` : ""}`;

  return (
    <div className="staff-login">
      {/* Full-screen ECG stage */}
      <div className="ecg-stage" aria-hidden="true">
        <div className="ecg-stage__glow" />
        <div className={ecgClass}>
          {/* Flat line — idle state */}
          <svg className="vitals-line__flat" viewBox="0 0 400 80" preserveAspectRatio="none">
            <line x1="0" y1="40" x2="400" y2="40" className="vitals-line__path" />
          </svg>
          {/* QRS scrolling track — active state */}
          <div className="vitals-line__track">
            {[0, 1].map((i) => (
              <svg key={i} className="vitals-line__svg" viewBox="0 0 400 80" preserveAspectRatio="none">
                <path
                  className="vitals-line__path"
                  d="M0,40 L140,40 L149,33 L155,54 L167,3 L177,57 L187,20 L195,50 L203,34 L210,40 L400,40"
                  fill="none"
                />
              </svg>
            ))}
          </div>
        </div>
      </div>

      {/* Content overlay */}
      <div className="staff-login__content">
        <div className="staff-login__brand">
          <div className="staff-login__brand-main">
            <p className="staff-login__wordmark">MamaToto Link</p>
            <p className="staff-login__tagline">
              Catching risk early, in the field, before it becomes an emergency.
            </p>
          </div>
          <p className="staff-login__byline">A tool for Community Health Workers.</p>
        </div>

        <form
          className={`login-card login-card--${stripState}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="login-card__body">
            <h1 className="login-card__title">Sign in</h1>
            <p className="login-card__subtitle">
              Use the credentials issued by your facility coordinator.
            </p>

            <label className="field" htmlFor="email">
              <span className="field__label">Work email</span>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); handleTyping(); }}
                disabled={isLoading}
                placeholder="you@mamatotolink.org"
              />
            </label>

            <label className="field" htmlFor="password">
              <span className="field__label">Password</span>
              <div className="field__input-row">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); handleTyping(); }}
                  disabled={isLoading}
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="field__toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            {error && (
              <p className="login-card__error" role="alert">{error}</p>
            )}

            <button
              type="submit"
              className="login-card__submit"
              disabled={isLoading || !email.trim() || !password.trim()}
            >
              {isLoading ? "Signing in…" : "Sign in"}
            </button>

            <div className="login-card__footer">
              <a className="login-card__help" href="/help/password">
                Forgot your password?
              </a>
              <span className="login-card__separator">•</span>
              <Link to="/signup" className="login-card__signup">
                Create account
              </Link>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
