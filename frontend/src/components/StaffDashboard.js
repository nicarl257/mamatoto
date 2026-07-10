import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { createMother, getCurrentUser, getLatestReading, getMothers, getReadings } from '../services/api';
import { offAlert, offNewReading, onAlert, onNewReading, watchMother } from '../services/socket';
import { useOraimoWatch } from '../services/bluetooth';

// Your custom icon component customized for the layout size
function CaduceusIcon({ size = 38 }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '0.5rem',
        background: '#ffffff',
        display: 'grid',
        placeItems: 'center',
        flexShrink: 0,
        boxShadow: '0 4px 12px rgba(23, 139, 143, 0.15)',
      }}
    >
      <svg
        width={size * 0.72}
        height={size * 0.72}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="HMIS curved medical cross logo"
      >
        {/* Top-Left / Main Upper Segment */}
        <path
          d="M 38 12 
             C 38 10, 42 10, 46 10 
             L 54 10 
             C 58 10, 62 10, 62 14
             L 62 38
             C 62 48, 54 54, 42 57
             C 28 60, 16 60, 10 59
             C 10 55, 10 47, 10 44
             C 10 40, 12 38, 16 38
             L 38 38
             Z"
          fill="#4493f8" 
        />

        {/* Bottom-Right Segment */}
        <path
          d="M 44 60
             C 56 57, 64 52, 64 42
             L 64 38
             C 64 38, 76 38, 84 38
             C 88 38, 90 40, 90 44
             L 90 56
             C 90 60, 88 62, 84 62
             L 62 62
             C 62 62, 62 76, 62 84
             C 62 88, 60 90, 56 90
             L 44 90
             C 40 90, 38 88, 38 84
             L 38 64
             C 39 63, 41 61, 44 60
             Z"
          fill="#1f5fc4" 
        />
      </svg>
    </div>
  );
}

const statusLabels = {
  stable: 'Stable',
  monitor: 'Monitor',
  urgent: 'Urgent',
};

const chartTimes = ['10:00', '10:05', '10:10', '10:15', '10:20', '10:25', '10:30', '10:35', '10:40', '10:45', '10:50', '10:55'];

const avatarTones = ['mint', 'sky', 'cream', 'rose', 'lavender', 'blush'];

function getInitials(name = 'Patient') {
  return name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatLastSync(timestamp) {
  if (!timestamp) return 'No reading yet';
  try {
    return `${formatDistanceToNow(new Date(timestamp), { addSuffix: true })}`;
  } catch {
    return 'No reading yet';
  }
}

function weeksUntilDue(dueDate, weekOfPregnancy) {
  if (dueDate) {
    const diffMs = new Date(dueDate).getTime() - Date.now();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 7)));
  }
  if (Number.isFinite(Number(weekOfPregnancy))) {
    return Math.max(0, 40 - Number(weekOfPregnancy));
  }
  return 0;
}

function getStatusFromReading(reading) {
  if (!reading) return 'monitor';
  if (reading.alerts?.some((alert) => alert.severity === 'high')) return 'urgent';
  if (reading.alerts?.length) return 'monitor';
  if (reading.heartRate > 100 || reading.bloodOxygen < 95 || reading.bodyTemperature >= 38 || reading.stressLevel >= 65) {
    return 'urgent';
  }
  return 'stable';
}

function normalizeMother(mother, latestReading, index = 0) {
  const week = mother.weekOfPregnancy ?? mother.week ?? 0;
  const timestamp = latestReading?.timestamp || latestReading?.createdAt;
  const heartRate = latestReading?.heartRate ?? 0;

  return {
    id: mother._id || mother.id,
    name: mother.name || 'Unnamed mother',
    initials: getInitials(mother.name),
    week,
    age: mother.age ?? '?',
    bp: latestReading?.bloodPressure || mother.bloodPressure || '--/--',
    heartRate,
    spo2: latestReading?.bloodOxygen ?? 0,
    temperature: latestReading?.bodyTemperature ?? 0,
    stress: latestReading?.stressLevel ?? 0,
    steps: latestReading?.steps ?? 0,
    stepGoal: mother.stepGoal || 5000,
    sleep: latestReading?.sleepHours ?? 0,
    dueInWeeks: weeksUntilDue(mother.dueDate, week),
    lastSync: formatLastSync(timestamp),
    deviceId: mother.deviceId || 'No device assigned',
    status: getStatusFromReading(latestReading),
    location: mother.location || mother.phoneNumber || 'No ward recorded',
    avatarTone: avatarTones[index % avatarTones.length],
    latestReading,
  };
}

function readingToChartPoint(reading, index) {
  const date = reading.timestamp ? new Date(reading.timestamp) : null;
  const time = date && !Number.isNaN(date.getTime())
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : chartTimes[index] || `${index + 1}`;

  return {
    time,
    heartRate: reading.heartRate ?? 0,
  };
}

