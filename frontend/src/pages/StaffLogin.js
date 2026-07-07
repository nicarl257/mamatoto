import React, { useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { login } from "../services/api";
import "./StaffLogin.css";

/**
 * Staff Login — MamaToto Link
 *
 * Split-screen layout: brand identity (left, navy) / auth form (right, warm white).
 * The form card carries a vertical strip on its left edge that shifts color as
 * the CHW fills in the fields — the same visual language used later for risk-level
 * indication on patient forms, introduced here as a "form readiness" signal.
 *
 * `services/api.js`'s `login(email, password)` is an axios call — it resolves to a
 * full response object, so the token lives at `response.data.token`. On success we
 * store it as `mamatoto_link_token`, the exact key api.js's request interceptor reads.
 *
 * NOTE: the earlier draft of this screen labeled the field "Staff ID" per the design
 * brief, but the backend currently authenticates by email — there's no staffId→email
 * mapping on the server. Relabeled to "Work email" to match what actually works today.
 * If staff-ID login is wanted, that needs a backend change first.
 */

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

  const stripState = useMemo(() => {
    if (error) return STRIP_STATE.ERROR;
    const filledCount = [email.trim(), password.trim()].filter(Boolean).length;
    if (filledCount === 0) return STRIP_STATE.EMPTY;
    if (filledCount === 1) return STRIP_STATE.PARTIAL;
    return STRIP_STATE.READY;
  }, [email, password, error]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password.trim() || isLoading) return;

    setError("");
    setIsLoading(true);
    try {
      const response = await login(email.trim(), password);
      const token = response?.data?.token;
      if (!token) {
        throw new Error("Sign-in succeeded but no session token was returned.");
      }
      localStorage.setItem('mamatoto_link_token', token);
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

  return (
    <div className="staff-login">
      <div className="staff-login__brand" aria-hidden="true">
        <div className="staff-login__brand-content">
          <p className="staff-login__wordmark">MamaToto Link</p>
          <p className="staff-login__tagline">
            Catching risk early, in the field, before it becomes an emergency.
          </p>
          <div className="vitals-line" role="presentation">
            <svg viewBox="0 0 400 80" preserveAspectRatio="none">
              <path
                className="vitals-line__path"
                d="M0,40 L60,40 L80,40 L95,10 L110,70 L125,20 L140,40 L400,40"
                fill="none"
              />
            </svg>
          </div>
        </div>
        <p className="staff-login__footer">
          A tool for Community Health Workers.
        </p>
      </div>

      <div className="staff-login__panel">
        <form
          className={`login-card login-card--${stripState}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="login-card__strip" aria-hidden="true" />

          <div className="login-card__body">
            <h1 className="login-card__title">Sign in</h1>
            <p className="login-card__subtitle">
              Use the staff ID issued by your facility coordinator.
            </p>

            <label className="field" htmlFor="email">
              <span className="field__label">Work email</span>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
                  onChange={(e) => setPassword(e.target.value)}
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
              <p className="login-card__error" role="alert">
                {error}
              </p>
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