import axios from 'axios';

const motherApi = axios.create({ baseURL: '/api' });

motherApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('mamatoto_mother_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const loginMother = (phone, password) =>
  motherApi.post('/auth/login', { email: phone, password });

export const registerMother = (name, phone, password) =>
  motherApi.post('/auth/register', { name, email: phone, password, role: 'patient' });

export const getMyMothers = () => motherApi.get('/mothers');

export const getMyReadings = (motherId, params) =>
  motherApi.get(`/health/${motherId}`, { params });

export const getLatestReading = (motherId) =>
  motherApi.get(`/health/${motherId}/latest`);

export default motherApi;
