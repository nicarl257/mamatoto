import { useEffect, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { getCurrentUser, setPassword } from '../services/api';
import '../components/AppShell.css';
import './NurseShell.css';

function IconPatients() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconRiskScreening() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      <polyline points="7.5 12 10 12 11.5 9.5 13 14.5 14.5 12 16.5 12" />
    </svg>
  );
}

const NAV = [
  { to: '/nurse/dashboard', end: true, label: 'Mothers', icon: <IconPatients /> },
  { to: '/nurse/preeclampsia-risk', end: true, label: 'PE Risk Screening', icon: <IconRiskScreening /> },
];

function getInitials(name = '') {
  return name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

export default function NurseShell() {
  const navigate = useNavigate();
  const [nurse, setNurse] = useState(null);
  const [showSetPassword, setShowSetPassword] = useState(false);

  useEffect(() => {
    let mounted = true;
    getCurrentUser()
      .then((res) => { if (mounted) setNurse(res.data?.user || null); })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem('mamatoto_nurse_token');
          navigate('/login', { replace: true });
        }
      });
    return () => { mounted = false; };
  }, [navigate]);

  function handleLogout() {
    localStorage.removeItem('mamatoto_nurse_token');
    navigate('/login', { replace: true });
  }

  const initials = nurse?.name ? getInitials(nurse.name) : 'RN';

  return (
    <div className="shell">
      {/* Sidebar */}
      <aside className="shell__sidebar">
        <div className="shell__brand">
          <div className="shell__brand-mark">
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
          <div className="shell__brand-text">
            <strong>MamaToto Link</strong>
            <span>Nurse Portal</span>
          </div>
        </div>

        <nav className="shell__nav">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `shell__nav-item${isActive ? ' is-active' : ''}`}
            >
              <span className="shell__nav-icon">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Body */}
      <div className="shell__body">
        {/* Header */}
        <header className="shell__header">
          <div className="shell__header-left">
            <span className="shell__facility">{nurse?.facility?.name || 'Nurse Portal'}</span>
            <span className="shell__facility-sub">{nurse?.facility?.county || ''}</span>
          </div>

          <div className="shell__header-center" />

          <div className="shell__header-right">
            <div className="shell__user">
              <div className="shell__user-avatar">{initials}</div>
              <div className="shell__user-info">
                <strong>{nurse?.name || 'Nurse'}</strong>
                <span className="shell__role-badge">Nurse</span>
              </div>
            </div>

            <div className="shell__hdr-divider" />

            <button className="shell__logout-btn" type="button" onClick={handleLogout} title="Log out">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </header>

        {/* Password prompt - a self-signed-up nurse has no real password until
            she sets one; she can already use every page below without it (the
            HW tab that got her here doesn't check one either), this is purely
            so email + password sign-in works too, going forward. */}
        {nurse && nurse.hasPassword === false && (
          <div className="ns-password-banner">
            <span>You don't have a password set yet. Sign in still works with your National ID and phone number, but setting one also lets you sign in with your email.</span>
            <button type="button" onClick={() => setShowSetPassword(true)}>Set password</button>
          </div>
        )}

        {/* Page content */}
        <main className="shell__main">
          <Outlet context={{ nurse }} />
        </main>
      </div>

      {showSetPassword && (
        <SetPasswordModal
          onClose={() => setShowSetPassword(false)}
          onSaved={() => {
            setNurse((prev) => (prev ? { ...prev, hasPassword: true } : prev));
            setShowSetPassword(false);
          }}
        />
      )}
    </div>
  );
}

/* SetPasswordModal - reuses AppShell's .facility-* modal styles, which are
   already generic form-in-a-dialog CSS with nothing facility-specific about
   the class names themselves. */

function SetPasswordModal({ onClose, onSaved }) {
  const [password, setPasswordValue]   = useState('');
  const [confirmPassword, setConfirm]  = useState('');
  const [saving, setSaving]            = useState(false);
  const [error, setError]              = useState('');

  const isReady = password.length >= 6 && password === confirmPassword;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!isReady || saving) return;
    setSaving(true);
    setError('');
    try {
      await setPassword(password);
      onSaved();
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to set password.');
      setSaving(false);
    }
  }

  return (
    <div className="facility-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="facility-modal">
        <div className="facility-modal__head">
          <div>
            <h2>Set your password</h2>
            <p>Lets you sign in with your email afterwards - your National ID and phone number still work either way.</p>
          </div>
          <button type="button" className="facility-modal__close" onClick={onClose}>&#x2715;</button>
        </div>

        <form className="facility-modal__body" onSubmit={handleSubmit}>
          <label className="facility-field" htmlFor="newPassword">
            <span>Password</span>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPasswordValue(e.target.value)}
              placeholder="At least 6 characters"
              autoFocus
            />
          </label>
          <label className="facility-field" htmlFor="confirmNewPassword">
            <span>Confirm password</span>
            <input
              id="confirmNewPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Type it again"
            />
          </label>

          {confirmPassword && password !== confirmPassword && (
            <p className="facility-error" role="alert">Passwords do not match.</p>
          )}
          {error && <p className="facility-error" role="alert">{error}</p>}

          <div className="facility-modal__actions">
            <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="facility-save" disabled={saving || !isReady}>
              {saving ? 'Saving...' : 'Save password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
