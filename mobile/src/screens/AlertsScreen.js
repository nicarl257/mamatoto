import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getMotherMe, fetchReadings, fetchNotifications, markNotificationRead } from '../services/api';
import { colors, radius, spacing, cardShadow } from '../theme';

// How often the "care team was texted about you" feed re-checks while this
// tab is open. Those are cooldown-gated server-side to once per 30 min per
// event type, so anything much tighter than this would just be wasted calls.
const NOTIFICATIONS_POLL_MS = 30_000;

const SEVERITY_STYLE = {
  high:   { bg: colors.coralLight, border: '#FFC9C3', text: '#C43A2D', label: 'Urgent' },
  medium: { bg: colors.amberLight, border: '#F6D9A6', text: '#A9701C', label: 'Monitor' },
  low:    { bg: colors.softBlue,   border: '#CFE0FB', text: colors.softBlueText, label: 'Note' },
};

const NOTIF_TYPE_LABEL = {
  VITALS_ALERT:        'Vitals',
  PREECLAMPSIA_ALERT:  'Check-up',
  DEVICE_OFFLINE:      'Device',
  MANUAL_NOTIFY:       'Update',
  ASSIGNMENT:          'CHW',
};

function fmt(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ' +
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Alerts aren't a separate resource - they're computed server-side per
// reading (see backend healthController.generateAlerts) and stored on
// each HealthReading. Flatten the readings that have any into one list.
function flattenAlerts(readings) {
  const rows = [];
  for (const r of readings) {
    for (const a of r.alerts || []) {
      rows.push({ ...a, timestamp: r.timestamp, readingId: r._id });
    }
  }
  return rows;
}

export default function AlertsScreen() {
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    getMotherMe()
      .then((me) => fetchReadings(me._id, 100))
      .then((readings) => setAlerts(flattenAlerts(readings)))
      .catch((err) => setError(err?.response?.data?.message || err.message || 'Unable to load alerts.'))
      .finally(() => setLoading(false));
  }, []);

  // Refetches on focus and keeps polling while this tab is open, same
  // pattern as DashboardScreen's readings poll - otherwise a notification
  // sent while she was on another tab wouldn't show up until she force-quit.
  useFocusEffect(
    useCallback(() => {
      const load = () => fetchNotifications().then(setNotifications).catch(() => {});
      load();
      const id = setInterval(load, NOTIFICATIONS_POLL_MS);
      return () => clearInterval(id);
    }, [])
  );

  function handleReadNotification(id) {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    markNotificationRead(id).catch(() => {
      // Not critical enough to surface an error for - next poll reconciles.
    });
  }

  if (loading) return <View style={st.shell}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;
  if (error) return <View style={[st.shell, st.center]}><Text style={{ color: colors.coral }}>{error}</Text></View>;

  return (
    <View style={st.shell}>
      <View style={st.header}>
        <Text style={st.headerTitle}>Alerts</Text>
        <Text style={st.headerSub}>Anything flagged outside your normal range</Text>
      </View>

      {alerts.length === 0 && notifications.length === 0 ? (
        <Text style={st.empty}>No alerts - your vitals have been within range.</Text>
      ) : (
        <FlatList
          contentContainerStyle={{ padding: spacing.md, paddingBottom: 110 }}
          data={alerts}
          keyExtractor={(item, i) => `${item.readingId}-${i}`}
          ListHeaderComponent={
            notifications.length === 0 ? null : (
              <View style={{ marginBottom: spacing.md }}>
                <Text style={st.sectionTitle}>Care Team Updates</Text>
                {notifications.map((n) => (
                  <TouchableOpacity
                    key={n._id}
                    activeOpacity={0.75}
                    onPress={() => handleReadNotification(n._id)}
                    style={[st.card, st.notifCard, !n.read && st.notifCardUnread]}
                  >
                    <View style={st.cardTopRow}>
                      <View style={st.notifBadgeRow}>
                        {!n.read && <View style={st.unreadDot} />}
                        <Text style={st.notifBadge}>{NOTIF_TYPE_LABEL[n.type] || 'Update'}</Text>
                      </View>
                      <Text style={st.time}>{fmt(n.createdAt)}</Text>
                    </View>
                    <Text style={st.notifMessage}>{n.message}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )
          }
          renderItem={({ item }) => {
            const sev = SEVERITY_STYLE[item.severity] || SEVERITY_STYLE.medium;
            return (
              <View style={[st.card, { backgroundColor: sev.bg, borderColor: sev.border }]}>
                <View style={st.cardTopRow}>
                  <Text style={[st.badge, { color: sev.text }]}>{sev.label}</Text>
                  <Text style={st.time}>{fmt(item.timestamp)}</Text>
                </View>
                <Text style={[st.message, { color: sev.text }]}>{item.message}</Text>
              </View>
            );
          }}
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
  card: { borderRadius: radius.md, borderWidth: 1.5, padding: 14, marginBottom: 10, ...cardShadow },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  badge: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  time: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  message: { fontSize: 13.5, fontWeight: '600', lineHeight: 19 },
  sectionTitle: { fontSize: 12.5, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  notifCard: { backgroundColor: colors.primaryLight, borderColor: '#BFE6DF' },
  notifCardUnread: { borderColor: colors.primary, borderWidth: 1.5 },
  notifBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  notifBadge: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, color: colors.primaryDark },
  unreadDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.coral },
  notifMessage: { fontSize: 13.5, fontWeight: '600', lineHeight: 19, color: colors.textPrimary },
});
