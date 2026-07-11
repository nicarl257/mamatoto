import { io } from 'socket.io-client';

let socket;

export const connectSocket = () => {
  // In dev the Vite proxy forwards /socket.io → Render (avoids CORS).
  // In production the built bundle talks directly to the API server.
  const SOCKET_URL = import.meta.env.DEV
    ? window.location.origin
    : (import.meta.env.VITE_API_URL || window.location.origin);
  socket = io(SOCKET_URL, {
    path: '/socket.io',
    transports: ['polling', 'websocket'],
    reconnectionAttempts: 3,
    timeout: 10000,
  });
  return socket;
};

export const watchMother = (motherId) => {
  if (socket) socket.emit('watch_mother', motherId);
};

export const onNewReading = (callback) => {
  if (socket) socket.on('new_reading', callback);
};

export const onAlert = (callback) => {
  if (socket) socket.on('alert', callback);
};

export const offNewReading = (callback) => {
  if (socket) socket.off('new_reading', callback);
};

export const offAlert = (callback) => {
  if (socket) socket.off('alert', callback);
};

export const disconnectSocket = () => {
  if (socket) socket.disconnect();
};
