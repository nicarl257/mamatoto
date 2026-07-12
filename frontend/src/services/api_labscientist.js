import axios from 'axios';

const labApi = axios.create({ baseURL: '/api' });

labApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('mamatoto_labscientist_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const getLabScientistMe = () => labApi.get('/lab-scientist-auth/me');

export const getPendingOrders = () => labApi.get('/lab-scientist-portal/orders/pending');
export const getCompletedOrders = () => labApi.get('/lab-scientist-portal/orders/completed');
export const fulfillOrder = (id, data) => labApi.put(`/lab-scientist-portal/orders/${id}`, data);

export default labApi;
