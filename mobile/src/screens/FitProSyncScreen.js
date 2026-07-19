import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { useFitProDevice } from '../services/fitProBle';
import { getMotherMe } from '../services/api';
import { colors, radius, spacing, cardShadow } from '../theme';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

export default function FitProSyncScreen() {
  const [selectedId, setSelectedId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  const { status, error, deviceName, liveVitals, lastSync, connect, disconnect } = useFitProDevice(selectedId);

  useEffect(() => {
    getMotherMe()
      .then((me) => { setMyProfile(me); setSelectedId(me._id); })
      .catch(() => {})
      .finally(() => setLoadingProfile(false));
  }, []);

  const isBusy = status === 'scanning' || status === 'connecting';
  const isConnected = status === 'connected';

  return (
    <View style={s.shell}>
      <View style={s.header}>
        <Text style={s.headerTitle}>Vitals Device</Text>
        <Text style={s.headerSub}>Vitals band → Bluetooth → Dashboard</Text>
      </View>

      {loadingProfile ? (
        <ActivityIndicator color={colors.primary} style={s.profileLoading} />
      ) : myProfile ? (
        <View style={s.profileCard}>
          <View style={s.avatar}><Text style={s.avatarText}>{initials(myProfile.name)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.profileName}>{myProfile.name}</Text>
            <Text style={s.profileSub}>Week {myProfile.weekOfPregnancy ?? '?'} · Age {myProfile.age ?? '?'}</Text>
          </View>
        </View>
      ) : null}

      <View style={s.deviceBox}>
        {!isConnected ? (
          <>
            <Text style={s.setupTitle}>
              {status === 'scanning' ? 'Scanning for band...'
                : status === 'connecting' ? 'Connecting...'
                : 'Connect your vitals band'}
            </Text>
            <Text style={s.setupSub}>
              Turn on the band and keep it near your phone, then tap connect. Close Gadgetbridge
              first so it doesn't hold the Bluetooth connection.
            </Text>
            {isBusy && <ActivityIndicator color={colors.primary} style={s.busyIndicator} />}
            {error ? <Text style={s.errorText}>{error}</Text> : null}
            <TouchableOpacity
              style={[s.primaryBtn, (isBusy || !selectedId) && s.primaryBtnDisabled]}
              onPress={connect}
              disabled={isBusy || !selectedId}
            >
              <Text style={s.primaryBtnText}>{isBusy ? 'Working...' : 'Connect Device'}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={s.connectedRow}>
              <View style={s.greenDot} />
              <Text style={s.connectedText}>{deviceName || 'Device'} connected</Text>
            </View>

            <View style={s.vitalsRow}>
              <View style={s.vitalChip}>
                <Text style={s.vitalValue}>{liveVitals.heartRate ?? '--'}</Text>
                <Text style={s.vitalLabel}>Heart Rate (bpm)</Text>
              </View>
              <View style={s.vitalChip}>
                <Text style={s.vitalValue}>
                  {liveVitals.bloodOxygen !== undefined ? `${liveVitals.bloodOxygen}%` : '--'}
                </Text>
                <Text style={s.vitalLabel}>SpO₂</Text>
              </View>
            </View>
            <View style={s.vitalsRow}>
              <View style={s.vitalChip}>
                <Text style={s.vitalValue}>
                  {liveVitals.bloodPressureSystolic !== undefined && liveVitals.bloodPressureDiastolic !== undefined
                    ? `${liveVitals.bloodPressureSystolic}/${liveVitals.bloodPressureDiastolic}`
                    : '--'}
                </Text>
                <Text style={s.vitalLabel}>Blood Pressure (mmHg)</Text>
              </View>
              <View style={s.vitalChip}>
                <Text style={s.vitalValue}>
                  {liveVitals.battery !== undefined ? `${liveVitals.battery}%` : '--'}
                </Text>
                <Text style={s.vitalLabel}>Battery</Text>
              </View>
            </View>

            <Text style={s.disclaimerText}>
              Blood pressure from wrist sensors is known to be less accurate than a cuff - treat
              it as a rough indicator, not a clinical measurement.
            </Text>

            <Text style={s.syncText}>
              {lastSync ? `Last synced ${lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Waiting for first reading...'}
            </Text>

            <TouchableOpacity style={s.disconnectBtn} onPress={disconnect}>
              <Text style={s.disconnectBtnText}>Disconnect</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  headerTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },

  profileLoading: { margin: 20 },

  profileCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white,
    borderRadius: radius.md, margin: spacing.md, padding: 14, ...cardShadow,
  },
  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  avatarText: { fontSize: 15, fontWeight: '700', color: colors.white },
  profileName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  profileSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },

  deviceBox: {
    margin: spacing.md, backgroundColor: colors.white, borderRadius: radius.lg, padding: 24,
    alignItems: 'center', ...cardShadow,
  },
  setupTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 8, textAlign: 'center' },
  setupSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 18 },
  errorText: { color: colors.coral, fontSize: 13, textAlign: 'center', marginBottom: 14 },
  busyIndicator: { marginBottom: 14 },

  primaryBtn: {
    alignSelf: 'stretch', backgroundColor: colors.primary, borderRadius: radius.sm,
    paddingVertical: 14, alignItems: 'center',
  },
  primaryBtnDisabled: { backgroundColor: colors.textMuted },
  primaryBtnText: { color: colors.white, fontWeight: '700', fontSize: 15 },

  connectedRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  greenDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginRight: 8 },
  connectedText: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },

  vitalsRow: { flexDirection: 'row', gap: 12, marginBottom: 12, alignSelf: 'stretch' },
  vitalChip: {
    flex: 1, backgroundColor: colors.primaryLight, borderRadius: radius.sm, borderWidth: 1,
    borderColor: '#BFE6DF', paddingVertical: 16, alignItems: 'center',
  },
  vitalValue: { fontSize: 22, fontWeight: '800', color: colors.primaryDark },
  vitalLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 4, fontWeight: '600' },

  disclaimerText: { fontSize: 11, color: colors.textMuted, textAlign: 'center', lineHeight: 16, marginBottom: 10, marginTop: 4 },
  syncText: { fontSize: 12, color: colors.textSecondary, marginBottom: 16 },

  disconnectBtn: {
    alignSelf: 'stretch', backgroundColor: colors.coralLight, borderRadius: radius.sm,
    paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#FFC9C3',
  },
  disconnectBtnText: { color: '#C43A2D', fontWeight: '700', fontSize: 14 },
});
