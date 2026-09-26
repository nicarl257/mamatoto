import { useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { getCurrentUser, updateFacility, getEmergencies, acknowledgeEmergency, getLoginEvents, acknowledgeLoginEvent, getDeviceAlerts, acknowledgeDeviceAlert, getVitalsAlerts, acknowledgeVitalsAlert, getMissedVisitAlerts, acknowledgeMissedVisitAlert } from '../services/api';
import { onEmergency, offEmergency, joinSuperAdminRoom, onLoginEvent, offLoginEvent, onDeviceAlert, offDeviceAlert, onDeviceAlertResolved, offDeviceAlertResolved, onDeviceAlertEscalated, offDeviceAlertEscalated, onVitalsAlert, offVitalsAlert, onVitalsAlertUpdated, offVitalsAlertUpdated, onMissedVisitAlert, offMissedVisitAlert, onMissedVisitAlertResolved, offMissedVisitAlertResolved } from '../services/socket';
import { clearAllCache } from '../services/cache';
import { KENYA_HOSPITALS, DEFAULT_FACILITY, HOSPITAL_LEVELS } from '../data/kenyaHospitals';
import './AppShell.css';

function timeAgo(ts) {
  const mins = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(ts).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
}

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
function IconRadiology() {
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
function IconRiskScreening() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      <polyline points="7.5 12 10 12 11.5 9.5 13 14.5 14.5 12 16.5 12" />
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
function IconApproveStaff() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <polyline points="17 11 19 13 23 9" />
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
function IconEdit() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>
  );
}
function IconChevronLeft() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

