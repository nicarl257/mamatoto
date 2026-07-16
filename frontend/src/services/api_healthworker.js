import axios from 'axios';
import { API_BASE_URL } from './apiBaseUrl';

const api = axios.create({ baseURL: API_BASE_URL });

// Unauthenticated - used only for the shared ID + phone sign-in form, before
// we know whether the account is a Clinician or a LabScientist.
export const loginHealthWorker = (nationalId, phone) =>
  api.post('/health-worker-auth/login', { nationalId, phone });

export default api;
