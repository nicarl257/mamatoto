import { io } from 'socket.io-client';
import { SOCKET_ORIGIN } from './apiBaseUrl';

// Created eagerly at module load (not inside a React effect). On mount,
// child components' effects run before their parents' - AppShell's effect
// (which calls onEmergency) used to run before App's effect (which used to
// create the socket), so `socket` was still undefined and the listener
// silently never attached. Having a stable socket instance from the moment
// this module is imported means every `on*` helper below always has
// something real to attach to, regardless of effect order.
const socket = io(SOCKET_ORIGIN, {
  path: '/socket.io',
  transports: ['polling', 'websocket'],
  reconnectionAttempts: 3,
  timeout: 10000,
  autoConnect: false,
});

export const connectSocket = () => {
  if (!socket.connected) socket.connect();
  return socket;
};

export const watchMother = (motherId) => {
  socket.emit('watch_mother', motherId);
};

export const onNewReading = (callback) => {
  socket.on('new_reading', callback);
};

export const onAlert = (callback) => {
  socket.on('alert', callback);
};

// Mother-triggered SOS button - unscoped broadcast (see server.js), same as
// onAlert, so any connected staff member sees it regardless of assignment.
export const onEmergency = (callback) => {
  socket.on('emergency', callback);
};

// Raised by the scheduled sweep in backend/services/deviceMonitor.js when a
// wearable stops reporting, and resolved when it comes back.
export const onDeviceAlert = (callback) => {
  socket.on('device_alert', callback);
};

export const offDeviceAlert = (callback) => {
  socket.off('device_alert', callback);
};

export const onDeviceAlertResolved = (callback) => {
  socket.on('device_alert_resolved', callback);
};

export const offDeviceAlertResolved = (callback) => {
  socket.off('device_alert_resolved', callback);
};

// Raised when an already-open DeviceAlert crosses 12h of silence and the
// CHW/next-of-kin SMS escalation fires (see deviceMonitor.js). The alert
// itself isn't new - this just tells an open dashboard to re-render it as
// urgent instead of waiting for the next full refetch.
export const onDeviceAlertEscalated = (callback) => {
  socket.on('device_alert_escalated', callback);
};

export const offDeviceAlertEscalated = (callback) => {
  socket.off('device_alert_escalated', callback);
};

// Raised by healthController.ingestReading when a reading crosses a
// high-severity vitals threshold - the mother is now an active emergency.
// 'vitals_alert' is a new bell entry; 'vitals_alert_updated' refreshes an
// already-open one (same mother, still breaching, later reading).
export const onVitalsAlert = (callback) => {
  socket.on('vitals_alert', callback);
};

export const offVitalsAlert = (callback) => {
  socket.off('vitals_alert', callback);
};

export const onVitalsAlertUpdated = (callback) => {
  socket.on('vitals_alert_updated', callback);
};

export const offVitalsAlertUpdated = (callback) => {
  socket.off('vitals_alert_updated', callback);
};

// Raised by the scheduled sweep in backend/services/missedVisitMonitor.js
// when a mother's next-visit date goes more than 5 days overdue with no
// newer visit logged, and resolved once one is.
export const onMissedVisitAlert = (callback) => {
  socket.on('missed_visit_alert', callback);
};

export const offMissedVisitAlert = (callback) => {
  socket.off('missed_visit_alert', callback);
};

export const onMissedVisitAlertResolved = (callback) => {
  socket.on('missed_visit_alert_resolved', callback);
};

export const offMissedVisitAlertResolved = (callback) => {
  socket.off('missed_visit_alert_resolved', callback);
};

export const offNewReading = (callback) => {
  socket.off('new_reading', callback);
};

export const offAlert = (callback) => {
  socket.off('alert', callback);
};

export const offEmergency = (callback) => {
  socket.off('emergency', callback);
};

// Super_admins join a dedicated room so login-event broadcasts (see
// server.js) only reach them, not every connected staff member.
export const joinSuperAdminRoom = () => {
  socket.emit('join_super_admin_room');
};

export const onLoginEvent = (callback) => {
  socket.on('login_event', callback);
};

export const offLoginEvent = (callback) => {
  socket.off('login_event', callback);
};

export const disconnectSocket = () => {
  socket.disconnect();
};
