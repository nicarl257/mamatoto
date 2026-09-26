import axios from 'axios';
import { API_BASE_URL } from './apiBaseUrl';

const clinicianApi = axios.create({ baseURL: API_BASE_URL });

clinicianApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('mamatoto_clinician_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getClinicianMe = () => clinicianApi.get('/clinician-auth/me');

export const getMyMothers = () => clinicianApi.get('/clinician-portal/mothers');
export const getMyMissedVisitAlerts = () => clinicianApi.get('/clinician-portal/missed-visits');
export const getMyLatestReadingsBatch = () => clinicianApi.post('/clinician-portal/readings/latest-batch');
export const getMyMother = (id) => clinicianApi.get(`/clinician-portal/mothers/${id}`);
export const getMyMotherReadings = (id, params) =>
  clinicianApi.get(`/clinician-portal/mothers/${id}/readings`, { params });
export const getMyMotherLatestReading = (id) =>
  clinicianApi.get(`/clinician-portal/mothers/${id}/readings/latest`);
export const getMyMotherLabs = (id) => clinicianApi.get(`/clinician-portal/mothers/${id}/labs`);
export const orderMyLabTest = (id, data) => clinicianApi.post(`/clinician-portal/mothers/${id}/labs`, data);
export const getMyMotherRadiology = (id) => clinicianApi.get(`/clinician-portal/mothers/${id}/radiology`);
export const orderMyUltrasound = (id, data) => clinicianApi.post(`/clinician-portal/mothers/${id}/radiology`, data);
export const getMyMotherVisits = (id) => clinicianApi.get(`/clinician-portal/mothers/${id}/visits`);
export const createMyVisit = (id, data) => clinicianApi.post(`/clinician-portal/mothers/${id}/visits`, data);
export const updateMyVisit = (id, visitId, data) =>
  clinicianApi.put(`/clinician-portal/mothers/${id}/visits/${visitId}`, data);
export const getMyMotherPrescriptions = (id) =>
  clinicianApi.get(`/clinician-portal/mothers/${id}/prescriptions`);
export const createMyPrescription = (id, data) =>
  clinicianApi.post(`/clinician-portal/mothers/${id}/prescriptions`, data);

// Shared clinical tooling - the same endpoint the Staff and Nurse portals
// call, reached here with the clinician token.
export const calculatePreeclampsiaRisk = (data) =>
  clinicianApi.post('/preeclampsia-risk/calculate', data);
export const saveMotherPreeclampsiaScreening = (motherId, data) =>
  clinicianApi.post(`/preeclampsia-risk/mothers/${motherId}`, data);

// Local-AI (Ollama) assist - same backend route as the Staff/Nurse portals,
// reached here with the clinician token.
export const structureVisitNotes = (text) => clinicianApi.post('/ai/structure-visit-notes', { text });
export const summarizeMotherVitals = (motherId) => clinicianApi.post('/ai/mother-vitals-summary', { motherId });

export default clinicianApi;
