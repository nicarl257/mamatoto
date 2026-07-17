import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { useMiBandDevice } from '../services/miBandBle';
import { getMotherMe } from '../services/api';
import { colors, radius, spacing, cardShadow } from '../theme';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

export default function MiBandSyncScreen() {
  const [selectedId, setSelectedId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [keyInput, setKeyInput] = useState('');
  const [keyError, setKeyError] = useState('');
  const [savingKey, setSavingKey] = useState(false);

  const {
    status, error, deviceName, liveVitals, lastSync, hasPairingKey,
    connect, disconnect, savePairingKey, forgetPairingKey,
  } = useMiBandDevice(selectedId);

  useEffect(() => {
    getMotherMe()
      .then((me) => { setMyProfile(me); setSelectedId(me._id); })
      .catch(() => {})
      .finally(() => setLoadingProfile(false));
  }, []);

  const isBusy = status === 'scanning' || status === 'connecting' || status === 'authenticating';
  const isConnected = status === 'connected';

  const handleSaveKey = async () => {
    setKeyError('');
    setSavingKey(true);
    try {
      await savePairingKey(keyInput);
      setKeyInput('');
    } catch (err) {
      setKeyError(err.message || 'Invalid pairing key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleForgetKey = async () => {
    await forgetPairingKey();
    setKeyInput('');
    setKeyError('');
  };

  return (
    <View style={s.shell}>
      <View style={s.header}>
        <Text style={s.headerTitle}>Vitals Device</Text>
        <Text style={s.headerSub}>Xiaomi Mi Band 4 → Bluetooth → Dashboard</Text>
      </View>

      {loadingProfile ? (
        <ActivityIndicator color={colors.primary} style={{ margin: 20 }} />
      ) : myProfile ? (
        <View style={s.profileCard}>
          <View style={s.avatar}><Text style={s.avatarText}>{initials(myProfile.name)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={s.profileName}>{myProfile.name}</Text>
            <Text style={s.profileSub}>Week {myProfile.weekOfPregnancy ?? '?'} · Age {myProfile.age ?? '?'}</Text>
          </View>
        </View>
      ) : null}

      {!hasPairingKey ? (
        <View style={s.deviceBox}>
          <Text style={s.setupTitle}>Pair your Mi Band 4</Text>
          <Text style={s.setupSub}>
            Mi Band 4 needs a one-time pairing key before it will talk to this app. Pair it with
            the Mi Fit or Zepp app first, then extract the key (32 hex characters) with a tool like{' '}
            huami-token and paste it below.
          </Text>
          <TextInput
            style={s.keyInput}
            placeholder="e.g. 46fec12c98382d3aa1bd8b4f6c8e0a1b"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            value={keyInput}
            onChangeText={setKeyInput}
          />
          {keyError ? <Text style={s.errorText}>{keyError}</Text> : null}
          <TouchableOpacity
            style={[s.primaryBtn, (savingKey || !keyInput.trim()) && s.primaryBtnDisabled]}
            onPress={handleSaveKey}
            disabled={savingKey || !keyInput.trim()}
          >
            <Text style={s.primaryBtnText}>{savingKey ? 'Saving...' : 'Save Pairing Key'}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={s.deviceBox}>
          {!isConnected ? (
            <>
              <Text style={s.setupTitle}>
                {status === 'scanning' ? 'Scanning for band...'
                  : status === 'connecting' ? 'Connecting...'
                  : status === 'authenticating' ? 'Authenticating...'
                  : 'Connect your Mi Band 4'}
              </Text>
              <Text style={s.setupSub}>
                Turn on the band and keep it near your phone, then tap connect. Close the Mi Fit /
                Zepp app first so it doesn't hold the Bluetooth connection.
              </Text>
              {isBusy && <ActivityIndicator color={colors.primary} style={{ marginBottom: 14 }} />}
              {error ? <Text style={s.errorText}>{error}</Text> : null}
              <TouchableOpacity
                style={[s.primaryBtn, (isBusy || !selectedId) && s.primaryBtnDisabled]}
                onPress={connect}
                disabled={isBusy || !selectedId}
              >
                <Text style={s.primaryBtnText}>{isBusy ? 'Working...' : 'Connect Device'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.forgetKeyBtn} onPress={handleForgetKey}>
                <Text style={s.forgetKeyText}>Use a different pairing key</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <View style={s.connectedRow}>
                <View style={s.greenDot} />
                <Text style={s.connectedText}>{deviceName || 'Mi Band 4'} connected</Text>
              </View>

              <View style={s.vitalsRow}>
                <View style={s.vitalChip}>
                  <Text style={s.vitalValue}>{liveVitals.heartRate ?? '--'}</Text>
                  <Text style={s.vitalLabel}>Heart Rate (bpm)</Text>
                </View>
                <View style={s.vitalChip}>
                  <Text style={s.vitalValue}>
                    {liveVitals.battery !== undefined ? `${liveVitals.battery}%` : '--'}
                  </Text>
                  <Text style={s.vitalLabel}>{liveVitals.charging ? 'Battery (charging)' : 'Battery'}</Text>
                </View>
              </View>

              <Text style={s.syncText}>
                {lastSync ? `Last synced ${lastSync.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Waiting for first reading...'}
              </Text>

              <TouchableOpacity style={s.disconnectBtn} onPress={disconnect}>
                <Text style={s.disconnectBtnText}>Disconnect</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  headerTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },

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

  keyInput: {
    alignSelf: 'stretch', borderWidth: 1, borderColor: '#DDE3E1', borderRadius: radius.sm,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.textPrimary,
    marginBottom: 14,
  },

  primaryBtn: {
    alignSelf: 'stretch', backgroundColor: colors.primary, borderRadius: radius.sm,
    paddingVertical: 14, alignItems: 'center',
  },
  primaryBtnDisabled: { backgroundColor: colors.textMuted },
  primaryBtnText: { color: colors.white, fontWeight: '700', fontSize: 15 },

  forgetKeyBtn: { marginTop: 14, paddingVertical: 6 },
  forgetKeyText: { color: colors.textSecondary, fontSize: 12.5, textDecorationLine: 'underline' },

  connectedRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  greenDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginRight: 8 },
  connectedText: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },

  vitalsRow: { flexDirection: 'row', gap: 12, marginBottom: 14, alignSelf: 'stretch' },
  vitalChip: {
    flex: 1, backgroundColor: colors.primaryLight, borderRadius: radius.sm, borderWidth: 1,
    borderColor: '#BFE6DF', paddingVertical: 16, alignItems: 'center',
  },
  vitalValue: { fontSize: 26, fontWeight: '800', color: colors.primaryDark },
  vitalLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 4, fontWeight: '600' },

  syncText: { fontSize: 12, color: colors.textSecondary, marginBottom: 16 },

  disconnectBtn: {
    alignSelf: 'stretch', backgroundColor: colors.coralLight, borderRadius: radius.sm,
    paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#FFC9C3',
  },
  disconnectBtnText: { color: '#C43A2D', fontWeight: '700', fontSize: 14 },
});
