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
export const updateFacility = (data) => api.put('/auth/facility', data);
export const getMothers = () => api.get('/mothers');
export const getMother = (id) => api.get(`/mothers/${id}`);
export const createMother = (data) => api.post('/mothers', data);
export const updateMother = (id, data) => api.put(`/mothers/${id}`, data);
export const getReadings = (motherId, params) => api.get(`/health/${motherId}`, { params });
export const getAllLabVisits = () => api.get('/labs');
export const getLabVisits = (motherId) => api.get(`/labs/${motherId}`);
export const createLabVisit = (data) => api.post('/labs', data);
export const getAiClinicalSummary = (id, status) => api.post(`/mothers/${id}/clinical-summary`, { status });
export const getLatestReading = (motherId) => api.get(`/health/${motherId}/latest`);
export const ingestReading = (data) => api.post('/health', data);
export const getCHWs = (params) => api.get('/chw', { params });
export const createCHW = (data) => api.post('/chw', data);
export const updateCHW = (id, data) => api.put(`/chw/${id}`, data);
export const deleteCHW = (id) => api.delete(`/chw/${id}`);
export const notifyMother = (id) => api.post(`/mothers/${id}/notify`);

export default api;
