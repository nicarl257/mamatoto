import axios from 'axios';
import { API_BASE_URL } from '../config';
import { getToken, setToken, clearToken } from './storage';

const api = axios.create({ baseURL: API_BASE_URL, timeout: 12000 });

export function setAuthToken(token) {
  api.defaults.headers.common['Authorization'] = token ? `Bearer ${token}` : '';
}

export async function restoreSession() {
  const token = await getToken();
  if (token) setAuthToken(token);
  return { token };
}

// Mothers aren't User accounts — they sign in with the National ID + phone
// their facility captured, verified against their own Mother record.
export async function loginMother(nationalId, phone) {
  const res = await api.post('/mother-auth/login', { nationalId, phone });
  const { token } = res.data;
  setAuthToken(token);
  await setToken(token);
  return { token };
}

export async function logout() {
  setAuthToken(null);
  await clearToken();
}

export async function fetchLatest(motherId) {
  const res = await api.get(`/health/${motherId}/latest`);
  return res.data;
}

export async function fetchReadings(motherId, limit = 24) {
  const res = await api.get(`/health/${motherId}`, { params: { limit } });
  return res.data || [];
}

// GET /api/mother-portal/me — a mother's own record, scoped by her token.
export async function getMotherMe() {
  const res = await api.get('/mother-portal/me');
  return res.data;
}

export async function fetchPrescriptions() {
  const res = await api.get('/mother-portal/prescriptions');
  return res.data || [];
}

export default api;
