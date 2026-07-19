import { useEffect, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { getRadiologistMe } from '../services/api_radiologist';
import '../components/AppShell.css';

function IconScan() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <path d="M7 12a5 5 0 0 1 10 0" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  );
}

const NAV = [
  { to: '/radiologist/dashboard', end: true, label: 'Scan Requests', icon: <IconScan /> },
];

function getInitials(name = '') {
  return name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

export default function RadiologistShell() {
  const navigate = useNavigate();
  const [radiologist, setRadiologist] = useState(null);

  useEffect(() => {
    let mounted = true;
    getRadiologistMe()
      .then((res) => { if (mounted) setRadiologist(res.data); })
      .catch((err) => {
        if (!mounted) return;
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          localStorage.removeItem('mamatoto_radiologist_token');
          navigate('/login', { replace: true });
        }
      });
    return () => { mounted = false; };
  }, [navigate]);

  function handleLogout() {
    localStorage.removeItem('mamatoto_radiologist_token');
    navigate('/login', { replace: true });
  }

  const initials = radiologist?.name ? getInitials(radiologist.name) : 'RD';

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
            <span>Radiology Portal</span>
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
            <span className="shell__facility">{radiologist?.qualification || 'Radiologist'}</span>
            <span className="shell__facility-sub">Radiology Department</span>
          </div>

          <div className="shell__header-center" />

          <div className="shell__header-right">
            <div className="shell__user">
              <div className="shell__user-avatar">{initials}</div>
              <div className="shell__user-info">
                <strong>{radiologist?.name || 'Radiologist'}</strong>
                <span className="shell__role-badge">Radiologist</span>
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

        {/* Page content */}
        <main className="shell__main">
          <Outlet context={{ radiologist }} />
        </main>
      </div>
    </div>
  );
}