function buildAlerts(mother) {
  const alerts = [];
  const [systolic, diastolic] = String(mother.bp || '').split('/').map(Number);

  if (systolic >= 140 || diastolic >= 90) {
    alerts.push({
      tone: 'urgent',
      title: 'Elevated blood pressure',
      detail: `${mother.bp} is above the pregnancy-safe review threshold.`,
    });
  }

  if (mother.spo2 < 95) {
    alerts.push({
      tone: 'urgent',
      title: 'Low oxygen saturation',
      detail: `${mother.spo2}% SpO2 needs immediate confirmation and assessment.`,
    });
  }

  if (mother.temperature >= 38) {
    alerts.push({
      tone: 'urgent',
      title: 'Fever range temperature',
      detail: `${mother.temperature.toFixed(1)}C may indicate infection risk.`,
    });
  }

  if (mother.heartRate > 100) {
    alerts.push({
      tone: mother.status === 'urgent' ? 'urgent' : 'monitor',
      title: 'Tachycardia watch',
      detail: `${mother.heartRate} bpm is trending above the target band.`,
    });
  }

  if (mother.stress >= 65) {
    alerts.push({
      tone: 'monitor',
      title: 'Stress index rising',
      detail: `Stress score ${mother.stress}/100. Consider guided rest and follow-up.`,
    });
  }

  if (mother.latestReading?.alerts?.length) {
    mother.latestReading.alerts.forEach((alert) => {
      alerts.push({
        tone: alert.severity === 'high' ? 'urgent' : 'monitor',
        title: alert.type?.replace(/_/g, ' ').toLowerCase() || 'Device alert',
        detail: alert.message || 'Review the latest device reading.',
      });
    });
  }

  if (!mother.latestReading) {
    alerts.push({
      tone: 'monitor',
      title: 'Waiting for first device reading',
      detail: 'No health reading has been recorded for this mother yet.',
    });
  } else if (!alerts.length) {
    alerts.push({
      tone: 'stable',
      title: 'No active threshold alerts',
      detail: 'Vitals are within current pregnancy monitoring bands.',
    });
  }

  return alerts;
}

function pregnancyTermLabel(week) {
  const w = Number(week);
  if (!w) return null;
  if (w < 37) return 'Preterm';
  if (w < 39) return 'Early Term';
  if (w < 41) return 'Full Term';
  if (w === 41) return 'Late Term';
  return 'Post-term';
}

function maternalAgeLabel(age) {
  const a = Number(age);
  if (!a) return null;
  if (a < 20) return 'Adolescent Pregnancy';
  if (a <= 34) return 'Optimal Fertility Window';
  if (a <= 44) return 'Advanced Maternal Age (AMA)';
  if (a <= 49) return 'Very Advanced Maternal Age (VAMA)';
  return 'Extreme Maternal Age';
}

function maternalAgeRisk(age) {
  const a = Number(age);
  if (!a) return '';
  if (a < 20) return 'Higher risks of preeclampsia, low birth weight, and preterm labor.';
  if (a <= 34) return 'Lowest risk profile for genetic issues and pregnancy complications.';
  if (a <= 44) return 'Gradual decline in egg quality, higher miscarriage rates, and increased screening recommended.';
  if (a <= 49) return 'Natural conception is rare; higher rates of gestational diabetes and high blood pressure.';
  return 'Almost always requires donor eggs; requires strict cardiovascular and health clearances.';
}

function getReadingState(metric, value) {
  if (metric === 'bp') {
    const str = String(value || '');
    const [sys, dia] = str.split('/').map(Number);
    if (!sys || isNaN(sys) || str === '--/--') return 'No reading';
    if (sys >= 140 || dia >= 90) return 'High';
    if (sys < 90 || dia < 60) return 'Low';
    return 'Normal';
  }
  if (!Number.isFinite(value) || value <= 0) return 'No reading';

  const ranges = {
    heartRate: value > 100 ? 'High' : value < 60 ? 'Low' : 'Normal',
    spo2: value < 95 ? 'Below range' : 'Normal',
    stress: value >= 65 ? 'High' : value >= 50 ? 'Watch' : 'Calm',
  };

  return ranges[metric] ?? 'Normal';
}

