import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { setupHealthConnect, readHealthData } from '../services/healthConnect';
import { fetchMothers } from '../services/api';
import { API_BASE_URL, SYNC_INTERVAL_MS } from '../config';
import { getToken, getLastSync, setLastSync, getMyProfileId } from '../services/storage';

const DEVICE_KEY = 'oraDeviceNumber';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

export default function SyncTab() {
  // 'idle' | 'connecting' | 'ready' | 'unavailable'
  const [hcStatus, setHcStatus] = useState('idle');
  const [syncing, setSyncing] = useState(false);

  const [deviceNumber, setDeviceNumber] = useState(null);
  const [deviceInput, setDeviceInput] = useState('');

  const [mothers, setMothers] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [myProfile, setMyProfile] = useState(null);
  const [loadingMothers, setLoadingMothers] = useState(false);

  const [lastSyncTime, setLastSyncTime] = useState(null);
  const [syncCount, setSyncCount] = useState(0);

  const intervalRef = useRef(null);
  const isSyncingRef = useRef(false);
  const deviceRef = useRef(null);

  // Load stored device number and patient profile on mount
  useEffect(() => {
    AsyncStorage.getItem(DEVICE_KEY).then((dev) => {
      if (dev) { setDeviceNumber(dev); deviceRef.current = dev; }
    });
    getMyProfileId().then((id) => {
      if (id) setSelectedId(id);
    });
  }, []);

  async function saveDevice() {
    const num = deviceInput.trim().toUpperCase();
    if (!num) {
      Alert.alert('Device number', 'Please enter your MamaToto Link device number (e.g. MTL-NS-3)');
      return;
    }
    await AsyncStorage.setItem(DEVICE_KEY, num);
    deviceRef.current = num;
    setDeviceNumber(num);
  }

  async function connectHC() {
    setHcStatus('connecting');
    try {
      await setupHealthConnect();

      // Load patient list BEFORE setting status to ready
      // so the auto-sync effect has selectedId ready
      setLoadingMothers(true);
      const list = await fetchMothers();
      setMothers(list);

      // Auto-select patient profile if stored
      const profileId = await getMyProfileId();
      let autoId = null;
      if (profileId) {
        const found = list.find((m) => m._id === profileId);
        if (found) { setMyProfile(found); autoId = profileId; }
      }
      if (!autoId && list.length > 0) autoId = list[0]._id;
      if (autoId) setSelectedId(autoId);

      // Set ready only after data is loaded
      setHcStatus('ready');
    } catch (err) {
      setHcStatus('unavailable');
      Alert.alert('Health Connect', err.message ?? String(err));
    } finally {
      setLoadingMothers(false);
    }
  }

  // Stable doSync — uses refs so it never needs to be recreated
  const doSync = useCallback(async (motherId) => {
    if (!motherId || isSyncingRef.current) return;
    isSyncingRef.current = true;
    setSyncing(true);
    try {
      const lastStr = await getLastSync(motherId);
      const since = lastStr
        ? new Date(lastStr)
        : new Date(Date.now() - 60 * 60 * 1000);
      const readings = await readHealthData(since);
      if (readings.length === 0) return;

      const token = await getToken();
      const apiInst = axios.create({
        baseURL: API_BASE_URL,
        timeout: 12000,
        headers: { Authorization: `Bearer ${token}` },
      });

      let synced = 0;
      for (const r of readings) {
        try {
          await apiInst.post('/health', {
            motherId,
            source: 'health_connect',
            ...(deviceRef.current ? { device: deviceRef.current } : {}),
            ...r,
          });
          synced++;
        } catch (_) {}
      }
      await setLastSync(motherId, new Date().toISOString());
      setSyncCount((c) => c + synced);
      setLastSyncTime(new Date());
    } catch (err) {
      console.warn('[sync]', err.message);
    } finally {
      isSyncingRef.current = false;
      setSyncing(false);
    }
  }, []); // stable — no hcStatus dependency avoids infinite loop

  // Start/restart interval only when selectedId changes or HC first becomes ready
  const isReady = hcStatus === 'ready';
  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (!isReady || !selectedId) return;
    doSync(selectedId);
    intervalRef.current = setInterval(() => doSync(selectedId), SYNC_INTERVAL_MS);
    return () => clearInterval(intervalRef.current);
  }, [selectedId, isReady, doSync]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={s.shell}>
      <View style={s.header}>
        <Text style={s.headerTitle}>Watch Sync</Text>
        <Text style={s.headerSub}>Oraimo → OHealth → Health Connect → Dashboard</Text>
      </View>

      {/* Step 1: Enter device number */}
      {!deviceNumber ? (
        <View style={s.setupBox}>
          <Text style={s.setupTitle}>Set up your watch</Text>
          <Text style={s.setupSub}>
            Enter your MamaToto Link device ID. You can find it on the label of your device.
          </Text>
          <TextInput
            style={s.deviceInput}
            placeholder="e.g. MTL-NS-3"
            placeholderTextColor="#94a3b8"
            autoCapitalize="characters"
            value={deviceInput}
            onChangeText={setDeviceInput}
            returnKeyType="done"
            onSubmitEditing={saveDevice}
          />
          <TouchableOpacity style={s.primaryBtn} onPress={saveDevice}>
            <Text style={s.primaryBtnText}>Save & Continue</Text>
          </TouchableOpacity>
        </View>

      /* Step 2: Connect Health Connect */
      ) : hcStatus === 'idle' || hcStatus === 'unavailable' ? (
        <View style={s.setupBox}>
          <View style={s.deviceBadge}>
            <Text style={s.deviceBadgeText}>⌚ {deviceNumber}</Text>
            <TouchableOpacity onPress={() => { setDeviceNumber(null); setDeviceInput(''); }}>
              <Text style={s.changeText}>Change</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.setupTitle}>Connect to Health Connect</Text>
          <Text style={s.setupSub}>
            Make sure your watch is synced in OHealth, then tap below to grant Health Connect permissions.
          </Text>
          <TouchableOpacity style={s.primaryBtn} onPress={connectHC}>
            <Text style={s.primaryBtnText}>
              {hcStatus === 'unavailable' ? 'Retry Connection' : 'Connect Health Connect'}
            </Text>
          </TouchableOpacity>
        </View>

      /* Connecting spinner */
      ) : hcStatus === 'connecting' ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color="#0f766e" />
          <Text style={s.centerText}>Connecting to Health Connect…</Text>
          <Text style={s.centerSub}>Grant permissions when prompted</Text>
        </View>

      /* Step 3: Ready — sync UI */
      ) : (
        <>
          {/* Status */}
          <View style={[s.statusBanner, syncing && s.statusBannerSyncing]}>
            {syncing
              ? <><ActivityIndicator color="#2563eb" size="small" />
                  <Text style={[s.statusText, { color: '#2563eb' }]}>  Syncing…</Text></>
              : <><View style={s.greenDot} />
                  <Text style={s.statusText}>
                    {lastSyncTime
                      ? `Last sync ${lastSyncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${syncCount} readings`
                      : 'Connected — first sync in progress'}
                  </Text></>
            }
          </View>

          {/* Device info */}
          <View style={s.infoRow}>
            <Text style={s.infoLabel}>⌚ {deviceNumber}</Text>
            <Text style={s.infoDot}>·</Text>
            <Text style={s.infoLabel}>Auto-sync every minute</Text>
          </View>

          {/* Patient: show only their profile, or list if not set */}
          {myProfile ? (
            <View style={s.profileCard}>
              <View style={s.avatar}>
                <Text style={s.avatarText}>{initials(myProfile.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.profileName}>{myProfile.name}</Text>
                <Text style={s.profileSub}>Week {myProfile.weekOfPregnancy ?? '?'} · Age {myProfile.age ?? '?'}</Text>
              </View>
              <View style={s.activeBadge}><Text style={s.activeBadgeText}>Syncing</Text></View>
            </View>
          ) : (
            <>
              <Text style={s.sectionLabel}>Syncing for patient</Text>
              {loadingMothers
                ? <ActivityIndicator color="#0f766e" style={{ margin: 20 }} />
                : <FlatList
                    data={mothers}
                    keyExtractor={(m) => m._id}
                    contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
                    renderItem={({ item }) => {
                      const sel = item._id === selectedId;
                      return (
                        <TouchableOpacity
                          style={[s.motherRow, sel && s.motherRowSel]}
                          onPress={() => setSelectedId(item._id)}
                        >
                          <View style={[s.avatar, sel && s.avatarSel]}>
                            <Text style={s.avatarText}>{initials(item.name)}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[s.motherName, sel && s.motherNameSel]}>{item.name}</Text>
                            <Text style={s.motherSub}>Week {item.weekOfPregnancy ?? '?'} · Age {item.age ?? '?'}</Text>
                          </View>
                          {sel && <View style={s.activeBadge}><Text style={s.activeBadgeText}>Syncing</Text></View>}
                        </TouchableOpacity>
                      );
                    }}
                  />
              }
            </>
          )}

          <TouchableOpacity
            style={[s.syncBtn, syncing && s.syncBtnDisabled]}
            onPress={() => doSync(selectedId)}
            disabled={syncing || !selectedId}
          >
            <Text style={s.syncBtnText}>{syncing ? 'Syncing…' : 'Sync now'}</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdfa' },
  header: { backgroundColor: '#0f766e', padding: 20, paddingTop: 16 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  headerSub: { fontSize: 11, color: 'rgba(255,255,255,0.75)', marginTop: 3 },

  setupBox: {
    margin: 24, backgroundColor: '#fff', borderRadius: 16, padding: 24,
    elevation: 3, alignItems: 'center',
  },
  setupTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 10, textAlign: 'center' },
  setupSub: { fontSize: 13, color: '#64748b', textAlign: 'center', lineHeight: 20, marginBottom: 20 },
  deviceInput: {
    alignSelf: 'stretch', borderWidth: 1.5, borderColor: '#cbd5e1', borderRadius: 10,
    padding: 14, fontSize: 16, color: '#0f172a', textAlign: 'center',
    letterSpacing: 1, marginBottom: 14,
  },
  primaryBtn: {
    alignSelf: 'stretch', backgroundColor: '#0f766e', borderRadius: 12,
    paddingVertical: 14, alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  deviceBadge: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    alignSelf: 'stretch', backgroundColor: '#f0fdfa', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 10, marginBottom: 20,
    borderWidth: 1, borderColor: '#99f6e4',
  },
  deviceBadgeText: { fontSize: 14, fontWeight: '700', color: '#0f766e' },
  changeText: { fontSize: 12, color: '#64748b', fontWeight: '600' },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  centerText: { marginTop: 16, color: '#0f172a', fontSize: 15, fontWeight: '600' },
  centerSub: { marginTop: 6, color: '#64748b', fontSize: 13 },

  statusBanner: {
    flexDirection: 'row', alignItems: 'center', margin: 16, padding: 14,
    backgroundColor: '#f0fdf4', borderRadius: 12, borderWidth: 1, borderColor: '#bbf7d0',
  },
  statusBannerSyncing: { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
  greenDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#16a34a', marginRight: 10 },
  statusText: { fontSize: 13, fontWeight: '600', color: '#15803d', flex: 1 },

  infoRow: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16,
    marginBottom: 12, gap: 8,
  },
  infoLabel: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  infoDot: { color: '#cbd5e1' },

  profileCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 12, marginHorizontal: 16, padding: 14, elevation: 2,
    borderWidth: 2, borderColor: '#0f766e',
  },

  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#475569', marginLeft: 16, marginBottom: 8 },

  motherRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 12, padding: 14, marginBottom: 8, elevation: 1,
    borderWidth: 2, borderColor: 'transparent',
  },
  motherRowSel: { borderColor: '#0f766e', backgroundColor: '#f0fdfa' },

  avatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#e2e8f0',
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  avatarSel: { backgroundColor: '#0f766e' },
  avatarText: { fontSize: 15, fontWeight: '700', color: '#fff' },
  motherName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  motherNameSel: { color: '#0f766e' },
  motherSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  profileName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  profileSub: { fontSize: 12, color: '#64748b', marginTop: 2 },
  activeBadge: { backgroundColor: '#0f766e', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  activeBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  syncBtn: {
    position: 'absolute', bottom: 20, left: 16, right: 16,
    backgroundColor: '#0f766e', borderRadius: 12, padding: 16, alignItems: 'center', elevation: 4,
  },
  syncBtnDisabled: { backgroundColor: '#94a3b8' },
  syncBtnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
