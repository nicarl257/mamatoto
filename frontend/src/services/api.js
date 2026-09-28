import axios from 'axios';
import { cachedGet, invalidateCache } from './cache';
import { API_BASE_URL } from './apiBaseUrl';

const api = axios.create({ baseURL: API_BASE_URL });

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem('mamatoto_link_token') ||
    localStorage.getItem('mamatoto_nurse_token') ||
    localStorage.getItem('mamatoto_mother_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Reference-ish lists (mothers, CHWs, clinicians, lab scientists) don't change
// on every keystroke, so a short TTL avoids re-fetching the same data every
// time a tab is revisited, while mutations below invalidate immediately.
const LIST_TTL = 15000;
const READINGS_TTL = 10000; // vitals data - shorter, since it's live monitoring

export const register = (data) => api.post('/auth/register', data);
export const login = (email, password) => api.post('/auth/login', { email, password });
export const getCurrentUser = () => cachedGet('currentUser', LIST_TTL, () => api.get('/auth/me'));
export const updateFacility = (data) => api.put('/auth/facility', data).then((res) => { invalidateCache('currentUser'); return res; });
export const setPassword = (password) => api.put('/auth/password', { password }).then((res) => { invalidateCache('currentUser'); return res; });
export const getMothers = () => cachedGet('mothers', LIST_TTL, () => api.get('/mothers'));
export const getMother = (id) => api.get(`/mothers/${id}`);
export const createMother = (data) => api.post('/mothers', data).then((res) => { invalidateCache('mothers'); return res; });
export const updateMother = (id, data) => api.put(`/mothers/${id}`, data).then((res) => { invalidateCache('mothers'); return res; });
export const getReadings = (motherId, params) => api.get(`/health/${motherId}`, { params });
export const getAllLabVisits = () => api.get('/labs');
export const getLabVisits = (motherId) => api.get(`/labs/${motherId}`);
export const createLabVisit = (data) => api.post('/labs', data);
export const fulfillLabVisit = (id, data) => api.put(`/labs/${id}`, data);
export const getLatestReading = (motherId) => api.get(`/health/${motherId}/latest`);
export const getLatestReadingsBatch = (motherIds) => {
  const key = 'latest-batch:' + [...(motherIds || [])].sort().join(',');
  return cachedGet(key, READINGS_TTL, () => api.post('/health/latest-batch', { motherIds }));
};
export const ingestReading = (data) => api.post('/health', data).then((res) => { invalidateCache('latest-batch:'); return res; });
export const getCHWs = (params) => (params ? api.get('/chw', { params }) : cachedGet('chws', LIST_TTL, () => api.get('/chw')));
export const createCHW = (data) => api.post('/chw', data).then((res) => { invalidateCache('chws'); return res; });
export const updateCHW = (id, data) => api.put(`/chw/${id}`, data).then((res) => { invalidateCache('chws'); return res; });
export const deleteCHW = (id) => api.delete(`/chw/${id}`).then((res) => { invalidateCache('chws'); return res; });
export const notifyMother = (id) => api.post(`/mothers/${id}/notify`);
export const getMotherLocation = (id) => api.get(`/mothers/${id}/location`);
export const getVisits = (motherId) => api.get(`/visits/${motherId}`);
export const createVisit = (data) => api.post('/visits', data);
export const updateVisit = (id, data) => api.put(`/visits/${id}`, data);
export const getPrescriptions = (motherId) => api.get(`/prescriptions/${motherId}`);
export const createPrescription = (data) => api.post('/prescriptions', data);
export const getClinicians = () => cachedGet('clinicians', LIST_TTL, () => api.get('/clinicians'));
export const getClinician = (id) => api.get(`/clinicians/${id}`);
export const createClinician = (data) => api.post('/clinicians', data).then((res) => { invalidateCache('clinicians'); return res; });
export const updateClinician = (id, data) => api.put(`/clinicians/${id}`, data).then((res) => { invalidateCache('clinicians'); return res; });
export const getLabScientists = () => cachedGet('labScientists', LIST_TTL, () => api.get('/lab-scientists'));
export const getNurses = () => cachedGet('nurses', LIST_TTL, () => api.get('/nurses'));
export const getNurse = (id) => api.get(`/nurses/${id}`);
export const approveNurse = (id) => api.put(`/nurses/${id}/approve`).then((res) => { invalidateCache('nurses'); return res; });
export const rejectNurse = (id) => api.put(`/nurses/${id}/reject`).then((res) => { invalidateCache('nurses'); return res; });
// Approval queue for staff who created their own account. Deliberately not
// cached - it is a work queue, and a stale row would offer an action that has
// already been taken. Approving can add a roster record (or approve a nurse),
// so the matching roster lists are dropped.
export const getStaffApprovals = () => api.get('/staff-approvals');
export const createStaffAccount = (data) => api.post('/staff-approvals/accounts', data).then((res) => {
  ['nurses', 'clinicians', 'labScientists', 'radiologists'].forEach(invalidateCache);
  return res;
});
export const approveStaff = (kind, id) => api.put(`/staff-approvals/${kind}/${id}/approve`).then((res) => {
  ['nurses', 'clinicians', 'labScientists', 'radiologists'].forEach(invalidateCache);
  return res;
});
export const rejectStaff = (kind, id) => api.put(`/staff-approvals/${kind}/${id}/reject`).then((res) => { invalidateCache('nurses'); return res; });
export const getLabScientist = (id) => api.get(`/lab-scientists/${id}`);
export const createLabScientist = (data) => api.post('/lab-scientists', data).then((res) => { invalidateCache('labScientists'); return res; });
export const updateLabScientist = (id, data) => api.put(`/lab-scientists/${id}`, data).then((res) => { invalidateCache('labScientists'); return res; });
export const getRadiologists = () => cachedGet('radiologists', LIST_TTL, () => api.get('/radiologists'));
export const createRadiologist = (data) => api.post('/radiologists', data).then((res) => { invalidateCache('radiologists'); return res; });
export const updateRadiologist = (id, data) => api.put(`/radiologists/${id}`, data).then((res) => { invalidateCache('radiologists'); return res; });
export const getAllRadiologyOrders = () => api.get('/radiology');
export const getEmergencies = () => api.get('/emergencies');
export const acknowledgeEmergency = (id) => api.put(`/emergencies/${id}/acknowledge`);
export const getDeviceAlerts = () => api.get('/device-alerts');
export const acknowledgeDeviceAlert = (id) => api.put(`/device-alerts/${id}/acknowledge`);

export const getMissedVisitAlerts = () => api.get('/missed-visit-alerts');
export const acknowledgeMissedVisitAlert = (id) => api.put(`/missed-visit-alerts/${id}/acknowledge`);
export const getVitalsAlerts = () => api.get('/vitals-alerts');
export const acknowledgeVitalsAlert = (id) => api.put(`/vitals-alerts/${id}/acknowledge`);
export const getLoginEvents = () => api.get('/login-events');
export const acknowledgeLoginEvent = (id) => api.put(`/login-events/${id}/acknowledge`);
// First-trimester pre-eclampsia screening. Stateless, so it is never cached.
export const calculatePreeclampsiaRisk = (data) => api.post('/preeclampsia-risk/calculate', data);
// Saving a screening changes the risk band shown in the mothers registry,
// so the cached mothers list has to be dropped.
export const saveMotherPreeclampsiaScreening = (motherId, data) =>
  api.post(`/preeclampsia-risk/mothers/${motherId}`, data).then((res) => { invalidateCache('mothers'); return res; });

// Local-AI (Ollama) assist - stateless, nothing is saved server-side by
// these calls. structureVisitNotes is shared with the Doctor Portal
// (services/api_clinician.js has its own copy hitting the same backend
// route with the clinician token).
export const structureVisitNotes = (text) => api.post('/ai/structure-visit-notes', { text });
export const askDashboardAI = (question) => api.post('/ai/dashboard-query', { question });
export const summarizeMotherVitals = (motherId) => api.post('/ai/mother-vitals-summary', { motherId });

export default api;