function StaffDashboard({ apiStatus, socketStatus }) {
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState('');
  const [chatMode, setChatMode] = useState('advice');
  const [dbMothers, setDbMothers] = useState([]);
  const [latestReadings, setLatestReadings] = useState({});
  const [selectedReadings, setSelectedReadings] = useState([]);
  const [nurse, setNurse] = useState({ name: 'Care team' });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showAddMother, setShowAddMother] = useState(false);
  const [isCreatingMother, setIsCreatingMother] = useState(false);
  const [createError, setCreateError] = useState('');

  const watch = useOraimoWatch(selectedId);
  const [livePoints, setLivePoints] = useState([]);

  // Reset live chart when patient switches
  useEffect(() => { setLivePoints([]); }, [selectedId]);

  // Push each new HR reading from the watch straight into the chart
  useEffect(() => {
    const hr = watch.liveVitals?.heartRate;
    if (!hr) return;
    const now = new Date();
    setLivePoints((prev) => [
      ...prev.slice(-49),
      { time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), heartRate: hr },
    ]);
  }, [watch.liveVitals]);

  // Re-fetch reading from backend each time the watch syncs successfully
  useEffect(() => {
    if (!watch.lastSync || !selectedId) return;
    getLatestReading(selectedId)
      .then((res) => setLatestReadings((prev) => ({ ...prev, [selectedId]: res.data })))
      .catch(() => {});
  }, [watch.lastSync, selectedId]);

  useEffect(() => {
    let isMounted = true;

    async function loadDashboard() {
      setIsLoading(true);
      setLoadError('');

      try {
        const [userResponse, mothersResponse] = await Promise.all([
          getCurrentUser().catch(() => null),
          getMothers(),
        ]);

        if (!isMounted) return;

        const mothersFromApi = mothersResponse.data || [];
        setDbMothers(mothersFromApi);
        setNurse(userResponse?.data?.user || { name: 'Care team' });

        if (mothersFromApi.length && !selectedId) {
          setSelectedId(mothersFromApi[0]._id || mothersFromApi[0].id);
        }

        const latestPairs = await Promise.all(
          mothersFromApi.map(async (mother) => {
            const id = mother._id || mother.id;
            try {
              const response = await getLatestReading(id);
              return [id, response.data];
            } catch {
              return [id, null];
            }
          })
        );

        if (isMounted) {
          setLatestReadings(Object.fromEntries(latestPairs));
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(err?.response?.data?.message || err?.message || 'Unable to load dashboard data.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadDashboard();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return undefined;

    let isMounted = true;
    watchMother(selectedId);

    getReadings(selectedId, { limit: 12 })
      .then((response) => {
        if (isMounted) setSelectedReadings((response.data || []).slice().reverse());
      })
      .catch(() => {
        if (isMounted) setSelectedReadings([]);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedId]);

  useEffect(() => {
    const handleNewReading = (reading) => {
      const motherId = reading?.motherId?.toString?.() || reading?.motherId;
      if (!motherId) return;

      setLatestReadings((current) => ({ ...current, [motherId]: reading }));
      if (motherId === selectedId) {
        setSelectedReadings((current) => [...current.slice(-11), reading]);
      }
    };

    const handleAlert = ({ motherId }) => {
      if (!motherId) return;
      getLatestReading(motherId)
        .then((response) => {
          setLatestReadings((current) => ({ ...current, [motherId]: response.data }));
        })
        .catch(() => {});
    };

    onNewReading(handleNewReading);
    onAlert(handleAlert);

    return () => {
      offNewReading(handleNewReading);
      offAlert(handleAlert);
    };
  }, [selectedId]);

  const allMothers = useMemo(
    () => dbMothers.map((mother, index) => normalizeMother(mother, latestReadings[mother._id || mother.id], index)),
    [dbMothers, latestReadings]
  );

  const selectedMother = allMothers.find((mother) => mother.id === selectedId) || allMothers[0];

  const chartData = useMemo(() => {
    if (!selectedMother) return [];
    const base = selectedReadings.slice(-12).map(readingToChartPoint);
    const combined = [...base, ...livePoints].slice(-50);
    if (combined.length > 0) return combined;
    return selectedMother.heartRate ? [{ time: 'Latest', heartRate: selectedMother.heartRate }] : [];
  }, [selectedMother, selectedReadings, livePoints]);

  const alerts = useMemo(() => selectedMother ? buildAlerts(selectedMother) : [], [selectedMother]);
  const pregnancyComplete = selectedMother ? Math.round((selectedMother.week / 40) * 100) : 0;
  const stepProgress = selectedMother ? Math.min(Math.round((selectedMother.steps / (selectedMother.stepGoal || 5000)) * 100), 100) : 0;
  const sleepProgress = selectedMother ? Math.min(Math.round((selectedMother.sleep / 8) * 100), 100) : 0;

  const chatPrompts = useMemo(() => {
    if (!selectedMother) {
      return {
        history: { label: 'History summary', body: 'Select a mother to view details.' },
        advice: { label: 'Suggested interventions', body: 'Select a mother to view details.' },
        note: { label: 'Draft note', body: 'Select a mother to draft a note.' },
      };
    }

    const termLabel = pregnancyTermLabel(selectedMother.week);
    const ageLabel = maternalAgeLabel(selectedMother.age);
    const ageRisk = maternalAgeRisk(selectedMother.age);

    return {
      history: {
        label: 'History summary',
        body: `${selectedMother.name} is ${selectedMother.week} weeks pregnant — ${termLabel ?? 'unknown term'}. HR ${selectedMother.heartRate} bpm, SpO2 ${selectedMother.spo2 || '?'}%, BP ${selectedMother.bp}, stress ${selectedMother.stress}/100. ${alerts.length} active alert item${alerts.length === 1 ? '' : 's'}. Age ${selectedMother.age}${ageLabel ? ` (${ageLabel})` : ''}: ${ageRisk}`,
      },
      advice: {
        label: 'Suggested interventions',
        body: (() => {
          const lines = [];
          if (selectedMother.status === 'urgent' || selectedMother.stress > 75) {
            lines.push('Confirm readings manually, place patient on left lateral rest, repeat BP in 15 minutes, assess symptoms, and escalate to the obstetric clinician.');
          } else {
            lines.push('Continue routine observation, encourage hydration and rest, and recheck any drifting metric during the next nursing round.');
          }
          if (termLabel === 'Preterm') lines.push('Preterm status: monitor for signs of preterm labour; consider corticosteroids if delivery is imminent.');
          if (termLabel === 'Post-term') lines.push('Post-term status: discuss induction timing with the obstetric team and increase fetal monitoring frequency.');
          if (ageLabel === 'Adolescent Pregnancy') lines.push('Adolescent pregnancy: increased vigilance for preeclampsia, low birth weight, and preterm labour.');
          if (ageLabel === 'Advanced Maternal Age (AMA)') lines.push('AMA: ensure genetic screening is up to date and monitor for gestational diabetes and hypertension.');
          if (ageLabel === 'Very Advanced Maternal Age (VAMA)') lines.push('VAMA: high-risk pathway — confirm gestational diabetes and blood pressure monitoring is in place.');
          if (ageLabel === 'Extreme Maternal Age') lines.push('Extreme maternal age: requires strict cardiovascular clearance and specialist obstetric oversight.');
          return lines.join(' ');
        })(),
      },
      note: {
        label: 'Draft note',
        body: `Reviewed ${selectedMother.name}. Current status: ${statusLabels[selectedMother.status]}. Week ${selectedMother.week} (${termLabel ?? '—'}), age ${selectedMother.age}${ageLabel ? ` — ${ageLabel}` : ''}. ${ageRisk} Latest sync from ${selectedMother.deviceId} was ${selectedMother.lastSync}.`,
      },
    };
  }, [alerts.length, selectedMother]);

  const live = watch.liveVitals ?? {};
  const watchOn = watch.status === 'connected';

  const vitals = useMemo(() => selectedMother ? [
    {
      metric: 'heartRate',
      label: 'Heart rate',
      value: (watchOn && live.heartRate) ? live.heartRate : selectedMother.heartRate,
      unit: 'bpm',
      accent: 'coral',
    },
    {
      metric: 'spo2',
      label: 'Blood oxygen',
      value: (watchOn && live.bloodOxygen) ? live.bloodOxygen : selectedMother.spo2,
      unit: '%',
      accent: 'blue',
    },
    {
      metric: 'bp',
      label: 'Blood pressure',
      value: selectedMother.bp,
      unit: 'mmHg',
      accent: 'amber',
    },
    {
      metric: 'stress',
      label: 'Stress index',
      value: selectedMother.stress,
      unit: '/100',
      accent: 'violet',
    },
  ] : [], [selectedMother, watchOn, live.heartRate, live.bloodOxygen]);

  async function handleCreateMother(payload) {
    setCreateError('');
    setIsCreatingMother(true);

    try {
      const response = await createMother(payload);
      const newMother = response.data;
      const newId = newMother._id || newMother.id;

      setDbMothers((current) => [newMother, ...current]);
      setLatestReadings((current) => ({ ...current, [newId]: null }));
      setSelectedId(newId);
      setSelectedReadings([]);
      setShowAddMother(false);
    } catch (err) {
      setCreateError(err?.response?.data?.message || err?.message || 'Unable to add mother.');
    } finally {
      setIsCreatingMother(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('mamatoto_link_token');
    navigate('/login', { replace: true });
  }

  if (isLoading) {
    return (
      <main className="dashboard-shell">
        <section className="patient-stage">
          <h1>Loading ward dashboard...</h1>
          <p>Fetching mothers and latest device readings from the database.</p>
        </section>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="dashboard-shell">
        <section className="patient-stage">
          <h1>Dashboard unavailable</h1>
          <p>{loadError}</p>
        </section>
      </main>
    );
  }

  if (!selectedMother) {
    return (
      <main className="dashboard-shell">
        <nav className="topbar" aria-label="Primary">
          <div className="brand-lockup">
            <CaduceusIcon size={38} />
            <div>
              <strong>MamaToto Link</strong>
              <span>Maternal monitoring ward</span>
            </div>
          </div>
          <div />
          <div className="account-actions">
            <div className="nurse-pill">
              <span>{nurse.name.split(' ').map(n => n[0]).join('').substring(0, 2)}</span>
              {nurse.name}
            </div>
            <button className="logout-button" type="button" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </nav>
        <section className="patient-stage empty-state">
          <div className="empty-state__content">
            <h1>No active mothers yet</h1>
            <p>Register the first patient to start monitoring live readings.</p>
            <button
              className="empty-state__btn"
              type="button"
              onClick={() => { setCreateError(''); setShowAddMother(true); }}
            >
              + Register first patient
            </button>
          </div>
        </section>
      {showAddMother && (
        <AddMotherModal
          error={createError}
          isSubmitting={isCreatingMother}
          onClose={() => { setCreateError(''); setShowAddMother(false); }}
          onSubmit={handleCreateMother}
        />
      )}
      </main>
    );
  }

  return (
    <main className="dashboard-shell">
      <nav className="topbar" aria-label="Primary">
        <div className="brand-lockup">
          {/* Swapped custom CaduceusIcon component here */}
          <CaduceusIcon size={38} />
          <div>
            <strong>MamaToto Link</strong>
            <span>Maternal monitoring ward</span>
          </div>
        </div>
        <div className="topbar-links" aria-label="Dashboard sections">
          <a href="#mothers">Mothers</a>
          <a href="#vitals">Vitals</a>
          <a href="#alerts">Alerts</a>
          <a href="#wellness">Wellness</a>
        </div>
        <div className="account-actions">
          <div className="nurse-pill">
            <span>{nurse.name.split(' ').map(n => n[0]).join('').substring(0, 2)}</span>
            {nurse.name}
          </div>
          <button className="logout-button" type="button" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </nav>

      <section className="dashboard-hero">
        <aside className="mother-sidebar" id="mothers" aria-label="Mothers on ward">
          <div className="sidebar-heading">
            <span>Mothers on ward</span>
            <strong>{allMothers.length}</strong>
          </div>
          <button
            className="add-mother-toggle"
            type="button"
            onClick={() => { setCreateError(''); setShowAddMother(true); }}
          >
            <span aria-hidden="true">+</span>
            Add mother
          </button>
          <div className="mother-list">
            {allMothers.map((mother) => (
              <button
                className={`mother-row ${selectedMother?.id === mother.id || selectedMother?._id === mother._id ? 'is-selected' : ''}`}
                key={mother.id || mother._id}
                onClick={() => setSelectedId(mother.id || mother._id)}
                type="button"
              >
                <span className={`avatar ${mother.avatarTone || 'mint'}`}>{mother.initials || mother.name?.substring(0, 2)}</span>
                <span className="mother-copy">
                  <strong>{mother.name}</strong>
                  <small>Week {mother.week || '?'} - Age {mother.age || '?'}</small>
                </span>
                <span className={`status-dot ${mother.status || 'monitor'}`} aria-label={statusLabels[mother.status || 'monitor']} />
              </button>
            ))}
          </div>
        </aside>

        <section className="patient-stage" aria-label="Selected patient dashboard">
          <div className="patient-header">
            <div className="patient-identity">
              <span className={`hero-avatar ${selectedMother.avatarTone}`}>{selectedMother.initials}</span>
              <div>
                <div className="patient-title-line">
                  <h1>{selectedMother.name}</h1>
                  <span className={`status-badge ${selectedMother.status}`}>{statusLabels[selectedMother.status]}</span>
                </div>
                <p>
                  Week {selectedMother.week} - Age {selectedMother.age} - BP {selectedMother.bp} - {selectedMother.location}
                </p>
              </div>
            </div>
            <div className="connection-stack" aria-label="System status">
              <span>{apiStatus}</span>
              <span>{socketStatus}</span>
            </div>
          </div>

          <div className="action-row" aria-label="Patient actions">
            <button type="button" onClick={() => setChatMode('history')}>
              <span aria-hidden="true">H</span>
              View history
            </button>
            <button className="primary-action" type="button" onClick={() => setChatMode('advice')}>
              <span aria-hidden="true">A</span>
              Ask clinical advice
            </button>
            <button type="button" onClick={() => setChatMode('note')}>
              <span aria-hidden="true">N</span>
              Add note
            </button>
          </div>

          <WatchBar
            status={watch.status}
            error={watch.error}
            deviceName={watch.deviceName}
            battery={watch.battery}
            lastSync={watch.lastSync}
            liveVitals={watch.liveVitals}
            protocol={watch.protocol}
            onConnect={watch.connect}
            onDisconnect={watch.disconnect}
            onSync={watch.sync}
          />

          <section className="vitals-grid" id="vitals" aria-label="Vitals at a glance">
            {vitals.map((vital) => {
              const state = getReadingState(vital.metric, vital.metric === 'bp' ? vital.value : Number(vital.value));
              const isNormal = state === 'Normal' || state === 'Calm';
              return (
                <article className={`vital-card ${vital.accent}`} key={vital.metric}>
                  <span className="metric-label">{vital.label}</span>
                  <div className="metric-value">
                    {vital.value}
                    <small>{vital.unit}</small>
                  </div>
                  <span className={isNormal ? 'metric-state good' : 'metric-state warn'}>
                    {state}
                  </span>
                </article>
              );
            })}
          </section>

          <section className="insight-grid">
            <article className="panel chart-panel">
              <div className="panel-heading">
                <h2>Heart rate - last hour</h2>
                <span>Live</span>
              </div>
              <div className="chart-frame">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 12, right: 10, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="heartGradient" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="5%" stopColor="#ef6f6c" stopOpacity={0.48} />
                        <stop offset="95%" stopColor="#8ad7db" stopOpacity={0.08} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#d8ecee" strokeDasharray="4 8" vertical={false} />
                    <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: '#5e777a', fontSize: 12 }} />
                    <YAxis domain={[60, 125]} tickLine={false} axisLine={false} tick={{ fill: '#5e777a', fontSize: 12 }} />
                    <Tooltip
                      contentStyle={{
                        border: '1px solid rgba(85, 166, 172, 0.24)',
                        borderRadius: 8,
                        boxShadow: '0 16px 32px rgba(38, 83, 88, 0.12)',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="heartRate"
                      stroke="#ef6f6c"
                      strokeWidth={3}
                      fill="url(#heartGradient)"
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="panel alerts-panel" id="alerts">
              <div className="panel-heading">
                <h2>Active alerts</h2>
                <span>{alerts.length}</span>
              </div>
              <div className="alert-list">
                {alerts.map((alert) => (
                  <div className={`alert-item ${alert.tone}`} key={`${alert.title}-${alert.detail}`}>
                    <span aria-hidden="true" />
                    <div>
                      <strong>{alert.title}</strong>
                      <p>{alert.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </section>

          <section className="wellness-strip panel" id="wellness">
            <div className="panel-heading">
              <h2>Daily wellness</h2>
              <span>Today</span>
            </div>
            <div className="wellness-grid">
              <WellnessCard label="Steps" value={selectedMother.steps.toLocaleString()} unit="steps" progress={stepProgress} helper={`Goal: ${selectedMother.stepGoal.toLocaleString()} steps`} />
              <WellnessCard label="Sleep last night" value={selectedMother.sleep} unit="hrs" progress={sleepProgress} helper={selectedMother.sleep < 7 ? 'Below recommended' : 'Rest target met'} tone={selectedMother.sleep < 7 ? 'coral' : 'teal'} />
              <WellnessCard label="Due date estimate" value={selectedMother.dueInWeeks} unit="wks left" progress={pregnancyComplete} helper={`${pregnancyComplete}% of pregnancy complete`} tone="blue" />
            </div>
          </section>

          <section className="chat-card" aria-label="Clinical chat">
            <div>
              <span className="chat-kicker">Clinical chat</span>
              <h2>{chatPrompts[chatMode].label}</h2>
              <p>{chatPrompts[chatMode].body}</p>
            </div>
            <button type="button">Send to care team</button>
          </section>

          <p className="sync-line">
            <span aria-hidden="true" />
            Last synced via mobile bridge - {selectedMother.lastSync} - Device ID: {selectedMother.deviceId}
          </p>
        </section>
      </section>
      {showAddMother && (
        <AddMotherModal
          error={createError}
          isSubmitting={isCreatingMother}
          onClose={() => { setCreateError(''); setShowAddMother(false); }}
          onSubmit={handleCreateMother}
        />
      )}
    </main>
  );
}

function WatchBar({ status, error, deviceName, battery, lastSync, liveVitals, protocol, onConnect, onDisconnect, onSync }) {
  const [syncing, setSyncing] = useState(false);

  async function handleSync() {
    setSyncing(true);
    try { await onSync(); } finally { setSyncing(false); }
  }

  const dot = (
    <span
      className={`watch-bar__dot ${status}`}
      aria-hidden="true"
    />
  );

  if (status === 'disconnected' || status === 'error') {
    return (
      <div className="watch-bar" aria-label="Oraimo watch connection">
        <div className="watch-bar__status">
          {dot}
          <span className="watch-bar__label">
            {status === 'error' ? `Watch error: ${error}` : 'No watch connected'}
          </span>
        </div>
        <button className="watch-bar__btn" type="button" onClick={onConnect}>
          Connect Oraimo watch
        </button>
      </div>
    );
  }

  if (status === 'connecting') {
    return (
      <div className="watch-bar" aria-label="Oraimo watch connection">
        <div className="watch-bar__status">
          {dot}
          <span className="watch-bar__label">Connecting to watch...</span>
        </div>
      </div>
    );
  }

  // connected
  const syncLabel = lastSync
    ? `Synced ${lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Waiting for data...';

  const hasLiveData = liveVitals && Object.keys(liveVitals).length > 0;

  return (
    <div className="watch-bar watch-bar--connected" aria-label="Oraimo watch connection">
      <div className="watch-bar__status">
        {dot}
        <strong className="watch-bar__device">{deviceName}</strong>
        {battery !== null && <span className="watch-bar__battery">{battery}%</span>}
        <span className="watch-bar__sync-time">{syncLabel}</span>
        {hasLiveData && (
          <span className="watch-bar__live-vitals">
            {liveVitals.heartRate != null && <span>{liveVitals.heartRate} bpm</span>}
            {liveVitals.bloodOxygen != null && <span>{liveVitals.bloodOxygen}% SpO2</span>}
            {liveVitals.bodyTemperature != null && <span>{liveVitals.bodyTemperature}°C</span>}
          </span>
        )}
        {protocol && (
          <span className="watch-bar__protocol">
            {protocol === 'unknown' ? 'Unknown protocol — check console' : `Protocol: ${protocol}`}
          </span>
        )}
        {!hasLiveData && lastSync === null && protocol === 'unknown' && (
          <span className="watch-bar__no-data">No health data yet — see console (F12)</span>
        )}
      </div>
      <div className="watch-bar__actions">
        <button
          className="watch-bar__btn"
          type="button"
          onClick={handleSync}
          disabled={syncing}
        >
          {syncing ? 'Syncing...' : 'Sync now'}
        </button>
        <button
          className="watch-bar__btn watch-bar__btn--ghost"
          type="button"
          onClick={onDisconnect}
        >
          Disconnect
        </button>
      </div>
    </div>
  );
}

const COUNTRY_CODES = [
  { code: '+254', flag: '🇰🇪', label: '🇰🇪 +254' },
  { code: '+256', flag: '🇺🇬', label: '🇺🇬 +256' },
  { code: '+255', flag: '🇹🇿', label: '🇹🇿 +255' },
  { code: '+250', flag: '🇷🇼', label: '🇷🇼 +250' },
  { code: '+251', flag: '🇪🇹', label: '🇪🇹 +251' },
  { code: '+211', flag: '🇸🇸', label: '🇸🇸 +211' },
  { code: '+257', flag: '🇧🇮', label: '🇧🇮 +257' },
  { code: '+243', flag: '🇨🇩', label: '🇨🇩 +243' },
  { code: '+1',   flag: '🇺🇸', label: '🇺🇸 +1'   },
  { code: '+44',  flag: '🇬🇧', label: '🇬🇧 +44'  },
];

const KENYA_COUNTIES = [
  'Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu',
  'Garissa','Homa Bay','Isiolo','Kajiado','Kakamega','Kericho',
  'Kiambu','Kilifi','Kirinyaga','Kisii','Kisumu','Kitui',
  'Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera',
  'Marsabit','Meru','Migori','Mombasa',"Murang'a",'Nairobi',
  'Nakuru','Nandi','Narok','Nyamira','Nyandarua','Nyeri',
  'Samburu','Siaya','Taita-Taveta','Tana River','Tharaka-Nithi',
  'Trans Nzoia','Turkana','Uasin Gishu','Vihiga','Wajir','West Pokot',
];

const BLOOD_GROUPS = ['A+','A-','B+','B-','AB+','AB-','O+','O-'];

function AddMotherModal({ onClose, error, isSubmitting, onSubmit }) {
  const [form, setForm] = useState({
    name: '', nationalId: '', dateOfBirth: '',
    countryCode: '+254', phoneDigits: '', nhifNumber: '',
    county: '', subCounty: '', nextOfKinName: '', nextOfKinPhone: '',
    bloodType: '', weekOfPregnancy: '', dueDate: '', deviceSuffix: '',
  });
  const [showErrors, setShowErrors] = useState(false);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function calcAge(dob) {
    if (!dob) return null;
    return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
  }

  const isReady =
    form.name.trim() &&
    form.nationalId.trim() &&
    form.dateOfBirth &&
    form.phoneDigits.trim() &&
    form.county &&
    form.subCounty.trim() &&
    form.nextOfKinName.trim() &&
    form.nextOfKinPhone.trim() &&
    form.bloodType &&
    Number(form.weekOfPregnancy) >= 1 &&
    Number(form.weekOfPregnancy) <= 42 &&
    form.dueDate &&
    form.deviceSuffix.trim();

  const fe = showErrors ? {
    name:          !form.name.trim(),
    nationalId:    !form.nationalId.trim(),
    dateOfBirth:   !form.dateOfBirth,
    phoneDigits:   !form.phoneDigits.trim(),
    county:        !form.county,
    subCounty:     !form.subCounty.trim(),
    nextOfKinName: !form.nextOfKinName.trim(),
    nextOfKinPhone:!form.nextOfKinPhone.trim(),
    bloodType:     !form.bloodType,
    weekOfPregnancy: !(Number(form.weekOfPregnancy) >= 1 && Number(form.weekOfPregnancy) <= 42),
    dueDate:       !form.dueDate,
    deviceSuffix:  !form.deviceSuffix.trim(),
  } : {};

  function err(field) { return fe[field] ? ' reg-field--error' : ''; }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting) return;
    if (!isReady) { setShowErrors(true); return; }
    await onSubmit({
      name: form.name.trim(),
      nationalId: form.nationalId.trim(),
      dateOfBirth: form.dateOfBirth || undefined,
      age: calcAge(form.dateOfBirth),
      phoneNumber: form.phoneDigits ? form.countryCode + form.phoneDigits : '',
      nhifNumber: form.nhifNumber.trim() || undefined,
      county: form.county || undefined,
      subCounty: form.subCounty.trim() || undefined,
      nextOfKinName: form.nextOfKinName.trim() || undefined,
      nextOfKinPhone: form.nextOfKinPhone.trim() || undefined,
      bloodType: form.bloodType || undefined,
      weekOfPregnancy: Number(form.weekOfPregnancy),
      dueDate: form.dueDate || undefined,
      deviceId: form.deviceSuffix ? 'ORA-' + form.deviceSuffix.toUpperCase() : '',
    });
  }

  return (
    <div className="reg-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="reg-modal">
        <div className="reg-modal__header">
          <div>
            <h2 className="reg-modal__title">Register New Patient</h2>
            <p className="reg-modal__sub">Capture demographics and clinical baseline.</p>
          </div>
          <button type="button" className="reg-modal__close" onClick={onClose}>✕</button>
        </div>
        <form className="reg-form" onSubmit={handleSubmit}>
          <div className="reg-grid">
            <label className={`reg-field${err('name')}`}>
              <span>Full Name <em>*</em></span>
              <input type="text" value={form.name} onChange={(e) => update('name', e.target.value)} placeholder="e.g. Amina Ochieng" />
            </label>
            <label className={`reg-field${err('nationalId')}`}>
              <span>National ID Number <em>*</em></span>
              <input type="text" inputMode="numeric" value={form.nationalId} onChange={(e) => update('nationalId', e.target.value.replace(/\D/g, ''))} placeholder="e.g. 12345678" />
            </label>

            <label className={`reg-field${err('dateOfBirth')}`}>
              <span>Date of Birth <em>*</em></span>
              <input type="date" value={form.dateOfBirth} onChange={(e) => update('dateOfBirth', e.target.value)} />
            </label>

            <label className={`reg-field${err('phoneDigits')}`}>
              <span>Phone Number <em>*</em></span>
              <div className="reg-prefixed">
                <select className="reg-country-select" value={form.countryCode} onChange={(e) => update('countryCode', e.target.value)}>
                  {COUNTRY_CODES.map(({ code, label }) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
                <input type="tel" inputMode="numeric" value={form.phoneDigits} onChange={(e) => update('phoneDigits', e.target.value.replace(/\D/g, ''))} placeholder="712 345 678" />
              </div>
            </label>
            <label className="reg-field">
              <span>NHIF Number <span className="reg-optional">(optional)</span></span>
              <input type="text" value={form.nhifNumber} onChange={(e) => update('nhifNumber', e.target.value)} />
            </label>

            <label className={`reg-field${err('county')}`}>
              <span>County <em>*</em></span>
              <select value={form.county} onChange={(e) => update('county', e.target.value)}>
                <option value="">Select county</option>
                {KENYA_COUNTIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className={`reg-field${err('subCounty')}`}>
              <span>Sub-County <em>*</em></span>
              <input type="text" value={form.subCounty} onChange={(e) => update('subCounty', e.target.value)} />
            </label>

            <label className={`reg-field${err('nextOfKinName')}`}>
              <span>Next of Kin Name <em>*</em></span>
              <input type="text" value={form.nextOfKinName} onChange={(e) => update('nextOfKinName', e.target.value)} />
            </label>
            <label className={`reg-field${err('nextOfKinPhone')}`}>
              <span>Next of Kin Phone <em>*</em></span>
              <input type="tel" value={form.nextOfKinPhone} onChange={(e) => update('nextOfKinPhone', e.target.value)} />
            </label>

            <label className={`reg-field${err('bloodType')}`}>
              <span>Blood Group <em>*</em></span>
              <select value={form.bloodType} onChange={(e) => update('bloodType', e.target.value)}>
                <option value="">Select</option>
                {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className={`reg-field${err('weekOfPregnancy')}`}>
              <span>Week of Pregnancy <em>*</em></span>
              <input type="number" min="1" max="42" value={form.weekOfPregnancy} onChange={(e) => update('weekOfPregnancy', e.target.value)} placeholder="e.g. 22" />
            </label>

            <label className={`reg-field${err('dueDate')}`}>
              <span>Expected Delivery Date <em>*</em></span>
              <input type="date" value={form.dueDate} onChange={(e) => update('dueDate', e.target.value)} />
            </label>
            <label className={`reg-field${err('deviceSuffix')}`}>
              <span>Device ID <em>*</em></span>
              <div className="reg-prefixed">
                <span className="reg-prefix">ORA-</span>
                <input type="text" value={form.deviceSuffix} onChange={(e) => update('deviceSuffix', e.target.value)} placeholder="NS-3" />
              </div>
            </label>
          </div>

          {showErrors && !isReady && (
            <p className="reg-error" role="alert">Please fill in all required fields highlighted in red.</p>
          )}
          {error && <p className="reg-error" role="alert">{error}</p>}

          <div className="reg-actions">
            <button type="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="reg-submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function WellnessCard({ label, value, unit, progress, helper, tone = 'teal' }) {
  return (
    <article className="wellness-card">
      <span>{label}</span>
      <strong>
        {value}
        <small>{unit}</small>
      </strong>
      <div className="progress-track" aria-hidden="true">
        <i className={tone} style={{ width: `${progress}%` }} />
      </div>
      <em>{helper}</em>
    </article>
  );
}

export default StaffDashboard;
