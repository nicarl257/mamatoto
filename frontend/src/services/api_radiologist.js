import axios from 'axios';
import { API_BASE_URL } from './apiBaseUrl';

const radiologistApi = axios.create({ baseURL: API_BASE_URL });

radiologistApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('mamatoto_radiologist_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getRadiologistMe = () => radiologistApi.get('/radiologist-auth/me');

export const getPendingScans = () => radiologistApi.get('/radiologist-portal/scans/pending');
export const getCompletedScans = () => radiologistApi.get('/radiologist-portal/scans/completed');
export const fulfillScan = (id, data) => radiologistApi.put(`/radiologist-portal/scans/${id}`, data);

export default radiologistApi;
