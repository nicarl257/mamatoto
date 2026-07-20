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

// Mothers aren't User accounts - they sign in with the National ID + phone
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

// GET /api/mother-portal/me - a mother's own record, scoped by her token.
export async function getMotherMe() {
  const res = await api.get('/mother-portal/me');
  return res.data;
}

export async function fetchPrescriptions() {
  const res = await api.get('/mother-portal/prescriptions');
  return res.data || [];
}

// "Your care team was just texted about you" feed - written server-side
// alongside every CHW/next-of-kin SMS (see backend/services/motherNotify.js).
export async function fetchNotifications() {
  const res = await api.get('/mother-portal/notifications');
  return res.data || [];
}

export async function markNotificationRead(id) {
  const res = await api.put(`/mother-portal/notifications/${id}/read`);
  return res.data;
}

// Log-only for now (services/locationTracking.js) - no map view yet.
export async function postLocation(lat, lng, accuracy, emergency) {
  const res = await api.post('/mother-portal/location', { lat, lng, accuracy, emergency });
  return res.data;
}

// SOS button (DashboardScreen.callSOS) - in addition to the phone call, so
// staff see it in the web notification bell even if the call goes unanswered.
export async function triggerEmergency(lat, lng) {
  const res = await api.post('/mother-portal/emergency', lat != null ? { lat, lng } : {});
  return res.data;
}

export default api;
