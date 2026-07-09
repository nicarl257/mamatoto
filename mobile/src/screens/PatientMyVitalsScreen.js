import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, FlatList, RefreshControl, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { fetchMothers, fetchReadings } from '../services/api';
import { getMyProfileId, setMyProfileId } from '../services/storage';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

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

function MiniChart({ readings, field, color }) {
  const values = readings.slice(0, 20).reverse().map((r) => {
    if (field === 'bloodPressure' && r.bloodPressure) {
      const parts = String(r.bloodPressure).split('/');
      return parts.length === 2 ? Number(parts[0]) : null;
    }
    return r[field] ?? null;
  }).filter((v) => v != null);
  if (values.length < 2) return <Text style={s.chartEmpty}>Not enough data</Text>;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  return (
    <View style={s.chartWrap}>
      <View style={s.chartBars}>
        {values.map((v, i) => (
          <View key={i} style={s.barCol}>
            <View style={[s.bar, { height: Math.max(4, ((v - min) / range) * 60), backgroundColor: color }]} />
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

function vitalState(value, field) {
  if (value == null) return 'empty';
  const t = { heartRate: { low: 50, high: 100 }, bloodOxygen: { low: 95 }, stressLevel: { high: 70 } }[field];
  if (!t) return 'normal';
  if (t.high != null && value > t.high) return 'danger';
  if (t.low != null && value < t.low) return field === 'heartRate' ? 'warning' : 'danger';
  return 'normal';
}

function fmt(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── Profile picker ────────────────────────────────────────────────────────────

function ProfilePicker({ onSelect }) {
  const [mothers, setMothers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMothers().then(setMothers).catch(() => {}).finally(() => setLoading(false));
  }, []);

  return (
    <View style={s.shell}>
      <View style={s.header}>
        <Text style={s.headerTitle}>My Health</Text>
        <Text style={s.headerSub}>Select your profile to see your vitals</Text>
      </View>
      {loading
        ? <ActivityIndicator color="#0f766e" style={{ marginTop: 40 }} />
        : <FlatList
            data={mothers}
            keyExtractor={(m) => m._id}
            contentContainerStyle={{ padding: 16 }}
            renderItem={({ item }) => (
              <TouchableOpacity style={s.profileRow} onPress={() => onSelect(item)}>
                <View style={s.avatar}>
                  <Text style={s.avatarText}>{initials(item.name)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.profileName}>{item.name}</Text>
                  <Text style={s.profileSub}>Week {item.weekOfPregnancy ?? '?'} · Age {item.age ?? '?'}</Text>
                </View>
                <Text style={{ fontSize: 18, color: '#94a3b8' }}>›</Text>
              </TouchableOpacity>
            )}
          />
      }
    </View>
  );
}

// ── Vitals view ───────────────────────────────────────────────────────────────

export default function PatientMyVitalsScreen() {
  const [mother, setMother] = useState(null);
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingProfile, setCheckingProfile] = useState(true);

  useEffect(() => {
    getMyProfileId().then((id) => {
      if (id) {
        fetchMothers().then((list) => {
          const found = list.find((m) => m._id === id);
          if (found) setMother(found);
        }).catch(() => {});
      }
      setCheckingProfile(false);
    });
  }, []);

  const load = useCallback(async (m) => {
    const target = m || mother;
    if (!target) return;
    try {
      const data = await fetchReadings(target._id, 30);
      setReadings(data);
    } catch (err) {
      console.warn('Failed to load readings', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mother]);

  useEffect(() => {
    if (mother) { setLoading(true); load(mother); }
  }, [mother]);

  async function handleSelect(m) {
    await setMyProfileId(m._id);
    setMother(m);
  }

  if (checkingProfile) return <View style={s.shell} />;
  if (!mother) return <ProfilePicker onSelect={handleSelect} />;

  const latest = readings[0] || {};

  return (
    <ScrollView
      style={s.shell}
      contentContainerStyle={{ paddingBottom: 40 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={['#0f766e']} />
      }
    >
      <View style={s.header}>
        <View style={s.headerRow}>
          <View style={s.headerAvatar}>
            <Text style={s.headerAvatarText}>{initials(mother.name)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.headerTitle}>{mother.name}</Text>
            <Text style={s.headerSub}>Week {mother.weekOfPregnancy ?? '?'} · Age {mother.age ?? '?'}</Text>
          </View>
          <TouchableOpacity onPress={() => { setMother(null); setReadings([]); }}>
            <Text style={s.changeBtn}>Change</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading
        ? <ActivityIndicator size="large" color="#0f766e" style={{ marginTop: 40 }} />
        : <>
            <Text style={s.sectionTitle}>Latest Vitals</Text>
            <View style={s.vitalsGrid}>
              <VitalCard icon="❤️" label="Heart Rate" unit="bpm" value={latest.heartRate} state={vitalState(latest.heartRate, 'heartRate')} />
              <VitalCard icon="💉" label="Blood Pressure" value={latest.bloodPressure ?? null} state={latest.bloodPressure ? 'normal' : 'empty'} />
              <VitalCard icon="🩸" label="Blood Oxygen" unit="%" value={latest.bloodOxygen} state={vitalState(latest.bloodOxygen, 'bloodOxygen')} />
              <VitalCard icon="😰" label="Stress" unit="/100" value={latest.stressLevel} state={vitalState(latest.stressLevel, 'stressLevel')} />
              <VitalCard icon="👣" label="Steps" value={latest.steps != null ? latest.steps.toLocaleString() : null} state={latest.steps != null ? 'normal' : 'empty'} />
              <VitalCard icon="😴" label="Sleep" unit="hrs" value={latest.sleepHours} state={latest.sleepHours != null ? 'normal' : 'empty'} />
            </View>

            {readings.length >= 2 && (
              <>
                <Text style={s.sectionTitle}>Heart Rate Trend</Text>
                <View style={s.chartCard}>
                  <MiniChart readings={readings} field="heartRate" color="#0f766e" />
                </View>
              </>
            )}

            {readings.filter((r) => r.bloodOxygen != null).length >= 2 && (
              <>
                <Text style={s.sectionTitle}>Blood Oxygen Trend</Text>
                <View style={s.chartCard}>
                  <MiniChart readings={readings} field="bloodOxygen" color="#2563eb" />
                </View>
              </>
            )}

            <Text style={s.sectionTitle}>Recent Readings</Text>
            {readings.length === 0
              ? <Text style={s.noReadings}>No readings yet. Sync your watch to see data here.</Text>
              : readings.slice(0, 15).map((r, i) => (
                  <View key={r._id || i} style={s.readingRow}>
                    <Text style={s.readingTime}>{fmt(r.timestamp)}</Text>
                    <View style={s.readingVitals}>
                      {r.heartRate != null && <Text style={s.rv}>❤️ {r.heartRate} bpm</Text>}
                      {r.bloodPressure != null && <Text style={s.rv}>💉 {r.bloodPressure}</Text>}
                      {r.bloodOxygen != null && <Text style={s.rv}>🩸 {r.bloodOxygen}%</Text>}
                      {r.stressLevel != null && <Text style={s.rv}>😰 {r.stressLevel}/100</Text>}
                      {r.steps != null && <Text style={s.rv}>👣 {r.steps.toLocaleString()}</Text>}
                      {r.sleepHours != null && <Text style={s.rv}>😴 {r.sleepHours}h</Text>}
                    </View>
                  </View>
                ))
            }
          </>
      }
    </ScrollView>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdfa' },
  header: { backgroundColor: '#0f766e', padding: 20, paddingTop: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  headerAvatarText: { fontSize: 18, fontWeight: '700', color: '#fff' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#fff' },
  headerSub: { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 3 },
  changeBtn: { color: 'rgba(255,255,255,0.85)', fontSize: 13, fontWeight: '600', paddingLeft: 8 },

  profileRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 12, padding: 14, marginBottom: 10, elevation: 1,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#0f766e', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { fontSize: 15, fontWeight: '700', color: '#fff' },
  profileName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  profileSub: { fontSize: 12, color: '#64748b', marginTop: 2 },

  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#475569', marginLeft: 16, marginTop: 20, marginBottom: 8 },

  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12 },
  vital: { width: '46%', margin: '2%', borderRadius: 12, padding: 14, borderWidth: 1.5, alignItems: 'center' },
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

  noReadings: { textAlign: 'center', color: '#94a3b8', marginTop: 24, fontSize: 14, paddingHorizontal: 32, lineHeight: 22 },

  readingRow: { backgroundColor: '#fff', marginHorizontal: 16, marginBottom: 8, borderRadius: 10, padding: 12, elevation: 1 },
  readingTime: { fontSize: 11, color: '#64748b', fontWeight: '600', marginBottom: 6 },
  readingVitals: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rv: { fontSize: 11, color: '#334155' },
});
