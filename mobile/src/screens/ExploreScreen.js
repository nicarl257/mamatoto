import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Footprints, MapPin } from 'lucide-react-native';
import { getTrackingStatus } from '../services/locationTracking';
import { getStepTrackingStatus } from '../services/stepTracking';
import { colors, radius, spacing, cardShadow } from '../theme';

function timeAgo(ts) {
  if (!ts) return null;
  const mins = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  return `${Math.round(mins / 60)} hr ago`;
}

export default function ExploreScreen() {
  const [locationStatus, setLocationStatus] = useState(() => getTrackingStatus());
  const [stepStatus, setStepStatus] = useState(() => getStepTrackingStatus());

  // Both services run in the background independent of this screen - poll
  // rather than push, so this just reflects whatever's actually happening.
  // stepStatus.stepsToday is the same live counter the Dashboard polls, so
  // the two screens never disagree.
  useEffect(() => {
    const id = setInterval(() => {
      setLocationStatus(getTrackingStatus());
      setStepStatus(getStepTrackingStatus());
    }, 4000);
    return () => clearInterval(id);
  }, []);

  const locationLine = !locationStatus.isRunning
    ? 'Not running'
    : locationStatus.lastPingError
      ? `Last attempt failed: ${locationStatus.lastPingError}`
      : locationStatus.lastPingAt
        ? `Active - last sent ${timeAgo(locationStatus.lastPingAt)}`
        : 'Active - sending first location...';

  const stepLine = stepStatus.subscribeError
    ? `Sensor error: ${stepStatus.subscribeError}`
    : stepStatus.isCounting
      ? `Counting - ${stepStatus.unflushedSteps} step${stepStatus.unflushedSteps === 1 ? '' : 's'} since last upload`
      : 'Not running';

  // TEMPORARY - lets us read real accelerometer values off Carl's phone
  // without a Metro/USB tether, to calibrate STEP_THRESHOLD_HIGH and the
  // rhythm-lock window against real walking data instead of guessing again.
  // Remove once stepTracking.js's thresholds are confirmed against a device.
  const stepDebugLine = stepStatus.isCounting
    ? `debug: mag ${stepStatus.debugMagnitude?.toFixed(1) ?? '-'} (peak ${stepStatus.debugPeakMagnitude?.toFixed(1) ?? '-'}, threshold 13) - run ${stepStatus.debugRhythmLocked ? 'locked' : stepStatus.debugPendingCount}`
    : null;

  return (
    <ScrollView style={st.shell} contentContainerStyle={{ paddingBottom: 110 }}>
      <View style={st.header}>
        <Text style={st.headerTitle}>Explore</Text>
        <Text style={st.headerSub}>How MamaToto Link is keeping watch</Text>
      </View>

      <View style={st.card}>
        <View style={st.cardTopRow}>
          <View style={[st.iconWrap, { backgroundColor: colors.mint }]}>
            <Footprints color={colors.primaryDark} size={22} strokeWidth={2} />
          </View>
          <Text style={st.cardTitle}>Steps Today</Text>
        </View>
        <Text style={st.bigNumber}>{stepStatus.stepsToday.toLocaleString()}</Text>
        <Text style={[st.statusLine, stepStatus.subscribeError && st.statusLineError]}>{stepLine}</Text>
        <Text style={st.cardNote}>
          Counted from your phone's motion sensor while you carry it with you.
        </Text>
        {stepDebugLine && <Text style={st.debugLine}>{stepDebugLine}</Text>}
      </View>

      <View style={st.card}>
        <View style={st.cardTopRow}>
          <View style={[st.iconWrap, { backgroundColor: colors.softBlue }]}>
            <MapPin color={colors.softBlueText} size={22} strokeWidth={2} />
          </View>
          <Text style={st.cardTitle}>Location Tracking</Text>
        </View>
        <Text style={[st.statusLine, locationStatus.lastPingError && st.statusLineError]}>{locationLine}</Text>
        <Text style={st.cardNote}>
          Your location is sent to your care team every 2 hours, or every
          3 minutes if a vitals reading needs urgent attention - so you can
          be reached quickly in an emergency.
        </Text>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  headerTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },

  card: {
    marginHorizontal: spacing.md, marginTop: spacing.lg, backgroundColor: colors.white,
    borderRadius: radius.lg, padding: spacing.lg, ...cardShadow,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  bigNumber: { fontSize: 34, fontWeight: '800', color: colors.textPrimary, marginTop: 14 },
  statusLine: { fontSize: 14, fontWeight: '700', color: colors.primaryDark, marginTop: 14 },
  statusLineError: { color: colors.coral },
  cardNote: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 8 },
  debugLine: { fontSize: 11, color: colors.textSecondary, marginTop: 8, fontFamily: 'monospace' },
});
