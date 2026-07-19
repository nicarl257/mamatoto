import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { getMotherMe, fetchReadings } from '../services/api';
import { colors, radius, spacing, cardShadow } from '../theme';

function dayLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  const sameDay = (a, b) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
}

function timeOnly(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Readings can come from the band, from the phone's own sensors, or from older
// hardware - showing which is which matters, because a heart rate from the band
// and a step count from the phone are not the same kind of measurement.
const SOURCE_LABELS = {
  fitpro_ble: { label: 'Vitals band', bg: colors.primaryLight, text: colors.primaryDark },
  phone_accelerometer: { label: 'Phone sensor', bg: colors.softBlue, text: colors.softBlueText },
  arduino_ble: { label: 'Legacy device', bg: '#F5F7F6', text: colors.textSecondary },
};

function sourceBadge(source) {
  return SOURCE_LABELS[source] || { label: source || 'Unknown', bg: '#F5F7F6', text: colors.textSecondary };
}

// Each vital is rendered as an explicit label/value row rather than a run of
// emoji, so a reading can be read off unambiguously.
function vitalRows(r) {
  const rows = [];
  if (r.heartRate != null) rows.push({ k: 'Heart rate', v: `${r.heartRate} bpm` });
  if (r.bloodPressureSystolic != null && r.bloodPressureDiastolic != null) {
    rows.push({ k: 'Blood pressure', v: `${r.bloodPressureSystolic}/${r.bloodPressureDiastolic} mmHg` });
  }
  if (r.bloodOxygen != null) rows.push({ k: 'Blood oxygen', v: `${r.bloodOxygen}%` });
  if (r.bodyTemperature != null) rows.push({ k: 'Temperature', v: `${r.bodyTemperature}°C` });
  if (r.stressLevel != null) rows.push({ k: 'Stress', v: `${r.stressLevel}/100` });
  if (r.steps != null) rows.push({ k: 'Steps', v: r.steps.toLocaleString() });
  if (r.sleepHours != null) rows.push({ k: 'Sleep', v: `${r.sleepHours} h` });
  return rows;
}

// Groups a flat, already-sorted (newest-first) reading list into
// { title, data } sections for a SectionList-style render via FlatList.
function groupByDay(readings) {
  const sections = [];
  let current = null;
  for (const r of readings) {
    const label = dayLabel(r.timestamp);
    if (!current || current.title !== label) {
      current = { title: label, data: [] };
      sections.push(current);
    }
    current.data.push(r);
  }
  return sections;
}

export default function HistoryScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [readings, setReadings] = useState([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const me = await getMotherMe();
      setReadings(await fetchReadings(me._id, 100));
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Unable to load history.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const sections = groupByDay(readings);

  return (
    <View style={st.shell}>
      <View style={st.header}>
        <View style={st.headerTopRow}>
          <TouchableOpacity style={st.backBtn} onPress={() => navigation?.goBack?.()} activeOpacity={0.7}>
            <ChevronLeft color={colors.textPrimary} size={22} strokeWidth={2.2} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={st.headerTitle}>History</Text>
            <Text style={st.headerSub}>
              {readings.length > 0
                ? `${readings.length} reading${readings.length === 1 ? '' : 's'} synced`
                : 'All your synced vitals readings'}
            </Text>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} />
      ) : error ? (
        <View style={st.center}><Text style={{ color: colors.coral }}>{error}</Text></View>
      ) : readings.length === 0 ? (
        <Text style={st.empty}>No readings yet. Sync your band to build your history.</Text>
      ) : (
        <FlatList
          contentContainerStyle={{ padding: spacing.md, paddingBottom: 110 }}
          data={sections}
          keyExtractor={(section) => section.title}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); load(); }}
              colors={[colors.primary]}
            />
          }
          renderItem={({ item: section }) => (
            <View style={{ marginBottom: spacing.md }}>
              <Text style={st.dayTitle}>{section.title}</Text>
              {section.data.map((r, i) => {
                const badge = sourceBadge(r.source);
                const rows = vitalRows(r);
                return (
                  <View key={r._id || i} style={st.card}>
                    <View style={st.cardHead}>
                      <Text style={st.time}>{timeOnly(r.timestamp)}</Text>
                      <View style={[st.sourcePill, { backgroundColor: badge.bg }]}>
                        <Text style={[st.sourceText, { color: badge.text }]}>{badge.label}</Text>
                      </View>
                    </View>

                    {rows.length === 0 ? (
                      <Text style={st.noVitals}>No vitals recorded in this reading.</Text>
                    ) : (
                      rows.map((row) => (
                        <View key={row.k} style={st.vitalRow}>
                          <Text style={st.vitalKey}>{row.k}</Text>
                          <Text style={st.vitalValue}>{row.v}</Text>
                        </View>
                      ))
                    )}

                    {r.alerts?.length > 0 && (
                      <View style={st.alertsWrap}>
                        {r.alerts.map((a, ai) => (
                          <Text key={a.type || ai} style={st.alertText}>⚠ {a.message || a.type}</Text>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', marginLeft: -6 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 40, fontSize: 14, paddingHorizontal: 32, lineHeight: 22 },
  dayTitle: { fontSize: 12.5, fontWeight: '700', color: colors.textSecondary, marginBottom: 8, marginLeft: 4 },

  card: { backgroundColor: colors.white, borderRadius: radius.sm, padding: 14, marginBottom: 8, ...cardShadow },
  cardHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  time: { fontSize: 13, color: colors.textPrimary, fontWeight: '700' },
  sourcePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  sourceText: { fontSize: 10.5, fontWeight: '700' },

  vitalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 3 },
  vitalKey: { fontSize: 12.5, color: colors.textSecondary },
  vitalValue: { fontSize: 12.5, color: colors.textPrimary, fontWeight: '700' },
  noVitals: { fontSize: 12, color: colors.textMuted, fontStyle: 'italic' },

  alertsWrap: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  alertText: { fontSize: 11.5, color: '#C43A2D', fontWeight: '600', marginTop: 2 },
});