const NAV = [
  { to: '/dashboard',                  end: true, label: 'Dashboard',         icon: <IconDashboard /> },
  { to: '/dashboard/patients',         end: false, label: 'Mothers',           icon: <IconPatients /> },
  { to: '/dashboard/staff',            end: false, label: 'Staff',             icon: <IconCHW /> },
  { to: '/dashboard/laboratory',       end: false, label: 'Laboratory',        icon: <IconLab /> },
  { to: '/dashboard/radiology',        end: false, label: 'Radiology',         icon: <IconRadiology /> },
  { to: '/dashboard/preeclampsia-risk', end: false, label: 'PE Risk Screening', icon: <IconRiskScreening /> },
  { to: '/dashboard/billing',          end: false, label: 'Billing',           icon: <IconBilling /> },
  { to: '/dashboard/referrals',        end: false, label: 'Referrals',         icon: <IconReferrals /> },
  { to: '/dashboard/approve-staff',    end: false, label: 'Approve Staff',     icon: <IconApproveStaff />, adminOnly: true },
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
  const [showFacilityModal, setShowFacilityModal] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('mamatoto_sidebar_collapsed') === '1');
  const [emergencies, setEmergencies] = useState([]);
  const [deviceAlerts, setDeviceAlerts] = useState([]);
  const [vitalsAlerts, setVitalsAlerts] = useState([]);
  const [missedVisitAlerts, setMissedVisitAlerts] = useState([]);
  const [loginEvents, setLoginEvents] = useState([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const notifRef = useRef(null);
  const now = useLiveClock();

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('mamatoto_sidebar_collapsed', next ? '1' : '0');
      return next;
    });
  }

  useEffect(() => {
    getCurrentUser()
      .then((r) => {
        const u = r.data?.user || null;
        setUser(u);
        // Nurses get their own portal now, even if they signed in with an
        // old email/password session already sitting in localStorage.
        if (u?.role === 'nurse') {
          localStorage.setItem('mamatoto_nurse_token', localStorage.getItem('mamatoto_link_token'));
          localStorage.removeItem('mamatoto_link_token');
          navigate('/nurse/dashboard', { replace: true });
        }
      })
      .catch(() => {});
  }, [navigate]);

  useEffect(() => {
    getEmergencies()
      .then((r) => setEmergencies(r.data || []))
      .catch(() => {});

    function handleIncoming(payload) {
      setEmergencies((prev) => [{ ...payload, acknowledged: false, mother: { _id: payload.motherId, name: payload.motherName } }, ...prev]);
    }
    onEmergency(handleIncoming);
    return () => offEmergency(handleIncoming);
  }, []);

  useEffect(() => {
    getDeviceAlerts()
      .then((r) => setDeviceAlerts(r.data || []))
      .catch(() => {});

    function handleRaised(payload) {
      setDeviceAlerts((prev) => {
        // The sweep dedupes server-side, but a reconnect can replay an event
        // that is already on screen.
        if (prev.some((a) => String(a._id) === String(payload._id))) return prev;
        return [{ ...payload, mother: { _id: payload.motherId, name: payload.motherName } }, ...prev];
      });
    }
    // The band came back on its own, so the alert stops being actionable and
    // should disappear rather than wait for someone to dismiss it.
    function handleResolved(payload) {
      setDeviceAlerts((prev) => prev.filter((a) => String(a._id) !== String(payload._id)));
    }
    // Crossed 12h silent - the CHW/next-of-kin SMS already went out, this
    // just makes sure the dashboard itself shows it as urgent instead of
    // looking identical to a 30-minute "band came off" blip.
    function handleEscalated(payload) {
      setDeviceAlerts((prev) => prev.map((a) => (
        String(a._id) === String(payload._id)
          ? { ...a, smsSentAt: payload.smsSentAt, hoursSilent: payload.hoursSilent }
          : a
      )));
    }

    onDeviceAlert(handleRaised);
    onDeviceAlertResolved(handleResolved);
    onDeviceAlertEscalated(handleEscalated);
    return () => {
      offDeviceAlert(handleRaised);
      offDeviceAlertResolved(handleResolved);
      offDeviceAlertEscalated(handleEscalated);
    };
  }, []);

  useEffect(() => {
    getMissedVisitAlerts()
      .then((r) => setMissedVisitAlerts(r.data || []))
      .catch(() => {});

    function handleRaised(payload) {
      setMissedVisitAlerts((prev) => {
        if (prev.some((a) => String(a._id) === String(payload._id))) return prev;
        return [{ ...payload, mother: { _id: payload.motherId, name: payload.motherName } }, ...prev];
      });
    }
    // A new visit was logged, so the overdue episode is resolved - it stops
    // being actionable and should disappear rather than wait for a dismiss.
    function handleResolved(payload) {
      setMissedVisitAlerts((prev) => prev.filter((a) => String(a._id) !== String(payload._id)));
    }

    onMissedVisitAlert(handleRaised);
    onMissedVisitAlertResolved(handleResolved);
    return () => {
      offMissedVisitAlert(handleRaised);
      offMissedVisitAlertResolved(handleResolved);
    };
  }, []);

  // Vitals alerts: a mother currently in an emergency (high-severity
  // reading). Payload already carries her phone/location denormalized so
  // the bell entry is fully actionable with no extra fetch.
  useEffect(() => {
    getVitalsAlerts()
      .then((r) => setVitalsAlerts(r.data || []))
      .catch(() => {});

    function toBellShape(payload) {
      return {
        ...payload,
        mother: {
          _id: payload.motherId,
          name: payload.motherName,
          phoneNumber: payload.motherPhone,
          nextOfKinPhone: payload.nextOfKinPhone,
          locationOfResidence: payload.locationOfResidence,
          nearestHealthFacility: payload.nearestHealthFacility,
        },
      };
    }

    function handleRaised(payload) {
      setVitalsAlerts((prev) => {
        if (prev.some((a) => String(a._id) === String(payload._id))) return prev;
        return [toBellShape(payload), ...prev];
      });
    }
    // A later reading still breaching threshold updates the same bell entry
    // in place (see healthController.ingestReading) rather than duplicating it.
    function handleUpdated(payload) {
      setVitalsAlerts((prev) => prev.map((a) => (String(a._id) === String(payload._id) ? toBellShape(payload) : a)));
    }

    onVitalsAlert(handleRaised);
    onVitalsAlertUpdated(handleUpdated);
    return () => {
      offVitalsAlert(handleRaised);
      offVitalsAlertUpdated(handleUpdated);
    };
  }, []);

  // Login-event notifications are super_admin-only oversight info — only
  // fetch/subscribe once we know the signed-in user actually is one.
  useEffect(() => {
    if (user?.role !== 'super_admin') return;

    const currentUserId = String(user._id || user.id);
    joinSuperAdminRoom();
    getLoginEvents()
      .then((r) => setLoginEvents((r.data || []).filter((event) => String(event.user?._id || event.user) !== currentUserId)))
      .catch(() => {});

    function handleIncoming(payload) {
      if (String(payload.user?._id || payload.user) === currentUserId) return;
      setLoginEvents((prev) => [{ ...payload, acknowledged: false }, ...prev]);
    }
    onLoginEvent(handleIncoming);
    return () => offLoginEvent(handleIncoming);
  }, [user]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifPanel(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleAcknowledge(id) {
    setEmergencies((prev) => prev.filter((e) => e._id !== id));
    try { await acknowledgeEmergency(id); } catch { /* already removed from view; next fetch will reconcile */ }
  }

  async function handleAcknowledgeDevice(id) {
    setDeviceAlerts((prev) => prev.filter((a) => a._id !== id));
    try { await acknowledgeDeviceAlert(id); } catch { /* already removed from view; next fetch will reconcile */ }
  }

  async function handleAcknowledgeMissedVisit(id) {
    setMissedVisitAlerts((prev) => prev.filter((a) => a._id !== id));
    try { await acknowledgeMissedVisitAlert(id); } catch { /* already removed from view; next fetch will reconcile */ }
  }

  function handleWatchMissedVisitMother(alert) {
    setShowNotifPanel(false);
    handleAcknowledgeMissedVisit(alert._id);
    if (alert.mother?._id) navigate(`/dashboard/patients/${alert.mother._id}`);
  }

  async function handleAcknowledgeVitals(id) {
    setVitalsAlerts((prev) => prev.filter((a) => a._id !== id));
    try { await acknowledgeVitalsAlert(id); } catch { /* already removed from view; next fetch will reconcile */ }
  }

  function handleWatchVitalsMother(alert) {
    setShowNotifPanel(false);
    handleAcknowledgeVitals(alert._id);
    if (alert.mother?._id) navigate(`/dashboard/patients/${alert.mother._id}`);
  }

  async function handleAcknowledgeLogin(id) {
    setLoginEvents((prev) => prev.filter((e) => e._id !== id));
    try { await acknowledgeLoginEvent(id); } catch { /* already removed from view; next fetch will reconcile */ }
  }

  function handleWatchMother(emergency) {
    setShowNotifPanel(false);
    handleAcknowledge(emergency._id);
    if (emergency.mother?._id) navigate(`/dashboard/patients/${emergency.mother._id}`);
  }

  function handleLogout() {
    localStorage.removeItem('mamatoto_link_token');
    clearAllCache();
    navigate('/login', { replace: true });
  }

  const initials = user?.name
    ? user.name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  const isOnline = apiStatus && apiStatus.toLowerCase().includes('running');
  const isSuperAdmin = user?.role === 'super_admin';
  const isAdmin = isSuperAdmin || user?.role === 'admin';
  // A VitalsAlert can be raised by a high-severity reading (urgent) or by
  // orange-band BP alone (moderate - see healthController.ingestReading's
  // hasElevatedBP branch). Split so the bell doesn't blur "call someone now"
  // with "repeat the measurement".
  const urgentVitalsAlerts = vitalsAlerts.filter((a) => (a.alerts || []).some((al) => al.severity === 'high'));
  const elevatedBPAlerts = vitalsAlerts.filter((a) => !(a.alerts || []).some((al) => al.severity === 'high'));
  const notifCount =
    emergencies.length + vitalsAlerts.length + deviceAlerts.length + missedVisitAlerts.length + (isSuperAdmin ? loginEvents.length : 0);
  const facility = user?.facility?.name ? user.facility : DEFAULT_FACILITY;

  return (
    <div className="shell">
      {/* Sidebar */}
      <aside className={`shell__sidebar${collapsed ? ' is-collapsed' : ''}`}>
        <button
          type="button"
          className="shell__collapse-btn"
          onClick={toggleSidebar}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
        >
          <IconChevronLeft />
        </button>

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
          {NAV.filter((item) => !item.adminOnly || isAdmin).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `shell__nav-item${isActive ? ' is-active' : ''}`}
              title={collapsed ? item.label : undefined}
            >
              <span className="shell__nav-icon">{item.icon}</span>
              <span className="shell__nav-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="shell__sidebar-footer">
          <div className={`shell__system-dot ${isOnline ? 'online' : 'offline'}`} />
          <span className="shell__nav-label">{isOnline ? 'System online' : 'System offline'}</span>
        </div>

        <NavLink
          to="/dashboard/settings"
          className={({ isActive }) => `shell__settings-link${isActive ? ' is-active' : ''}`}
          title={collapsed ? 'Settings' : undefined}
        >
          <span className="shell__nav-icon"><IconSettings /></span>
          <span className="shell__nav-label">Settings</span>
        </NavLink>
      </aside>

      {/* Body */}
      <div className={`shell__body${collapsed ? ' is-collapsed' : ''}`}>
        {/* Header */}
        <header className="shell__header">
          <div className="shell__header-left">
            {isSuperAdmin ? (
              <button
                type="button"
                className="shell__facility-btn"
                onClick={() => setShowFacilityModal(true)}
                title="Change facility"
              >
                <span className="shell__facility-text">
                  <span className="shell__facility">{facility.name}</span>
                  <span className="shell__facility-sub">Facility · {facility.county} County</span>
                </span>
                <IconEdit />
              </button>
            ) : (
              <div>
                <span className="shell__facility">{facility.name}</span>
                <span className="shell__facility-sub">Facility · {facility.county} County</span>
              </div>
            )}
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
            <div className="shell__notif" ref={notifRef}>
              <button
                className="shell__notif-btn"
                type="button"
                aria-label="Notifications"
                onClick={() => setShowNotifPanel((v) => !v)}
              >
                <IconBell />
                {notifCount > 0 && (
                  <span className="shell__notif-badge">{notifCount > 9 ? '9+' : notifCount}</span>
                )}
              </button>

              {showNotifPanel && (
                <div className="shell__notif-panel">
                  <p className="shell__notif-panel__title">Emergencies</p>
                  {emergencies.length === 0 ? (
                    <p className="shell__notif-panel__empty">No active emergencies.</p>
                  ) : (
                    emergencies.map((e) => (
                      <div key={e._id} className="shell__notif-item">
                        <div>
                          <strong>{e.mother?.name || 'Unknown mother'}</strong>
                          <span className="shell__notif-item__time">{timeAgo(e.createdAt)}</span>
                        </div>
                        <button
                          type="button"
                          className="shell__notif-item__watch"
                          onClick={() => handleWatchMother(e)}
                        >
                          Watch Mother
                        </button>
                      </div>
                    ))
                  )}

                  {urgentVitalsAlerts.length > 0 && (
                    <>
                      <p className="shell__notif-panel__title">Vitals Alerts</p>
                      {urgentVitalsAlerts.map((a) => {
                        const v = a.vitals || {};
                        const bp = v.bloodPressureSystolic && v.bloodPressureDiastolic
                          ? `${v.bloodPressureSystolic}/${v.bloodPressureDiastolic}`
                          : null;
                        const parts = [
                          v.heartRate != null && `HR ${v.heartRate}`,
                          v.bloodOxygen != null && `SpO2 ${v.bloodOxygen}%`,
                          bp && `BP ${bp}`,
                          v.bodyTemperature != null && `Temp ${v.bodyTemperature}°C`,
                        ].filter(Boolean);
                        return (
                          <div key={a._id} className="shell__notif-item">
                            <div>
                              <strong>{a.mother?.name || 'Unknown mother'}</strong>
                              <span className="shell__notif-item__time">
                                {(a.alerts || []).map((al) => al.message).join('; ') || 'Vitals above safe range'}
                              </span>
                              {parts.length > 0 && (
                                <span className="shell__notif-item__time">{parts.join(' · ')}</span>
                              )}
                              {a.mother?.phoneNumber && (
                                <span className="shell__notif-item__time">
                                  Call: <a href={`tel:${a.mother.phoneNumber}`} onClick={(e) => e.stopPropagation()}>{a.mother.phoneNumber}</a>
                                </span>
                              )}
                              <span className="shell__notif-item__time">{timeAgo(a.createdAt)}</span>
                            </div>
                            <button
                              type="button"
                              className="shell__notif-item__watch"
                              onClick={() => handleWatchVitalsMother(a)}
                            >
                              Watch Mother
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}

                  {elevatedBPAlerts.length > 0 && (
                    <>
                      <p className="shell__notif-panel__title shell__notif-panel__title--elevated">Elevated Blood Pressure</p>
                      {elevatedBPAlerts.map((a) => {
                        const v = a.vitals || {};
                        const bp = v.bloodPressureSystolic && v.bloodPressureDiastolic
                          ? `${v.bloodPressureSystolic}/${v.bloodPressureDiastolic} mmHg`
                          : 'BP moderate';
                        return (
                          <div key={a._id} className="shell__notif-item shell__notif-item--elevated">
                            <div>
                              <strong>{a.mother?.name || 'Unknown mother'}</strong>
                              <span className="shell__notif-item__time">{bp} · repeat measurement, review within 24h</span>
                              {a.mother?.phoneNumber && (
                                <span className="shell__notif-item__time">
                                  Call: <a href={`tel:${a.mother.phoneNumber}`} onClick={(e) => e.stopPropagation()}>{a.mother.phoneNumber}</a>
                                </span>
                              )}
                              <span className="shell__notif-item__time">{timeAgo(a.createdAt)}</span>
                            </div>
                            <button
                              type="button"
                              className="shell__notif-item__watch"
                              onClick={() => handleWatchVitalsMother(a)}
                            >
                              Watch Mother
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}

                  {deviceAlerts.length > 0 && (
                    <>
                      <p className="shell__notif-panel__title">Devices Not Reporting</p>
                      {deviceAlerts.map((a) => {
                        const escalated = !!a.smsSentAt;
                        return (
                          <div key={a._id} className={`shell__notif-item${escalated ? ' shell__notif-item--escalated' : ''}`}>
                            <div>
                              <strong>
                                {escalated && <span className="shell__notif-item__badge">URGENT</span>}
                                {a.mother?.name || 'Unknown mother'}
                              </strong>
                              <span className="shell__notif-item__time">
                                {escalated
                                  ? `Not reporting ${a.hoursSilent != null ? `${a.hoursSilent}h+` : 'over 12h'} - CHW & next of kin texted`
                                  : `Silent ${a.silentForMinutes != null ? `${a.silentForMinutes} min` : 'a while'}`}
                                {' · '}{timeAgo(a.createdAt)}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="shell__notif-item__watch"
                              onClick={() => handleAcknowledgeDevice(a._id)}
                            >
                              Dismiss
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}

                  {missedVisitAlerts.length > 0 && (
                    <>
                      <p className="shell__notif-panel__title">Missed Visits</p>
                      {missedVisitAlerts.map((a) => (
                        <div key={a._id} className="shell__notif-item">
                          <div>
                            <strong>{a.mother?.name || 'Unknown mother'}</strong>
                            <span className="shell__notif-item__time">
                              {a.daysOverdue != null ? `${a.daysOverdue} day${a.daysOverdue === 1 ? '' : 's'} overdue` : 'Overdue'}
                              {' · '}{timeAgo(a.createdAt)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="shell__notif-item__watch"
                            onClick={() => handleWatchMissedVisitMother(a)}
                          >
                            Watch Mother
                          </button>
                        </div>
                      ))}
                    </>
                  )}

                  {isSuperAdmin && (
                    <>
                      <p className="shell__notif-panel__title">Staff Logins</p>
                      {loginEvents.length === 0 ? (
                        <p className="shell__notif-panel__empty">No recent logins.</p>
                      ) : (
                        loginEvents.map((e) => (
                          <div key={e._id} className="shell__notif-item">
                            <div>
                              <strong>{e.user?.name || 'Unknown user'}</strong>
                              {' '}
                              <span className="shell__role-badge">{e.user?.role?.replace(/_/g, ' ') || 'staff'}</span>
                              <span className="shell__notif-item__time">{timeAgo(e.createdAt)}</span>
                            </div>
                            <button
                              type="button"
                              className="shell__notif-item__watch"
                              onClick={() => handleAcknowledgeLogin(e._id)}
                            >
                              Dismiss
                            </button>
                          </div>
                        ))
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="shell__hdr-divider" />

            <div className="shell__user">
              <div className="shell__user-avatar">{initials}</div>
              <div className="shell__user-info">
                <strong>{user?.name || 'User'}</strong>
                <span className="shell__role-badge">
                  {user?.role === 'super_admin' ? 'Super Admin' : (user?.role?.replace(/_/g, ' ') || 'Staff')}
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

        {/* Page content */}
        <main className="shell__main">
          <Outlet context={{ user, apiStatus, socketStatus }} />
        </main>
      </div>

      {showFacilityModal && (
        <FacilityModal
          current={facility}
          onClose={() => setShowFacilityModal(false)}
          onSaved={(newFacility) => {
            setUser((prev) => (prev ? { ...prev, facility: newFacility } : prev));
            setShowFacilityModal(false);
          }}
        />
      )}
    </div>
  );
}

/* FacilityModal */

function FacilityModal({ current, onClose, onSaved }) {
  const [query, setQuery]           = useState('');
  const [customName, setCustomName] = useState('');
  const [customCounty, setCustomCounty] = useState('');
  const [customLevel, setCustomLevel] = useState('5');
  const [useCustom, setUseCustom]   = useState(false);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = q
      ? KENYA_HOSPITALS.filter((h) => h.name.toLowerCase().includes(q) || h.county.toLowerCase().includes(q))
      : KENYA_HOSPITALS;
    return pool.slice(0, 40);
  }, [query]);

  async function handlePick(hospital) {
    setSaving(true);
    setError('');
    try {
      const res = await updateFacility({ name: hospital.name, county: hospital.county, level: hospital.level });
      onSaved(res.data.facility);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to update facility.');
      setSaving(false);
    }
  }

  async function handleCustomSave(e) {
    e.preventDefault();
    if (!customName.trim()) return;
    setSaving(true);
    setError('');
    try {
      const res = await updateFacility({ name: customName.trim(), county: customCounty.trim(), level: Number(customLevel) });
      onSaved(res.data.facility);
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to update facility.');
      setSaving(false);
    }
  }

  return (
    <div className="facility-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="facility-modal">
        <div className="facility-modal__head">
          <div>
            <h2>Change Facility</h2>
            <p>Sets the facility name shown in the header. Currently: {current.name}</p>
          </div>
          <button type="button" className="facility-modal__close" onClick={onClose}>&#x2715;</button>
        </div>

        {!useCustom ? (
          <div className="facility-modal__body">
            <input
              type="text"
              className="facility-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search hospital by name or county..."
              autoFocus
            />
            <div className="facility-list">
              {matches.length === 0 ? (
                <div className="facility-list__empty">No matches for "{query}"</div>
              ) : (
                matches.map((h) => (
                  <button
                    type="button"
                    key={h.name}
                    className="facility-option"
                    disabled={saving}
                    onClick={() => handlePick(h)}
                  >
                    <div>
                      <strong>{h.name}</strong>
                      <span>{h.county} County</span>
                    </div>
                    <span className="facility-option__level">Level {h.level}</span>
                  </button>
                ))
              )}
            </div>
            <button type="button" className="facility-custom-toggle" onClick={() => setUseCustom(true)}>
              Not listed? Enter a facility manually
            </button>
          </div>
        ) : (
          <form className="facility-modal__body" onSubmit={handleCustomSave}>
            <label className="facility-field">
              <span>Facility Name</span>
              <input type="text" value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="e.g. Nyahururu County Referral Hospital" />
            </label>
            <label className="facility-field">
              <span>County</span>
              <input type="text" value={customCounty} onChange={(e) => setCustomCounty(e.target.value)} placeholder="e.g. Laikipia" />
            </label>
            <label className="facility-field">
              <span>Hospital Level</span>
              <select value={customLevel} onChange={(e) => setCustomLevel(e.target.value)}>
                {HOSPITAL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>Level {lvl}</option>
                ))}
              </select>
            </label>
            <div className="facility-modal__actions">
              <button type="button" onClick={() => setUseCustom(false)} disabled={saving}>Back to search</button>
              <button type="submit" className="facility-save" disabled={saving || !customName.trim()}>
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {error && <p className="facility-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
