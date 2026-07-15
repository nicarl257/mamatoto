import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fetchPrescriptions } from '../services/api';
import { colors, radius, spacing, cardShadow } from '../theme';

function fmt(ts) {
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function MedicationScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [prescriptions, setPrescriptions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchPrescriptions()
      .then(setPrescriptions)
      .catch((err) => setError(err?.response?.data?.message || err.message || 'Unable to load medication.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={st.shell}>
      <View style={st.header}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()} style={st.backBtn}>
          <Text style={st.backBtnText}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={st.headerTitle}>Medication</Text>
        <Text style={st.headerSub}>Prescriptions from your care team</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 60 }} />
      ) : error ? (
        <Text style={[st.empty, { color: colors.coral }]}>{error}</Text>
      ) : prescriptions.length === 0 ? (
        <Text style={st.empty}>No prescriptions on file yet.</Text>
      ) : (
        <FlatList
          contentContainerStyle={{ padding: spacing.md, paddingBottom: 32 }}
          data={prescriptions}
          keyExtractor={(item) => item._id || item.id}
          renderItem={({ item }) => (
            <View style={st.card}>
              <View style={st.cardTopRow}>
                <Text style={st.cardDate}>{fmt(item.date)}</Text>
                <Text style={st.cardBy}>
                  {item.prescribedByClinician?.name || item.prescribedBy?.name || 'Care team'}
                </Text>
              </View>
              {(item.drugs || []).map((d, i) => (
                <View key={i} style={st.drugRow}>
                  <Text style={st.drugName}>💊 {d.name}</Text>
                  <Text style={st.drugDetail}>{[d.dosage, d.quantity].filter(Boolean).join(' · ')}</Text>
                </View>
              ))}
              {item.notes ? <Text style={st.notes}>{item.notes}</Text> : null}
            </View>
          )}
        />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  backBtn: { marginBottom: spacing.sm },
  backBtnText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },
  empty: { textAlign: 'center', color: colors.textMuted, marginTop: 40, fontSize: 14, paddingHorizontal: 32, lineHeight: 22 },

  card: { backgroundColor: colors.white, borderRadius: radius.md, padding: 16, marginBottom: 10, ...cardShadow },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  cardDate: { fontSize: 11.5, color: colors.textSecondary, fontWeight: '700' },
  cardBy: { fontSize: 11.5, color: colors.textMuted },
  drugRow: { marginBottom: 6 },
  drugName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  drugDetail: { fontSize: 12, color: colors.textSecondary, marginTop: 1, marginLeft: 22 },
  notes: { fontSize: 12, color: colors.textSecondary, marginTop: 8, fontStyle: 'italic' },
});
