import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView,
} from 'react-native';
import { login } from '../services/api';

function toEmailOrPhone(raw) {
  const t = raw.trim();
  if (/^0\d{9}$/.test(t)) return '+254' + t.slice(1);
  if (/^\d{9}$/.test(t)) return '+254' + t;
  return t;
}

function phoneHint(raw) {
  const t = raw.trim();
  if (/^0\d{1,9}$/.test(t) || /^\d{1,9}$/.test(t)) {
    const digits = t.startsWith('0') ? t.slice(1) : t;
    return '+254' + digits;
  }
  return null;
}

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const hint = phoneHint(email);

  async function handleLogin() {
    if (!email.trim() || !password) return;
    setLoading(true);
    try {
      const formatted = toEmailOrPhone(email);
      const result = await login(formatted, password);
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
        <Text style={s.subtitle}>Sign in to continue</Text>

        <Text style={s.label}>Phone number or Email</Text>
        <TextInput
          style={s.input}
          placeholder="0712 345 678 or email@example.com"
          placeholderTextColor="#94a3b8"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        {hint ? (
          <View style={s.hintBox}>
            <Text style={s.hintText}>📱 Will sign in as {hint}</Text>
          </View>
        ) : null}

        <Text style={[s.label, { marginTop: 14 }]}>Password</Text>
        <TextInput
          style={s.input}
          placeholder="Password"
          placeholderTextColor="#94a3b8"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <TouchableOpacity style={s.btn} onPress={handleLogin} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#fff" />
            : <Text style={s.btnText}>Sign in</Text>}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  shell: { flex: 1, backgroundColor: '#f0fdfa', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 28, elevation: 4 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f766e', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', marginBottom: 28, marginTop: 4 },
  label: { fontSize: 12, fontWeight: '600', color: '#475569', marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10,
    padding: 14, fontSize: 15, color: '#0f172a',
  },
  hintBox: {
    backgroundColor: '#f0fdf4', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginTop: 6,
  },
  hintText: { fontSize: 12, color: '#15803d', fontWeight: '600' },
  btn: {
    backgroundColor: '#0f766e', borderRadius: 10,
    padding: 16, alignItems: 'center', marginTop: 20,
  },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
