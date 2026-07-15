import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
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

export default function HistoryScreen() {
  const [loading, setLoading] = useState(true);
  const [readings, setReadings] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    getMotherMe()
      .then((me) => fetchReadings(me._id, 100))
      .then(setReadings)
      .catch((err) => setError(err?.response?.data?.message || err.message || 'Unable to load history.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <View style={st.shell}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;
  if (error) return <View style={[st.shell, st.center]}><Text style={{ color: colors.coral }}>{error}</Text></View>;

  const sections = groupByDay(readings);

  return (
    <View style={st.shell}>
      <View style={st.header}>
        <Text style={st.headerTitle}>History</Text>
        <Text style={st.headerSub}>All your synced vitals readings</Text>
      </View>

      {readings.length === 0 ? (
        <Text style={st.empty}>No readings yet. Sync your watch to build your history.</Text>
      ) : (
        <FlatList
          contentContainerStyle={{ padding: spacing.md, paddingBottom: 110 }}
          data={sections}
          keyExtractor={(section) => section.title}
          renderItem={({ item: section }) => (
            <View style={{ marginBottom: spacing.md }}>
              <Text style={st.dayTitle}>{section.title}</Text>
              {section.data.map((r, i) => (
                <View key={r._id || i} style={st.card}>
                  <Text style={st.time}>{timeOnly(r.timestamp)}</Text>
                  <View style={st.vitalsWrap}>
                    {r.heartRate != null && <Text style={st.rv}>❤️ {r.heartRate} bpm</Text>}
                    {r.bloodOxygen != null && <Text style={st.rv}>🫁 {r.bloodOxygen}%</Text>}
                    {r.bodyTemperature != null && <Text style={st.rv}>🌡 {r.bodyTemperature}°C</Text>}
                    {r.stressLevel != null && <Text style={st.rv}>😌 {r.stressLevel}/100</Text>}
                    {r.steps != null && <Text style={st.rv}>🚶 {r.steps.toLocaleString()}</Text>}
                    {r.sleepHours != null && <Text style={st.rv}>😴 {r.sleepHours}h</Text>}
                  </View>
                </View>
              ))}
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
  headerTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 40, fontSize: 14, paddingHorizontal: 32, lineHeight: 22 },
  dayTitle: { fontSize: 12.5, fontWeight: '700', color: colors.textSecondary, marginBottom: 8, marginLeft: 4 },
  card: { backgroundColor: colors.white, borderRadius: radius.sm, padding: 14, marginBottom: 8, ...cardShadow },
  time: { fontSize: 11.5, color: colors.textSecondary, fontWeight: '700', marginBottom: 6 },
  vitalsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rv: { fontSize: 11.5, color: colors.textPrimary },
});
