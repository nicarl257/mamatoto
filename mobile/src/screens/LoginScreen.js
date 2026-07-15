import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView, Modal, FlatList,
} from 'react-native';
import { loginMother } from '../services/api';

// Mirrors COUNTRY_CODES in frontend/src/components/StaffDashboard.js — a
// mother's phoneNumber is stored server-side as countryCode + digits, so
// login must build the same string or the exact-match check will fail.
const COUNTRY_CODES = [
  { code: '+254', label: 'KE +254' },
  { code: '+256', label: 'UG +256' },
  { code: '+255', label: 'TZ +255' },
  { code: '+250', label: 'RW +250' },
  { code: '+251', label: 'ET +251' },
  { code: '+211', label: 'SS +211' },
  { code: '+257', label: 'BI +257' },
  { code: '+243', label: 'CD +243' },
  { code: '+1', label: 'US +1' },
  { code: '+44', label: 'GB +44' },
];

export default function LoginScreen({ onLogin }) {
  const [nationalId, setNationalId] = useState('');
  const [countryCode, setCountryCode] = useState('+254');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const isReady = nationalId.trim() && phoneDigits.trim();

  async function handleLogin() {
    if (!isReady) return;
    setLoading(true);
    try {
      const result = await loginMother(nationalId.trim(), countryCode + phoneDigits.trim());
      onLogin(result);
    } catch (err) {
      Alert.alert(
        'Login failed',
        err?.response?.data?.message || err.message || 'Check your credentials and network.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.shell} behavior="padding">
      <View style={s.card}>
        <Text style={s.title}>MamaToto Link</Text>
        <Text style={s.subtitle}>Sign in to see your vitals</Text>

        <Text style={s.label}>National ID number</Text>
        <TextInput
          style={s.input}
          placeholder="27725393"
          placeholderTextColor="#94a3b8"
          autoCapitalize="none"
          keyboardType="number-pad"
          value={nationalId}
          onChangeText={setNationalId}
        />

        <Text style={[s.label, { marginTop: 14 }]}>Phone Number</Text>
        <View style={s.phoneRow}>
          <TouchableOpacity style={s.codeBtn} onPress={() => setPickerOpen(true)}>
            <Text style={s.codeBtnText}>{countryCode}</Text>
          </TouchableOpacity>
          <TextInput
            style={[s.input, s.phoneInput]}
            placeholder="712 345 678"
            placeholderTextColor="#94a3b8"
            keyboardType="phone-pad"
            value={phoneDigits}
            onChangeText={(t) => setPhoneDigits(t.replace(/\D/g, ''))}
          />
        </View>
        <Text style={s.helperText}>
          Use the same country code and phone number your health facility has on file.
        </Text>

        <TouchableOpacity style={[s.btn, !isReady && s.btnDisabled]} onPress={handleLogin} disabled={loading || !isReady}>
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.btnText}>Sign in</Text>}
        </TouchableOpacity>
      </View>

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <TouchableOpacity style={s.modalBackdrop} activeOpacity={1} onPress={() => setPickerOpen(false)}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Country code</Text>
            <FlatList
              data={COUNTRY_CODES}
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={s.modalRow}
                  onPress={() => { setCountryCode(item.code); setPickerOpen(false); }}
                >
                  <Text style={[s.modalRowText, item.code === countryCode && s.modalRowTextActive]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdfa', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 28, elevation: 4 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f766e', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', marginBottom: 20, marginTop: 4 },

  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10,
    padding: 14, fontSize: 15, color: '#0f172a',
  },
  phoneRow: { flexDirection: 'row', gap: 8 },
  codeBtn: {
    borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10,
    paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#f8fafc',
  },
  codeBtnText: { fontSize: 15, fontWeight: '700', color: '#0f766e' },
  phoneInput: { flex: 1 },
  helperText: { fontSize: 11, color: '#94a3b8', marginTop: 8, lineHeight: 16 },
  btn: {
    backgroundColor: '#0f766e', borderRadius: 10,
    padding: 16, alignItems: 'center', marginTop: 20,
  },
  btnDisabled: { backgroundColor: '#94a3b8' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 32 },
  modalCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16, maxHeight: '60%' },
  modalTitle: { fontSize: 14, fontWeight: '700', color: '#475569', marginBottom: 8, paddingHorizontal: 6 },
  modalRow: { paddingVertical: 12, paddingHorizontal: 6 },
  modalRowText: { fontSize: 15, color: '#0f172a' },
  modalRowTextActive: { color: '#0f766e', fontWeight: '700' },
});
