import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { getCurrentUser } from '../services/api';
import './AppShell.css';

function IconDashboard() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
    </svg>
  );
}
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
function IconCHW() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}
function IconLab() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v11l-5 5h16l-5-5V3" />
    </svg>
  );
}
function IconBilling() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </svg>
  );
}
function IconReferrals() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}
function IconSettings() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
function IconBell() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

const NAV = [
  { to: '/dashboard',                  end: true, label: 'Dashboard',         icon: <IconDashboard /> },
  { to: '/dashboard/patients',         end: false, label: 'Mothers',           icon: <IconPatients /> },
  { to: '/dashboard/community-workers',end: false, label: 'Community Workers', icon: <IconCHW /> },
  { to: '/dashboard/laboratory',       end: false, label: 'Laboratory',        icon: <IconLab /> },
  { to: '/dashboard/billing',          end: false, label: 'Billing',           icon: <IconBilling /> },
  { to: '/dashboard/referrals',        end: false, label: 'Referrals',         icon: <IconReferrals /> },
];

function useLiveClock() {
  const [now, setNow] = useState(new Date());
  const timerRef = useRef(null);
  useEffect(() => {
    timerRef.current = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timerRef.current);
  }, []);
  return now;
}

export default function AppShell({ apiStatus, socketStatus }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const now = useLiveClock();

  useEffect(() => {
    getCurrentUser()
      .then((r) => setUser(r.data?.user || null))
      .catch(() => {});
  }, []);

  function handleLogout() {
    localStorage.removeItem('mamatoto_link_token');
    navigate('/login', { replace: true });
  }

  const initials = user?.name
    ? user.name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  const isOnline = apiStatus && apiStatus.toLowerCase().includes('running');

  return (
    <div className="shell">
      {/* ── Sidebar ── */}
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
            <span>Maternal Monitoring</span>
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

        <div className="shell__sidebar-footer">
          <div className={`shell__system-dot ${isOnline ? 'online' : 'offline'}`} />
          <span>{isOnline ? 'System online' : 'System offline'}</span>
        </div>

        <NavLink
          to="/dashboard/settings"
          className={({ isActive }) => `shell__settings-link${isActive ? ' is-active' : ''}`}
        >
          <span className="shell__nav-icon"><IconSettings /></span>
          Settings
        </NavLink>
      </aside>

      {/* ── Body ── */}
      <div className="shell__body">
        {/* ── Header ── */}
        <header className="shell__header">
          <div className="shell__header-left">
            <span className="shell__facility">Kapsabet Referral Hospital</span>
            <span className="shell__facility-sub">Facility · Nandi County</span>
          </div>

          <div className="shell__header-center">
            {/* Date */}
            <div className="shell__hdr-chip">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>
                {now.toLocaleDateString('en-KE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>

            {/* Live monitoring status */}
            <div className={`shell__hdr-chip shell__hdr-chip--status ${isOnline ? 'online' : 'offline'}`}>
              <span className="shell__hdr-status-dot" />
              <span>{isOnline ? 'Live Monitoring' : 'Monitoring Offline'}</span>
            </div>
          </div>

          <div className="shell__header-right">
            <button className="shell__notif-btn" type="button" aria-label="Notifications">
              <IconBell />
            </button>

            <div className="shell__hdr-divider" />

            <div className="shell__user">
              <div className="shell__user-avatar">{initials}</div>
              <div className="shell__user-info">
                <strong>{user?.name || 'User'}</strong>
                <span className="shell__role-badge">
                  {user?.role === 'super_admin' || user?.role === 'admin' ? 'Super Admin' : (user?.role?.replace(/_/g, ' ') || 'Staff')}
                </span>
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

        {/* ── Page content ── */}
        <main className="shell__main">
          <Outlet context={{ user, apiStatus, socketStatus }} />
        </main>
      </div>
    </div>
  );
}
