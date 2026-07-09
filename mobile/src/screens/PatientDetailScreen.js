import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, RefreshControl, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { fetchReadings } from '../services/api';

// ── Vital card ───────────────────────────────────────────────────────────────

function VitalCard({ icon, label, value, unit, state }) {
  const colors = {
    normal: { bg: '#f0fdfa', border: '#99f6e4', text: '#0f766e' },
    warning: { bg: '#fffbeb', border: '#fde68a', text: '#b45309' },
    danger: { bg: '#fef2f2', border: '#fca5a5', text: '#dc2626' },
    empty: { bg: '#f8fafc', border: '#e2e8f0', text: '#94a3b8' },
  }[state || 'empty'];

  return (
    <View style={[s.vital, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <Text style={s.vitalIcon}>{icon}</Text>
      <Text style={[s.vitalValue, { color: colors.text }]}>
        {value != null ? `${value}` : '—'}
        {value != null && unit ? <Text style={s.vitalUnit}> {unit}</Text> : null}
      </Text>
      <Text style={s.vitalLabel}>{label}</Text>
    </View>
  );
}

// ── Mini bar chart ────────────────────────────────────────────────────────────

function MiniChart({ readings, field, color }) {
  const values = readings
    .slice(0, 20)
    .reverse()
    .map((r) => {
      if (field === 'bloodPressure' && r.bloodPressure) {
        const parts = String(r.bloodPressure).split('/');
        return parts.length === 2 ? Number(parts[0]) : null;
      }
      return r[field] ?? null;
    })
    .filter((v) => v != null);

  if (values.length < 2) {
    return <Text style={s.chartEmpty}>Not enough data for chart</Text>;
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const BAR_H = 60;

  return (
    <View style={s.chartWrap}>
      <View style={s.chartBars}>
        {values.map((v, i) => (
          <View key={i} style={s.barCol}>
            <View
              style={[
                s.bar,
                {
                  height: Math.max(4, ((v - min) / range) * BAR_H),
                  backgroundColor: color,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={s.chartLabels}>
        <Text style={s.chartLabelText}>{Math.round(min)}</Text>
        <Text style={s.chartLabelText}>{Math.round(max)}</Text>
      </View>
    </View>
  );
}

// ── Alert list ────────────────────────────────────────────────────────────────

function AlertList({ alerts }) {
  if (!alerts || alerts.length === 0) return null;
  return (
    <View style={s.alertsBox}>
      <Text style={s.alertsTitle}>⚠️ Active Alerts</Text>
      {alerts.map((a, i) => (
        <View key={i} style={[s.alertRow, { borderLeftColor: a.severity === 'high' ? '#dc2626' : '#f59e0b' }]}>
          <Text style={[s.alertText, { color: a.severity === 'high' ? '#dc2626' : '#b45309' }]}>
            {a.message}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function vitalState(value, field) {
  if (value == null) return 'empty';
  const thresholds = {
    heartRate: { low: 50, high: 100 },
    bloodOxygen: { low: 95 },
    stressLevel: { high: 70 },
    bodyTemperature: { low: 36.1, high: 37.8 },
  };
  const t = thresholds[field];
  if (!t) return 'normal';
  if (t.high != null && value > t.high) return 'danger';
  if (t.low != null && value < t.low) return (field === 'heartRate' ? 'warning' : 'danger');
  return 'normal';
}

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function PatientDetailScreen({ route }) {
  const { mother } = route.params;
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchReadings(mother._id, 30);
      setReadings(data);
    } catch (err) {
      console.warn('Failed to load readings', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mother._id]);

  useEffect(() => { load(); }, [load]);

  const latest = readings[0] || {};

  return (
    <ScrollView
      style={s.shell}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={['#0f766e']} />
      }
    >
      {/* Patient banner */}
      <View style={s.banner}>
        <View style={s.bannerAvatar}>
          <Text style={s.bannerAvatarText}>
            {(mother.name || '').trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase()}
          </Text>
        </View>
        <View>
          <Text style={s.bannerName}>{mother.name}</Text>
          <Text style={s.bannerSub}>
            Week {mother.weekOfPregnancy ?? '?'} · Age {mother.age ?? '?'}
            {mother.bloodType ? ` · ${mother.bloodType}` : ''}
          </Text>
          {readings.length > 0 && (
            <Text style={s.bannerLast}>
              Last reading: {formatDate(latest.timestamp)} {formatTime(latest.timestamp)}
            </Text>
          )}
        </View>
      </View>

      {/* Active alerts */}
      <AlertList alerts={latest.alerts} />

      {loading ? (
        <ActivityIndicator size="large" color="#0f766e" style={{ marginTop: 40 }} />
      ) : (
        <>
          {/* Vitals grid */}
          <Text style={s.sectionTitle}>Latest Vitals</Text>
          <View style={s.vitalsGrid}>
            <VitalCard
              icon="❤️" label="Heart Rate" unit="bpm"
              value={latest.heartRate}
              state={vitalState(latest.heartRate, 'heartRate')}
            />
            <VitalCard
              icon="💉" label="Blood Pressure" unit=""
              value={latest.bloodPressure ?? null}
              state={latest.bloodPressure ? 'normal' : 'empty'}
            />
            <VitalCard
              icon="🩸" label="Blood Oxygen" unit="%"
              value={latest.bloodOxygen}
              state={vitalState(latest.bloodOxygen, 'bloodOxygen')}
            />
            <VitalCard
              icon="😰" label="Stress Level" unit="/100"
              value={latest.stressLevel}
              state={vitalState(latest.stressLevel, 'stressLevel')}
            />
            <VitalCard
              icon="👣" label="Steps" unit=""
              value={latest.steps != null ? latest.steps.toLocaleString() : null}
              state={latest.steps != null ? 'normal' : 'empty'}
            />
            <VitalCard
              icon="😴" label="Sleep" unit="hrs"
              value={latest.sleepHours}
              state={latest.sleepHours != null ? 'normal' : 'empty'}
            />
          </View>

          {/* Heart rate chart */}
          {readings.length >= 2 && (
            <>
              <Text style={s.sectionTitle}>Heart Rate Trend</Text>
              <View style={s.chartCard}>
                <MiniChart readings={readings} field="heartRate" color="#0f766e" />
              </View>
            </>
          )}

          {/* Blood Oxygen chart */}
          {readings.filter((r) => r.bloodOxygen != null).length >= 2 && (
            <>
              <Text style={s.sectionTitle}>Blood Oxygen Trend</Text>
              <View style={s.chartCard}>
                <MiniChart readings={readings} field="bloodOxygen" color="#2563eb" />
              </View>
            </>
          )}

          {/* Recent readings history */}
          <Text style={s.sectionTitle}>Recent Readings</Text>
          {readings.length === 0 ? (
            <Text style={s.noReadings}>No readings recorded yet.</Text>
          ) : (
            readings.slice(0, 15).map((r, i) => (
              <View key={r._id || i} style={s.readingRow}>
                <View style={s.readingTime}>
                  <Text style={s.readingDate}>{formatDate(r.timestamp)}</Text>
                  <Text style={s.readingHour}>{formatTime(r.timestamp)}</Text>
                </View>
                <View style={s.readingVitals}>
                  {r.heartRate != null && <Text style={s.rv}>❤️ {r.heartRate} bpm</Text>}
                  {r.bloodPressure != null && <Text style={s.rv}>💉 {r.bloodPressure}</Text>}
                  {r.bloodOxygen != null && <Text style={s.rv}>🩸 {r.bloodOxygen}%</Text>}
                  {r.stressLevel != null && <Text style={s.rv}>😰 {r.stressLevel}/100</Text>}
                  {r.steps != null && <Text style={s.rv}>👣 {r.steps.toLocaleString()}</Text>}
                  {r.sleepHours != null && <Text style={s.rv}>😴 {r.sleepHours}h</Text>}
                </View>
                {r.alerts?.length > 0 && (
                  <View style={[s.alertDot, { backgroundColor: r.alerts.some((a) => a.severity === 'high') ? '#dc2626' : '#f59e0b' }]} />
                )}
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdfa' },

  banner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#0f766e', padding: 20, paddingTop: 16, gap: 16,
  },
  bannerAvatar: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center',
  },
  bannerAvatarText: { fontSize: 20, fontWeight: '700', color: '#fff' },
  bannerName: { fontSize: 18, fontWeight: '700', color: '#fff' },
  bannerSub: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  bannerLast: { fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 3 },

  alertsBox: { margin: 16, marginBottom: 0, backgroundColor: '#fff', borderRadius: 12, padding: 14, elevation: 2 },
  alertsTitle: { fontWeight: '700', fontSize: 13, color: '#dc2626', marginBottom: 8 },
  alertRow: { borderLeftWidth: 3, paddingLeft: 10, marginBottom: 6 },
  alertText: { fontSize: 13 },

  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#475569', marginLeft: 16, marginTop: 20, marginBottom: 8 },

  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 },
  vital: {
    width: '46%', margin: '2%', borderRadius: 12, padding: 14,
    borderWidth: 1.5, alignItems: 'center',
  },
  vitalIcon: { fontSize: 22, marginBottom: 6 },
  vitalValue: { fontSize: 22, fontWeight: '800' },
  vitalUnit: { fontSize: 12, fontWeight: '400' },
  vitalLabel: { fontSize: 11, color: '#64748b', marginTop: 4, fontWeight: '600' },

  chartCard: { marginHorizontal: 16, backgroundColor: '#fff', borderRadius: 12, padding: 16, elevation: 2 },
  chartWrap: {},
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', height: 60 },
  barCol: { flex: 1, alignItems: 'center', paddingHorizontal: 1 },
  bar: { width: '80%', borderRadius: 2 },
  chartLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  chartLabelText: { fontSize: 10, color: '#94a3b8' },
  chartEmpty: { color: '#94a3b8', fontSize: 12, textAlign: 'center', padding: 16 },

  noReadings: { textAlign: 'center', color: '#94a3b8', marginTop: 24, fontSize: 14 },

  readingRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 8,
    borderRadius: 10, padding: 12, elevation: 1,
  },
  readingTime: { marginRight: 12, minWidth: 44 },
  readingDate: { fontSize: 11, color: '#64748b', fontWeight: '600' },
  readingHour: { fontSize: 12, color: '#0f172a', fontWeight: '700' },
  readingVitals: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rv: { fontSize: 11, color: '#334155' },
  alertDot: { width: 8, height: 8, borderRadius: 4, marginLeft: 8 },
});
