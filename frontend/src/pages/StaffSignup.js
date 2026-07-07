import React, { useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { register } from "../services/api";
import "./StaffSignup.css";

/**
 * Staff Signup — MamaToto Link
 *
 * Mirror of StaffLogin with additional fields:
 * - Name (full name of the Community Health Worker)
 * - Role selection (health_worker, supervisor, admin)
 *
 * Split-screen layout maintains visual consistency with login.
 * Form readiness strip indicates completion status as user fills fields.
 */

const STRIP_STATE = {
  EMPTY: "empty",
  PARTIAL: "partial",
  READY: "ready",
  ERROR: "error",
};

export default function StaffSignup() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState("health_worker");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const filledFields = [
    name.trim(),
    email.trim(),
    password.trim(),
    confirmPassword.trim(),
    role,
  ].filter(Boolean).length;

  const stripState = useMemo(() => {
    if (error) return STRIP_STATE.ERROR;
    if (filledFields === 0) return STRIP_STATE.EMPTY;
    if (filledFields < 5) return STRIP_STATE.PARTIAL;
    return STRIP_STATE.READY;
  }, [filledFields, error]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Validation
    if (!name.trim() || !email.trim() || !password.trim()) {
      setError("Please fill in all required fields");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError("Please enter a valid email address");
      return;
    }

    setIsLoading(true);
    try {
      const response = await register(name.trim(), email.trim(), password, role);
      const token = response?.data?.token;
      if (!token) {
        throw new Error("Registration succeeded but no session token was returned.");
      }
      localStorage.setItem("mamatoto_link_token", token);
      navigate("/dashboard");
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "We couldn't create your account. Please try again.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }

  const isFormComplete =
    name.trim() &&
    email.trim() &&
    password.trim() &&
    confirmPassword.trim() &&
    password === confirmPassword &&
    password.length >= 6;

  return (
    <div className="staff-signup">
      <div className="staff-signup__brand" aria-hidden="true">
        <div className="staff-signup__brand-content">
          <p className="staff-signup__wordmark">MamaToto Link</p>
          <p className="staff-signup__tagline">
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
        <p className="staff-signup__footer">
          A tool for Community Health Workers.
        </p>
      </div>

      <div className="staff-signup__panel">
        <form
          className={`signup-card signup-card--${stripState}`}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="signup-card__strip" aria-hidden="true" />

          <div className="signup-card__body">
            <h1 className="signup-card__title">Create Account</h1>
            <p className="signup-card__subtitle">
              Register as a Community Health Worker
            </p>

            <label className="field" htmlFor="name">
              <span className="field__label">Full Name</span>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isLoading}
                placeholder="Your full name"
              />
            </label>

            <label className="field" htmlFor="email">
              <span className="field__label">Work Email</span>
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

            <label className="field" htmlFor="role">
              <span className="field__label">Role</span>
              <select
                id="role"
                name="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                disabled={isLoading}
              >
                <option value="health_worker">Health Worker</option>
                <option value="supervisor">Supervisor</option>
                <option value="admin">Administrator</option>
              </select>
            </label>

            <label className="field" htmlFor="password">
              <span className="field__label">Password</span>
              <div className="field__input-row">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  placeholder="Create a password"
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

            <label className="field" htmlFor="confirmPassword">
              <span className="field__label">Confirm Password</span>
              <div className="field__input-row">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                  placeholder="Confirm your password"
                />
                <button
                  type="button"
                  className="field__toggle"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            {error && (
              <p className="signup-card__error" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="signup-card__submit"
              disabled={isLoading || !isFormComplete}
            >
              {isLoading ? "Creating account…" : "Sign Up"}
            </button>

            <p className="signup-card__footer-text">
              Already have an account?{" "}
              <Link to="/login" className="signup-card__link">
                Sign in
              </Link>
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
