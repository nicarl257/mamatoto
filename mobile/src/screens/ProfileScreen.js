import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getMotherMe } from '../services/api';
import { colors, radius, spacing, cardShadow } from '../theme';

function initials(name = '') {
  return name.trim().split(' ').map((n) => n[0] || '').join('').slice(0, 2).toUpperCase();
}

function InfoRow({ label, value }) {
  return (
    <View style={st.infoRow}>
      <Text style={st.infoLabel}>{label}</Text>
      <Text style={st.infoValue}>{value || '--'}</Text>
    </View>
  );
}

export default function ProfileScreen({ onLogout }) {
  const [mother, setMother] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMotherMe().then(setMother).catch((err) => setError(err?.response?.data?.message || err.message));
  }, []);

  if (error) return <View style={[st.shell, st.center]}><Text style={{ color: colors.coral }}>{error}</Text></View>;
  if (!mother) return <View style={st.shell}><ActivityIndicator color={colors.primary} style={{ marginTop: 80 }} /></View>;

  return (
    <ScrollView style={st.shell} contentContainerStyle={{ paddingBottom: 110 }}>
      <View style={st.header}>
        <View style={st.avatar}><Text style={st.avatarText}>{initials(mother.name)}</Text></View>
        <Text style={st.name}>{mother.name}</Text>
        <Text style={st.sub}>Week {mother.weekOfPregnancy ?? '?'} · Age {mother.age ?? '?'}</Text>
      </View>

      <View style={st.card}>
        <Text style={st.cardTitle}>Personal details</Text>
        <InfoRow label="National ID" value={mother.nationalId} />
        <InfoRow label="Phone" value={mother.phoneNumber} />
        <InfoRow label="County" value={[mother.subCounty, mother.county].filter(Boolean).join(', ')} />
        <InfoRow label="Blood type" value={mother.bloodType} />
      </View>

      <View style={st.card}>
        <Text style={st.cardTitle}>Care team</Text>
        <InfoRow label="Clinician" value={mother.assignedClinician?.name} />
        <InfoRow label="CHW" value={mother.assignedCHW?.name} />
        <InfoRow label="Next of kin" value={mother.nextOfKinName} />
        <InfoRow label="Next of kin phone" value={mother.nextOfKinPhone} />
      </View>

      <TouchableOpacity style={st.logoutBtn} onPress={onLogout}>
        <Text style={st.logoutBtnText}>Sign out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: { alignItems: 'center', paddingTop: spacing.xl, paddingBottom: spacing.lg },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  avatarText: { fontSize: 24, fontWeight: '700', color: colors.white },
  name: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  sub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },

  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: spacing.lg, marginHorizontal: spacing.md, marginBottom: spacing.md, ...cardShadow },
  cardTitle: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginBottom: 10 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  infoLabel: { fontSize: 12.5, color: colors.textSecondary },
  infoValue: { fontSize: 12.5, color: colors.textPrimary, fontWeight: '600', maxWidth: '60%', textAlign: 'right' },

  logoutBtn: { marginHorizontal: spacing.md, backgroundColor: colors.coralLight, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginTop: spacing.sm },
  logoutBtnText: { color: '#C43A2D', fontWeight: '700', fontSize: 14.5 },
});
