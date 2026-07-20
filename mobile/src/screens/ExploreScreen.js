import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MapPin, TriangleAlert } from 'lucide-react-native';
import { getTrackingStatus } from '../services/locationTracking';
import { DANGER_SIGNS } from '../data/dangerSigns';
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

  // Runs in the background independent of this screen - poll rather than
  // push, so this just reflects whatever's actually happening.
  useEffect(() => {
    const id = setInterval(() => setLocationStatus(getTrackingStatus()), 4000);
    return () => clearInterval(id);
  }, []);

  const locationLine = !locationStatus.isRunning
    ? 'Not running'
    : locationStatus.lastPingError
      ? `Last attempt failed: ${locationStatus.lastPingError}`
      : locationStatus.lastPingAt
        ? `Active - last sent ${timeAgo(locationStatus.lastPingAt)}`
        : 'Active - sending first location...';

  return (
    <ScrollView style={st.shell} contentContainerStyle={{ paddingBottom: 110 }}>
      <View style={st.header}>
        <Text style={st.headerTitle}>Explore</Text>
        <Text style={st.headerSub}>How MamaToto Link is keeping watch</Text>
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

      <View style={[st.card, st.warningCard]}>
        <View style={st.cardTopRow}>
          <View style={[st.iconWrap, { backgroundColor: colors.coralLight }]}>
            <TriangleAlert color={colors.coral} size={22} strokeWidth={2} />
          </View>
          <Text style={st.cardTitle}>Go to the Hospital Immediately If You Feel...</Text>
        </View>
        <Text style={st.cardNote}>
          Don't wait to see if it passes - if you notice any of these, go to
          your health facility right away or use the SOS button on your
          Home screen.
        </Text>
        {DANGER_SIGNS.map((sign) => (
          <View key={sign.title} style={st.signRow}>
            <View style={st.signDot} />
            <View style={{ flex: 1 }}>
              <Text style={st.signTitle}>{sign.title}</Text>
              <Text style={st.signDescription}>{sign.description}</Text>
            </View>
          </View>
        ))}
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
  statusLine: { fontSize: 14, fontWeight: '700', color: colors.primaryDark, marginTop: 14 },
  statusLineError: { color: colors.coral },
  cardNote: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 8 },

  warningCard: { borderWidth: 1.5, borderColor: colors.coralLight, marginBottom: spacing.lg },
  signRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  signDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.coral, marginTop: 6 },
  signTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  signDescription: { fontSize: 12.5, color: colors.textSecondary, lineHeight: 18, marginTop: 2 },
});
