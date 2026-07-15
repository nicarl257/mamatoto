import { io } from 'socket.io-client';
import { SOCKET_ORIGIN } from './apiBaseUrl';

let socket;

export const connectSocket = () => {
  socket = io(SOCKET_ORIGIN, {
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
