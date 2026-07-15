import axios from 'axios';
import { API_BASE_URL } from './apiBaseUrl';

const motherApi = axios.create({ baseURL: API_BASE_URL });

motherApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('mamatoto_mother_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const loginMother = (nationalId, phone) =>
  motherApi.post('/mother-auth/login', { nationalId, phone });

export const registerMother = (name, phone, password) =>
  motherApi.post('/auth/register', { name, email: phone, password, role: 'patient' });

export const getMotherMe = () => motherApi.get('/mother-portal/me');
export const getMyReadings = (params) => motherApi.get('/mother-portal/readings', { params });
export const getMyLatestReading = () => motherApi.get('/mother-portal/readings/latest');
export const getMyLabs = () => motherApi.get('/mother-portal/labs');
export const getMyVisits = () => motherApi.get('/mother-portal/visits');
export const getMyPrescriptions = () => motherApi.get('/mother-portal/prescriptions');

export default motherApi;
