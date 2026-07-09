import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem('mamatoto_link_token') ||
    localStorage.getItem('mamatoto_mother_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const register = (name, email, password, role) =>
  api.post('/auth/register', { name, email, password, role });
export const login = (email, password) => api.post('/auth/login', { email, password });
export const getCurrentUser = () => api.get('/auth/me');
export const getMothers = () => api.get('/mothers');
export const getMother = (id) => api.get(`/mothers/${id}`);
export const createMother = (data) => api.post('/mothers', data);
export const getReadings = (motherId, params) => api.get(`/health/${motherId}`, { params });
export const getLatestReading = (motherId) => api.get(`/health/${motherId}/latest`);
export const ingestReading = (data) => api.post('/health', data);

export default api;
