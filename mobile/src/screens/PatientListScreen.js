import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, RefreshControl,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { fetchMothers, fetchLatest, logout } from '../services/api';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

function AlertDot({ alerts }) {
  if (!alerts || alerts.length === 0) return null;
  const high = alerts.some((a) => a.severity === 'high');
  return <View style={[s.dot, { backgroundColor: high ? '#dc2626' : '#f59e0b' }]} />;
}

function PatientCard({ mother, onPress }) {
  const [latest, setLatest] = useState(null);

  useEffect(() => {
    fetchLatest(mother._id)
      .then(setLatest)
      .catch(() => {});
  }, [mother._id]);

  const id = mother._id || mother.id;
  const hasAlerts = latest?.alerts?.length > 0;

  return (
    <TouchableOpacity style={[s.card, hasAlerts && s.cardAlert]} onPress={() => onPress(mother)}>
      <View style={[s.avatar, hasAlerts && s.avatarAlert]}>
        <Text style={s.avatarText}>{initials(mother.name)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={s.nameRow}>
          <Text style={s.name}>{mother.name}</Text>
          <AlertDot alerts={latest?.alerts} />
        </View>
        <Text style={s.sub}>Week {mother.weekOfPregnancy ?? '?'} · Age {mother.age ?? '?'}</Text>
        {latest ? (
          <View style={s.quickVitals}>
            {latest.heartRate != null && (
              <Text style={s.pill}>❤️ {latest.heartRate} bpm</Text>
            )}
            {latest.bloodOxygen != null && (
              <Text style={s.pill}>🩸 {latest.bloodOxygen}%</Text>
            )}
            {latest.bloodPressure != null && (
              <Text style={s.pill}>💉 {latest.bloodPressure}</Text>
            )}
          </View>
        ) : (
          <Text style={s.noData}>No readings yet</Text>
        )}
      </View>
      <Text style={s.chevron}>›</Text>
    </TouchableOpacity>
  );
}

export default function PatientListScreen({ navigation, onLogout }) {
  const [mothers, setMothers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await fetchMothers();
      setMothers(list);
    } catch (err) {
      Alert.alert('Error', 'Could not load patients. Check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function handleLogout() {
    await logout();
    onLogout();
  }

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#0f766e" />
        <Text style={s.loadingText}>Loading patients…</Text>
      </View>
    );
  }

  return (
    <View style={s.shell}>
      <View style={s.header}>
        <View>
          <Text style={s.headerTitle}>MamaToto Link</Text>
          <Text style={s.headerSub}>{mothers.length} patient{mothers.length !== 1 ? 's' : ''}</Text>
        </View>
        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout}>
          <Text style={s.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={mothers}
        keyExtractor={(m) => m._id || m.id}
        renderItem={({ item }) => (
          <PatientCard
            mother={item}
            onPress={(m) => navigation.navigate('PatientDetail', { mother: m })}
          />
        )}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} colors={['#0f766e']} />
        }
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        ListEmptyComponent={
          <View style={s.empty}>
            <Text style={s.emptyText}>No patients found.</Text>
            <Text style={s.emptySub}>Add patients from the web dashboard.</Text>
          </View>
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdfa' },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#0f766e', paddingTop: 52, paddingBottom: 16, paddingHorizontal: 20,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#fff' },
  headerSub: { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  logoutBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.15)' },
  logoutText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0fdfa' },
  loadingText: { marginTop: 12, color: '#64748b' },

  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff',
    borderRadius: 14, padding: 16, marginBottom: 12,
    elevation: 2, borderWidth: 2, borderColor: 'transparent',
  },
  cardAlert: { borderColor: '#fca5a5' },

  avatar: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: '#0f766e', alignItems: 'center',
    justifyContent: 'center', marginRight: 14,
  },
  avatarAlert: { backgroundColor: '#dc2626' },
  avatarText: { fontSize: 16, fontWeight: '700', color: '#fff' },

  nameRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  name: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginRight: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },

  sub: { fontSize: 12, color: '#64748b', marginBottom: 6 },

  quickVitals: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { fontSize: 11, color: '#0f766e', backgroundColor: '#ccfbf1', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  noData: { fontSize: 11, color: '#94a3b8', fontStyle: 'italic' },

  chevron: { fontSize: 24, color: '#cbd5e1', marginLeft: 8 },

  empty: { alignItems: 'center', marginTop: 60 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#475569' },
  emptySub: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
});
