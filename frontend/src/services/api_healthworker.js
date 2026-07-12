import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

// Unauthenticated — used only for the shared ID + phone sign-in form, before
// we know whether the account is a Clinician or a LabScientist.
export const loginHealthWorker = (nationalId, phone) =>
  api.post('/health-worker-auth/login', { nationalId, phone });

export default api;
