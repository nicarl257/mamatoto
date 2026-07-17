import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, RefreshControl, ScrollView,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { Bell, Siren, RefreshCw, PhoneCall, Pill, History } from 'lucide-react-native';
import { getMotherMe, fetchReadings, triggerEmergency } from '../services/api';
import { setLocationEmergencyMode } from '../services/locationTracking';
import { getStepTrackingStatus } from '../services/stepTracking';
import { colors, radius, spacing, cardShadow, vitalStateColors } from '../theme';
import { getBabyDevelopment, formatFetalWeight } from '../data/babyDevelopment';
import { getRiskStatus, vitalState } from '../utils/pregnancy';

// One small type scale instead of a dozen near-duplicate sizes (11.5, 12,
// 12.5, 13...) scattered per style everything that isn't the greeting or
// a headline number/value reads at one of these three sizes.
const FONT = { heading: 16, body: 14, caption: 12 };

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

function timeOfDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function timeAgo(ts) {
  if (!ts) return 'No data yet';
  const diffMs = Date.now() - new Date(ts).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const d = new Date(ts);
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function VitalCard({ icon, label, value, unit, state, updated }) {
  const c = vitalStateColors[state || 'empty'];
  return (
    <View style={[st.vitalCard, { backgroundColor: c.bg, borderColor: c.border }]}>
      <View style={st.vitalTopRow}>
        <Text style={st.vitalIcon}>{icon}</Text>
        {state !== 'empty' && (
          <View style={[st.badge, { backgroundColor: c.text }]}>
            <Text style={st.badgeText}>{state === 'normal' ? 'Normal' : c.label}</Text>
          </View>
        )}
      </View>
      <Text style={[st.vitalValue, { color: c.text }]}>
        {value != null ? value : '--'}
        {value != null && unit ? <Text style={st.vitalUnit}> {unit}</Text> : null}
      </Text>
      <Text style={st.vitalLabel}>{label}</Text>
      <Text style={st.vitalUpdated}>{value != null ? updated : 'No data yet'}</Text>
    </View>
  );
}

// Same bg + border card treatment as VitalCard below, just without a value/
// state - keeps Quick Actions and Latest Vitals reading as one visual system
// instead of two different card styles on the same screen.
function QuickAction({ icon: Icon, label, bg, border, onPress }) {
  return (
    <TouchableOpacity
      style={[st.quickAction, { backgroundColor: bg, borderColor: border }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Icon color={colors.textPrimary} size={22} strokeWidth={2} />
      <Text style={st.quickActionLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function DashboardScreen({ onLogout, navigation }) {
  const [mother, setMother] = useState(null);
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getMotherMe()
      .then(setMother)
      .catch((err) => setError(err?.response?.data?.message || err.message || 'Unable to load your profile.'));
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
  }, [mother, load]);

  // Switches locationTracking's GPS ping interval from every 2h to every
  // 3min the moment a reading crosses the same thresholds used for alerts.
  // Must run before the early returns below (hooks can't be conditional).
  useEffect(() => {
    setLocationEmergencyMode(getRiskStatus(readings[0]) === 'attention');
  }, [readings]);

  // Polls the same live counter the Explore tab shows (stepTracking.js),
  // instead of re-deriving a separate total from a one-off readings fetch -
  // so both screens always agree and this updates without a pull-to-refresh.
  const [stepsToday, setStepsToday] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStepsToday(getStepTrackingStatus().stepsToday), 4000);
    return () => clearInterval(id);
  }, []);

  if (error) {
    return (
      <View style={[st.shell, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
        <Text style={{ color: colors.coral, textAlign: 'center' }}>{error}</Text>
      </View>
    );
  }

  if (!mother) {
    return <View style={st.shell}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;
  }

  const latest = readings[0] || {};
  // "Brenda Kamikazi" -> "Brenda K." - first name plus last name's initial.
  const nameParts = (mother.name || '').trim().split(/\s+/).filter(Boolean);
  const displayName = nameParts.length > 1
    ? `${nameParts[0]} ${nameParts[nameParts.length - 1][0]}.`
    : nameParts[0] || 'there';
  const risk = getRiskStatus(latest);
  const baby = getBabyDevelopment(mother.weekOfPregnancy);
  // Mirrors the server's visitReminders window (backend/services/visitReminders.js)
  // so the in-app highlight and the SMS reminder agree on what counts as "soon".
  const daysUntilVisit = mother.nextVisitDate
    ? Math.ceil((new Date(mother.nextVisitDate) - Date.now()) / (24 * 60 * 60 * 1000))
    : null;
  const visitUrgency = daysUntilVisit == null ? null : daysUntilVisit < 0 ? 'overdue' : daysUntilVisit <= 3 ? 'soon' : null;
  const emergencyPhone = mother.assignedClinician?.phone || mother.assignedCHW?.phone;
  const hasAlerts = readings.slice(0, 5).some((r) => r.alerts?.length);

  function callMidwife() {
    if (!emergencyPhone) {
      Alert.alert('No contact on file', 'Your facility has not assigned a clinician or CHW contact yet.');
      return;
    }
    Linking.openURL(`tel:${emergencyPhone}`);
  }

  function notifyStaffOfEmergency() {
    // Fire-and-forget - must never block or fail the actual phone call.
    triggerEmergency().catch((err) => console.warn('Emergency signal failed:', err.message));
  }

  function callSOS() {
    if (!emergencyPhone) {
      notifyStaffOfEmergency();
      Alert.alert('No emergency contact on file', 'Your care team has been notified. Please also contact your health facility directly.');
      return;
    }
    Alert.alert('Emergency call', `Call ${mother.assignedClinician?.name || mother.assignedCHW?.name || 'your care team'} now?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Call', style: 'destructive', onPress: () => { notifyStaffOfEmergency(); Linking.openURL(`tel:${emergencyPhone}`); } },
    ]);
  }

  return (
    <ScrollView
      style={st.shell}
      contentContainerStyle={{ paddingBottom: 110 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={[colors.primary]} />
      }
    >
      {/* Header */}
      <View style={st.header}>
        <View style={st.headerTopRow}>
          <TouchableOpacity style={st.avatar} onPress={() => navigation?.navigate?.('Profile')} activeOpacity={0.8}>
            <Text style={st.avatarText}>{initials(mother.name)}</Text>
          </TouchableOpacity>

          <View style={st.headerIcons}>
            <TouchableOpacity style={st.iconBtn} onPress={() => navigation?.navigate?.('Alerts')}>
              <Bell color={colors.textPrimary} size={23} strokeWidth={2} />
              {hasAlerts && <View style={st.notifDot} />}
            </TouchableOpacity>
            <TouchableOpacity style={[st.iconBtn, st.sosIconBtn]} onPress={callSOS}>
              <Siren color={colors.coral} size={23} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>

        <Text style={st.greetingSub}>{timeOfDayGreeting()}</Text>
        <Text style={st.greetingName}>{displayName}</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 60 }} />
      ) : (
        <>
          {/* Pregnancy summary card */}
          <View style={st.summaryCard}>
            <View style={st.summaryTopRow}>
              <Text style={st.summaryWeek}>Week {mother.weekOfPregnancy ?? '?'}</Text>
              <View style={[st.riskBadge, risk === 'attention' ? st.riskBadgeAttention : st.riskBadgeNormal]}>
                <Text style={[st.riskBadgeText, { color: risk === 'attention' ? '#C43A2D' : colors.primaryDark }]}>
                  {risk === 'attention' ? 'Needs Attention' : risk === 'unknown' ? 'No data yet' : 'Normal'}
                </Text>
              </View>
            </View>

            {baby && (
              <Text style={st.summaryBaby}>
                <Text style={{ fontWeight: '700' }}>
                  {[
                    baby.weightG != null && `Est. weight ${formatFetalWeight(baby.weightG)}`,
                    `Length ${baby.lengthCm} cm`,
                  ].filter(Boolean).join(' · ')}
                </Text>
                {'. '}{baby.note}
              </Text>
            )}

            {/* Only the clinician's actual scheduled date - no guessed fallback */}
            {mother.nextVisitDate && (
              <>
                <View style={st.summaryDivider} />
                <View style={[
                  st.summaryRow,
                  visitUrgency === 'overdue' && st.summaryRowOverdue,
                  visitUrgency === 'soon' && st.summaryRowSoon,
                ]}>
                  <Text style={[
                    st.summaryRowText,
                    visitUrgency === 'overdue' && st.summaryRowTextOverdue,
                    visitUrgency === 'soon' && st.summaryRowTextSoon,
                  ]}>
                    <Text style={st.summaryRowLabel}>NEXT VISIT</Text>
                    {visitUrgency === 'overdue'
                      ? ` was due ${new Date(mother.nextVisitDate).toLocaleDateString([], { month: 'long', day: 'numeric' })} - please book soon`
                      : `: ${new Date(mother.nextVisitDate).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}`}
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* Quick actions */}
          <View style={st.quickActionsCard}>
            <Text style={st.cardSectionTitle}>Quick Actions</Text>
            <View style={st.quickActionsRow}>
              <QuickAction icon={RefreshCw} label="Sync Device" bg={colors.primaryLight} border="#BFE6DF" onPress={() => navigation?.navigate?.('Device')} />
              <QuickAction icon={PhoneCall} label="Call Midwife" bg={colors.softBlue} border="#C7DBFA" onPress={callMidwife} />
              <QuickAction icon={Pill} label="Medication" bg={colors.amberLight} border="#F6D9A6" onPress={() => navigation?.navigate?.('Medication')} />
              <QuickAction icon={History} label="History" bg={colors.mint} border="#B8E0D4" onPress={() => navigation?.navigate?.('History')} />
            </View>
          </View>

          {/* Latest vitals */}
          <View style={st.vitalsCard}>
            <Text style={st.cardSectionTitle}>Latest Vitals</Text>
            <View style={st.vitalsGrid}>
              <VitalCard icon="❤️" label="Heart Rate" unit="bpm" value={latest.heartRate} state={vitalState(latest.heartRate, 'heartRate')} updated={timeAgo(latest.timestamp)} />
              <VitalCard icon="🩸" label="Blood Pressure" value={latest.bloodPressure ?? null} state={latest.bloodPressure ? 'normal' : 'empty'} updated={timeAgo(latest.timestamp)} />
              <VitalCard icon="🫁" label="Blood Oxygen" unit="%" value={latest.bloodOxygen} state={vitalState(latest.bloodOxygen, 'bloodOxygen')} updated={timeAgo(latest.timestamp)} />
              <VitalCard icon="🚶" label="Steps Today" value={stepsToday > 0 ? stepsToday.toLocaleString() : null} state={stepsToday > 0 ? 'normal' : 'empty'} updated="Since midnight" />
              <VitalCard icon="😴" label="Sleep" unit="hrs" value={latest.sleepHours} state={latest.sleepHours != null ? 'normal' : 'empty'} updated={timeAgo(latest.timestamp)} />
            </View>
          </View>

          {/* Recent readings */}
          <View style={st.recentHeadRow}>
            <Text style={st.sectionTitle}>Recent Readings</Text>
            {readings.length > 0 && (
              <TouchableOpacity onPress={() => navigation?.navigate?.('History')}>
                <Text style={st.viewAllLink}>View all</Text>
              </TouchableOpacity>
            )}
          </View>

          {readings.length === 0 ? (
            <Text style={st.noReadings}>No readings yet. Sync your watch to see data here.</Text>
          ) : (
            <View style={st.timeline}>
              {readings.slice(0, 6).map((r, i) => (
                <View key={r._id || i} style={st.timelineRow}>
                  <View style={st.timelineDot} />
                  <View style={{ flex: 1 }}>
                    <Text style={st.timelineTime}>{timeAgo(r.timestamp)}</Text>
                    <View style={st.timelineVitals}>
                      {r.heartRate != null && <Text style={st.rv}>❤️ {r.heartRate} bpm</Text>}
                      {r.bloodOxygen != null && <Text style={st.rv}>🫁 {r.bloodOxygen}%</Text>}
                      {r.bodyTemperature != null && <Text style={st.rv}>🌡 {r.bodyTemperature}°C</Text>}
                      {r.stressLevel != null && <Text style={st.rv}>😌 {r.stressLevel}/100</Text>}
                    </View>
                  </View>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },

  header: {
    paddingHorizontal: spacing.md, paddingTop: 44, paddingBottom: 28,
  },
  headerTopRow: {
    // 'flex-start', not 'center': the avatar (84) is taller than the icon
    // buttons (50), so centering them left the avatar's top edge poking up
    // above the icons' top edge instead of lining up with it.
    flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between',
  },
  avatar: {
    width: 84, height: 84, borderRadius: 42, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', marginLeft: 10,
  },
  avatarText: { fontSize: 27, fontWeight: '700', color: colors.white },
  headerIcons: { flexDirection: 'row', gap: 18 },
  iconBtn: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  sosIconBtn: { backgroundColor: colors.coralLight },
  notifDot: {
    position: 'absolute', top: 10, right: 11, width: 9, height: 9,
    borderRadius: 4.5, backgroundColor: colors.coral, borderWidth: 1.5, borderColor: colors.white,
  },
  // marginLeft matches the avatar's own marginLeft (10) so both align to
  // the same left edge, instead of the text starting further left than it.
  greetingSub: { fontSize: 40, fontWeight: '800', color: colors.textSecondary, marginTop: 32, lineHeight: 44, marginLeft: 10 },
  // Same marginLeft as greetingSub - flush with it, not indented further.
  greetingName: { fontSize: 24, fontWeight: '700', color: colors.textPrimary, lineHeight: 28, marginTop: 4, marginLeft: 10 },

  summaryCard: {
    marginHorizontal: spacing.md, backgroundColor: colors.white, borderRadius: radius.lg,
    padding: spacing.lg, ...cardShadow,
  },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Same size/weight as cardSectionTitle below - "Week 40" is this card's
  // title exactly like "Quick Actions"/"Latest Vitals" are theirs.
  summaryWeek: { fontSize: FONT.heading, fontWeight: '700', color: colors.textPrimary },
  riskBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  riskBadgeNormal: { backgroundColor: colors.primaryLight },
  riskBadgeAttention: { backgroundColor: colors.coralLight },
  riskBadgeText: { fontSize: FONT.body, fontWeight: '700' },
  summaryBaby: { fontSize: FONT.body, color: colors.textSecondary, lineHeight: 21, marginTop: 10 },
  summaryDivider: { height: 1, backgroundColor: colors.border, marginVertical: 14 },
  summaryRow: {
    flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: radius.sm,
  },
  // Visit within 3 days (matches backend visitReminders.REMINDER_WINDOW_DAYS)
  summaryRowSoon: { backgroundColor: colors.amberLight },
  summaryRowOverdue: { backgroundColor: colors.coralLight },
  summaryRowText: { flex: 1, fontSize: FONT.body, color: colors.textSecondary, lineHeight: 19 },
  summaryRowLabel: { fontWeight: '800' },
  summaryRowTextSoon: { color: '#A9701C', fontWeight: '700' },
  summaryRowTextOverdue: { color: '#C43A2D', fontWeight: '700' },

  sectionTitle: { fontSize: FONT.heading, fontWeight: '700', color: colors.textPrimary, marginLeft: spacing.md, marginTop: spacing.lg, marginBottom: spacing.sm },
  // Same type style as sectionTitle, but for titles living inside a card
  // (Quick Actions, Latest Vitals) - the card's own padding/marginTop
  // already provides the spacing sectionTitle would otherwise add.
  cardSectionTitle: { fontSize: FONT.heading, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm },

  vitalsCard: {
    marginHorizontal: spacing.md, marginTop: spacing.lg, backgroundColor: colors.white,
    borderRadius: radius.lg, padding: spacing.lg, ...cardShadow,
  },
  vitalsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  // Fixed width + justifyContent:'space-between' on the row, instead of
  // percentage margins - percentage margin/width combos don't reliably
  // resolve to two even columns once nested inside a padded card.
  vitalCard: {
    width: '48%', marginBottom: 12, borderRadius: radius.md, padding: 14, borderWidth: 1.5,
  },
  vitalTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vitalIcon: { fontSize: 20 },
  badge: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 8 },
  badgeText: { fontSize: FONT.caption, fontWeight: '700', color: colors.white },
  vitalValue: { fontSize: 22, fontWeight: '800', marginTop: 10 },
  vitalUnit: { fontSize: FONT.body, fontWeight: '400' },
  vitalLabel: { fontSize: FONT.body, color: colors.textSecondary, marginTop: 2, fontWeight: '600' },
  vitalUpdated: { fontSize: FONT.caption, color: colors.textMuted, marginTop: 6 },

  quickActionsCard: {
    marginHorizontal: spacing.md, marginTop: spacing.lg, backgroundColor: colors.white,
    borderRadius: radius.lg, padding: spacing.lg, ...cardShadow,
  },
  quickActionsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  quickAction: {
    alignItems: 'center', justifyContent: 'center', width: '23%',
    borderRadius: radius.md, borderWidth: 1.5, paddingVertical: 14, paddingHorizontal: 4,
  },
  quickActionLabel: { fontSize: FONT.caption, color: colors.textSecondary, marginTop: 8, fontWeight: '600', textAlign: 'center' },

  recentHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: spacing.md },
  viewAllLink: { fontSize: FONT.body, color: colors.primary, fontWeight: '700', marginTop: spacing.lg },

  noReadings: { textAlign: 'center', color: colors.textMuted, marginTop: 24, fontSize: FONT.body, paddingHorizontal: 32, lineHeight: 22 },

  timeline: { paddingHorizontal: spacing.md },
  timelineRow: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: radius.sm, padding: 14, marginBottom: 10, ...cardShadow },
  timelineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 5, marginRight: 10 },
  timelineTime: { fontSize: FONT.body, color: colors.textSecondary, fontWeight: '700', marginBottom: 6 },
  timelineVitals: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rv: { fontSize: FONT.body, color: colors.textPrimary },
});
