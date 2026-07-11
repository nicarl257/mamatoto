import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOraimoWatch } from '../services/bluetooth';
import { getMyMothers, getMyReadings } from '../services/api_mother';
import './MotherPortal.css';

const PROFILE_KEY = 'mamatoto_mother_profile_id';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

function fmt(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
    ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function vitalState(value, field) {
  if (value == null) return 'empty';
  const t = { heartRate: { low: 50, high: 100 }, bloodOxygen: { low: 95 }, stressLevel: { high: 70 } }[field];
  if (!t) return 'normal';
  if (t.high != null && value > t.high) return 'danger';
  if (t.low != null && value < t.low) return field === 'heartRate' ? 'warning' : 'danger';
  return 'normal';
}

// ── Vital card ────────────────────────────────────────────────────────────────

function VitalCard({ icon, label, value, unit, state, live }) {
  const cls = state || 'empty';
  return (
    <div className={`mp-vital mp-vital--${cls}${live ? ' mp-vital--live' : ''}`}>
      <span className="mp-vital__icon">{icon}</span>
      <span className="mp-vital__value">
        {value != null ? value : '—'}
        {value != null && unit ? <span className="mp-vital__unit"> {unit}</span> : null}
      </span>
      <span className="mp-vital__label">{label}</span>
      {live && <span className="mp-vital__live-dot" title="Live from watch" />}
    </div>
  );
}

// ── Profile selector ──────────────────────────────────────────────────────────

function ProfileSelector({ onSelect, onLogout }) {
  const [mothers, setMothers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyMothers()
      .then((res) => setMothers(res.data || []))
      .catch(() => setError('Could not load patient list. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mp-selector">
      <div className="mp-selector__card">
        <h2 className="mp-selector__title">Select your profile</h2>
        <p className="mp-selector__sub">
          Choose your name from the list below. This links your account to your health records.
        </p>
        {loading && <div className="mp-spinner" />}
        {error && <p className="mp-selector__error">{error}</p>}
        <ul className="mp-selector__list">

          {mothers.map((m) => (
            <li key={m._id}>
              <button className="mp-selector__row" onClick={() => onSelect(m)}>
                <div className="mp-selector__avatar">{initials(m.name)}</div>
                <div className="mp-selector__info">
                  <span className="mp-selector__name">{m.name}</span>
                  <span className="mp-selector__meta">
                    Week {m.weekOfPregnancy ?? '?'} · Age {m.age ?? '?'}
                  </span>
                </div>
                <span className="mp-selector__arrow">›</span>
              </button>
            </li>
          ))}
        </ul>
        <button className="mp-selector__logout" onClick={onLogout}>
          Log out
        </button>
      </div>
    </div>
  );
}

// ── Watch section ─────────────────────────────────────────────────────────────

function WatchSection({ motherId }) {
  const { status, error, deviceName, battery, lastSync, liveVitals, connect, disconnect } =
    useOraimoWatch(motherId);

  return (
    <div className="mp-watch">
      <div className="mp-watch__header">
        <span className="mp-watch__title">⌚ Your Watch</span>
        {status === 'connected' && (
          <span className="mp-watch__connected-badge">Connected</span>
        )}
      </div>

      {status === 'disconnected' && (
        <div className="mp-watch__idle">
          <p className="mp-watch__desc">
            Connect your MamaToto Link device via Bluetooth to stream live heart rate and SpO₂ readings directly to your dashboard.
          </p>
          <button className="mp-watch__btn mp-watch__btn--connect" onClick={connect}>
            Connect Watch
          </button>
        </div>
      )}

      {status === 'connecting' && (
        <div className="mp-watch__idle">
          <div className="mp-spinner" style={{ margin: '0 auto 12px' }} />
          <p className="mp-watch__desc">Select your watch from the Bluetooth list…</p>
        </div>
      )}

      {status === 'error' && (
        <div className="mp-watch__idle">
          <p className="mp-watch__error">{error}</p>
          <button className="mp-watch__btn mp-watch__btn--connect" onClick={connect}>
            Try again
          </button>
        </div>
      )}

      {status === 'connected' && (
        <div className="mp-watch__live">
          <div className="mp-watch__device-row">
            <span className="mp-watch__device-name">{deviceName}</span>
            {battery != null && (
              <span className="mp-watch__battery">🔋 {battery}%</span>
            )}
            {lastSync && (
              <span className="mp-watch__sync">Last sync: {fmt(lastSync)}</span>
            )}
          </div>
          <div className="mp-watch__live-vitals">
            <div className="mp-watch__live-item">
              <span className="mp-watch__live-icon">❤️</span>
              <span className="mp-watch__live-value">
                {liveVitals.heartRate != null ? `${liveVitals.heartRate} bpm` : '—'}
              </span>
              <span className="mp-watch__live-label">Heart Rate</span>
            </div>
            <div className="mp-watch__live-item">
              <span className="mp-watch__live-icon">🩸</span>
              <span className="mp-watch__live-value">
                {liveVitals.bloodOxygen != null ? `${liveVitals.bloodOxygen}%` : '—'}
              </span>
              <span className="mp-watch__live-label">SpO₂</span>
            </div>
          </div>
          <button className="mp-watch__btn mp-watch__btn--disconnect" onClick={disconnect}>
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}

// ── Main portal ───────────────────────────────────────────────────────────────

export default function MotherPortal() {
  const navigate = useNavigate();
  const [mother, setMother] = useState(null);
  const [readings, setReadings] = useState([]);
  const [loadingReadings, setLoadingReadings] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(true);

  useEffect(() => {
    const profileId = localStorage.getItem(PROFILE_KEY);
    if (profileId) {
      getMyMothers()
        .then((res) => {
          const found = (res.data || []).find((m) => m._id === profileId);
          if (found) setMother(found);
        })
        .catch(() => {})
        .finally(() => setCheckingProfile(false));
    } else {
      setCheckingProfile(false);
    }
  }, []);

  const loadReadings = useCallback((motherId) => {
    setLoadingReadings(true);
    getMyReadings(motherId, { limit: 30 })
      .then((res) => setReadings(res.data || []))
      .catch(() => {})
      .finally(() => setLoadingReadings(false));
  }, []);

  useEffect(() => {
    if (mother) loadReadings(mother._id);
  }, [mother, loadReadings]);

  function handleProfileSelect(m) {
    localStorage.setItem(PROFILE_KEY, m._id);
    setMother(m);
  }

  function handleLogout() {
    localStorage.removeItem('mamatoto_mother_token');
    localStorage.removeItem(PROFILE_KEY);
    navigate('/mother/login');
  }

  if (checkingProfile) return <div className="mp-shell" />;

  const latest = readings[0] || {};

  return (
    <div className="mp-shell">
      {/* Top bar — always visible so logout is always reachable */}
      <header className="mp-topbar">
        <span className="mp-topbar__logo">🩺 MamaToto Link</span>
        <div className="mp-topbar__right">
          {mother && <span className="mp-topbar__name">{mother.name}</span>}
          <button className="mp-topbar__logout" onClick={handleLogout}>Logout</button>
        </div>
      </header>

      {!mother ? (
        <ProfileSelector onSelect={handleProfileSelect} onLogout={handleLogout} />
      ) : (
      <main className="mp-main">
        {/* Profile banner */}
        <div className="mp-banner">
          <div className="mp-banner__avatar">{initials(mother.name)}</div>
          <div className="mp-banner__info">
            <h1 className="mp-banner__name">{mother.name}</h1>
            <p className="mp-banner__meta">
              Week {mother.weekOfPregnancy ?? '?'} of pregnancy
              {mother.age ? ` · ${mother.age} years old` : ''}
              {mother.bloodType ? ` · Blood type ${mother.bloodType}` : ''}
            </p>
            {readings.length > 0 && (
              <p className="mp-banner__last">
                Last reading: {fmt(latest.timestamp)}
              </p>
            )}
          </div>
          <button
            className="mp-banner__change"
            onClick={() => { localStorage.removeItem(PROFILE_KEY); setMother(null); setReadings([]); }}
          >
            Change profile
          </button>
        </div>

        <div className="mp-content">
          {/* Watch section */}
          <WatchSection motherId={mother._id} />

          {/* Latest vitals */}
          <section className="mp-section">
            <h2 className="mp-section__title">Latest Vitals</h2>
            <div className="mp-vitals-grid">
              <VitalCard icon="❤️" label="Heart Rate" unit="bpm" value={latest.heartRate} state={vitalState(latest.heartRate, 'heartRate')} />
              <VitalCard icon="💉" label="Blood Pressure" value={latest.bloodPressure ?? null} state={latest.bloodPressure ? 'normal' : 'empty'} />
              <VitalCard icon="🩸" label="Blood Oxygen" unit="%" value={latest.bloodOxygen} state={vitalState(latest.bloodOxygen, 'bloodOxygen')} />
              <VitalCard icon="😰" label="Stress Level" unit="/100" value={latest.stressLevel} state={vitalState(latest.stressLevel, 'stressLevel')} />
              <VitalCard icon="👣" label="Steps" value={latest.steps != null ? latest.steps.toLocaleString() : null} state={latest.steps != null ? 'normal' : 'empty'} />
              <VitalCard icon="😴" label="Sleep" unit="hrs" value={latest.sleepHours} state={latest.sleepHours != null ? 'normal' : 'empty'} />
            </div>
          </section>

          {/* Reading history */}
          <section className="mp-section">
            <h2 className="mp-section__title">Reading History</h2>
            {loadingReadings ? (
              <div className="mp-spinner" style={{ margin: '24px auto' }} />
            ) : readings.length === 0 ? (
              <p className="mp-empty">No readings yet. Connect your watch or sync via the MamaToto Link app to see data here.</p>
            ) : (
              <div className="mp-history">
                {readings.slice(0, 20).map((r, i) => (
                  <div key={r._id || i} className={`mp-history__row${r.alerts?.length ? ' mp-history__row--alert' : ''}`}>
                    <span className="mp-history__time">{fmt(r.timestamp)}</span>
                    <div className="mp-history__vitals">
                      {r.heartRate != null && <span className="mp-history__chip">❤️ {r.heartRate} bpm</span>}
                      {r.bloodPressure != null && <span className="mp-history__chip">💉 {r.bloodPressure}</span>}
                      {r.bloodOxygen != null && <span className="mp-history__chip">🩸 {r.bloodOxygen}%</span>}
                      {r.stressLevel != null && <span className="mp-history__chip">😰 {r.stressLevel}/100</span>}
                      {r.steps != null && <span className="mp-history__chip">👣 {r.steps.toLocaleString()}</span>}
                      {r.sleepHours != null && <span className="mp-history__chip">😴 {r.sleepHours}h</span>}
                    </div>
                    {r.alerts?.length > 0 && (
                      <span className={`mp-history__alert-dot mp-history__alert-dot--${r.alerts.some(a => a.severity === 'high') ? 'high' : 'med'}`} />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      )}
    </div>
  );
}
