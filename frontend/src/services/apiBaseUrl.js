// In dev, Vite's proxy forwards /api and /socket.io to the backend (see
// vite.config.js), so relative paths work. In production there's no
// proxy - the static build must talk to the backend directly via
// VITE_API_URL (set as a Vercel environment variable).
const PROD_API_ORIGIN = import.meta.env.VITE_API_URL || 'https://mamatoto-1.onrender.com';

export const API_BASE_URL = import.meta.env.DEV ? '/api' : `${PROD_API_ORIGIN}/api`;
export const SOCKET_ORIGIN = import.meta.env.DEV ? window.location.origin : (PROD_API_ORIGIN || window.location.origin);
