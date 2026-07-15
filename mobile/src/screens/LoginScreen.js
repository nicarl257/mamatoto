import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView, Modal, FlatList, Platform,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { loginMother } from '../services/api';
import { getSavedCredentials, setSavedCredentials } from '../services/storage';
import { colors } from '../theme';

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

// Matches the maxLength on frontend/src/pages/MotherRegister.js's phone
// field and the digit count of this screen's own National ID placeholder —
// once a field hits its known length, there's nothing more to type.
const NATIONAL_ID_LENGTH = 8;
const PHONE_LENGTH = 9;

export default function LoginScreen({ onLogin }) {
  const [nationalId, setNationalId] = useState('');
  const [countryCode, setCountryCode] = useState('+254');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  const isNationalIdComplete = nationalId.length === NATIONAL_ID_LENGTH;
  const isPhoneComplete = phoneDigits.length === PHONE_LENGTH;
  const isReady = isNationalIdComplete && isPhoneComplete;

  useEffect(() => {
    getSavedCredentials().then((saved) => {
      if (!saved) return;
      setNationalId(saved.nationalId || '');
      setCountryCode(saved.countryCode || '+254');
      setPhoneDigits(saved.phoneDigits || '');
    });
  }, []);

  async function handleLogin() {
    if (!isReady) return;
    setLoading(true);
    try {
      const result = await loginMother(nationalId.trim(), countryCode + phoneDigits.trim());
      await setSavedCredentials({ nationalId: nationalId.trim(), countryCode, phoneDigits: phoneDigits.trim() });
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
    <KeyboardAvoidingView style={s.shell} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.header}>
        <View style={s.brandMark}>
          {/* Same mark as frontend/public/favicon.svg and the web staff login */}
          <Svg viewBox="0 0 100 100" width={30} height={30}>
            <Path
              d="M 38 12 C 38 10, 42 10, 46 10 L 54 10 C 58 10, 62 10, 62 14
                 L 62 38 C 62 48, 54 54, 42 57 C 28 60, 16 60, 10 59
                 C 10 55, 10 47, 10 44 C 10 40, 12 38, 16 38 L 38 38 Z"
              fill="#4493f8"
            />
            <Path
              d="M 44 60 C 56 57, 64 52, 64 42 L 64 38 C 64 38, 76 38, 84 38
                 C 88 38, 90 40, 90 44 L 90 56 C 90 60, 88 62, 84 62 L 62 62
                 C 62 62, 62 76, 62 84 C 62 88, 60 90, 56 90 L 44 90
                 C 40 90, 38 88, 38 84 L 38 64 C 39 63, 41 61, 44 60 Z"
              fill="#1f5fc4"
            />
          </Svg>
        </View>
        <Text style={s.heading}>Sign in</Text>
        <Text style={s.headingSub}>MamaToto Link</Text>
      </View>

      <View style={s.card}>
        <Text style={s.label}>National ID number</Text>
        <TextInput
          style={[s.input, isNationalIdComplete && s.inputComplete]}
          placeholder="27725393"
          placeholderTextColor="#a0b4be"
          autoCapitalize="none"
          keyboardType="number-pad"
          maxLength={NATIONAL_ID_LENGTH}
          value={nationalId}
          onChangeText={(t) => setNationalId(t.replace(/\D/g, ''))}
        />

        <Text style={[s.label, { marginTop: 18 }]}>Phone Number</Text>
        <View style={s.phoneRow}>
          <TouchableOpacity style={s.codeBtn} onPress={() => setPickerOpen(true)}>
            <Text style={s.codeBtnText}>{countryCode}</Text>
          </TouchableOpacity>
          <TextInput
            style={[s.input, s.phoneInput, isPhoneComplete && s.inputComplete]}
            placeholder="712 345 678"
            placeholderTextColor="#a0b4be"
            keyboardType="phone-pad"
            maxLength={PHONE_LENGTH}
            value={phoneDigits}
            onChangeText={(t) => setPhoneDigits(t.replace(/\D/g, ''))}
          />
        </View>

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
  shell: { flex: 1, backgroundColor: colors.navy },

  header: { alignItems: 'center', paddingTop: 72, paddingBottom: 36, paddingHorizontal: 24 },
  brandMark: {
    width: 52, height: 52, borderRadius: 12, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
  },
  heading: { fontSize: 26, fontWeight: '800', color: '#fff', letterSpacing: 0.5, textTransform: 'uppercase' },
  headingSub: {
    fontSize: 12, fontWeight: '700', color: 'rgba(255,255,255,0.45)',
    textTransform: 'uppercase', letterSpacing: 1.4, marginTop: 6,
  },

  // Asymmetric card — deep scoop on the top-left, near-sharp top-right —
  // this is the ModyChat "torn card" shape, recolored to the web navy shell.
  card: {
    flex: 1,
    backgroundColor: '#fff',
    borderTopLeftRadius: 40,
    borderTopRightRadius: 6,
    padding: 28,
    paddingTop: 36,
  },

  label: {
    fontSize: 11, fontWeight: '700', color: '#4a6073',
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8,
  },
  input: {
    borderWidth: 1, borderColor: '#dde6ed', borderRadius: 12,
    padding: 14, fontSize: 15, color: colors.navy, backgroundColor: '#f8fafc',
  },
  // Field hit its known length — matches the "ready" teal used for vitals
  // in normal range (theme.vitalStateColors.normal) rather than a new hue.
  inputComplete: {
    borderColor: colors.primary, backgroundColor: colors.primaryLight,
  },
  phoneRow: { flexDirection: 'row', gap: 8 },
  codeBtn: {
    borderWidth: 1, borderColor: '#dde6ed', borderRadius: 12,
    paddingHorizontal: 14, justifyContent: 'center', backgroundColor: '#eef2f7',
  },
  codeBtnText: { fontSize: 15, fontWeight: '700', color: colors.navy },
  phoneInput: { flex: 1 },

  btn: {
    backgroundColor: colors.primary, borderRadius: 14,
    padding: 17, alignItems: 'center', marginTop: 28,
    shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  btnDisabled: { backgroundColor: '#b7c4cc', shadowOpacity: 0, elevation: 0 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15.5, letterSpacing: 0.3 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(13,31,60,0.55)', justifyContent: 'center', padding: 32 },
  modalCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16, maxHeight: '60%' },
  modalTitle: { fontSize: 14, fontWeight: '700', color: '#4a6073', marginBottom: 8, paddingHorizontal: 6 },
  modalRow: { paddingVertical: 12, paddingHorizontal: 6 },
  modalRowText: { fontSize: 15, color: colors.navy },
  modalRowTextActive: { color: colors.primary, fontWeight: '700' },
});
