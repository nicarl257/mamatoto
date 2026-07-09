import axios from 'axios';
import { API_BASE_URL } from '../config';
import { getToken, setToken, clearToken, getRole, setRole, clearRole } from './storage';

const api = axios.create({ baseURL: API_BASE_URL, timeout: 12000 });

export function setAuthToken(token) {
  api.defaults.headers.common['Authorization'] = token ? `Bearer ${token}` : '';
}

export async function restoreSession() {
  const [token, role] = await Promise.all([getToken(), getRole()]);
  if (token) setAuthToken(token);
  return { token, role: role ?? 'staff' };
}

export async function login(email, password) {
  const res = await api.post('/auth/login', { email, password });
  const { token, user } = res.data;
  const role = user?.role ?? 'staff';
  setAuthToken(token);
  await Promise.all([setToken(token), setRole(role)]);
  return { token, role, user };
}

export async function logout() {
  setAuthToken(null);
  await Promise.all([clearToken(), clearRole()]);
}

export async function fetchMothers() {
  const res = await api.get('/mothers');
  return res.data || [];
}

export async function fetchMother(id) {
  const res = await api.get(`/mothers/${id}`);
  return res.data;
}

export async function fetchLatest(motherId) {
  const res = await api.get(`/health/${motherId}/latest`);
  return res.data;
}

export async function fetchReadings(motherId, limit = 24) {
  const res = await api.get(`/health/${motherId}`, { params: { limit } });
  return res.data || [];
}
