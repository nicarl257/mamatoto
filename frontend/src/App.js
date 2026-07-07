import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import api from './services/api';
import { connectSocket, disconnectSocket } from './services/socket';
import StaffDashboard from './components/StaffDashboard';
import StaffLogin from './pages/StaffLogin';
import StaffSignup from './pages/StaffSignup';

function RequireAuth({ children }) {
  const token = localStorage.getItem('mamatoto_link_token');
  return token ? children : <Navigate to="/login" replace />;
}

function App() {
  const [apiStatus, setApiStatus] = useState('Checking API...');
  const [socketStatus, setSocketStatus] = useState('Connecting...');

  useEffect(() => {
    api
      .get('/ping')
      .then((response) => setApiStatus(response.data.status || 'API online'))
      .catch(() => setApiStatus('API unavailable'));

    const socket = connectSocket();
    socket.on('connect', () => setSocketStatus('Live updates connected'));
    socket.on('connect_error', () => setSocketStatus('Live updates offline'));

    return () => {
      socket.off('connect');
      socket.off('connect_error');
      disconnectSocket();
    };
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<StaffLogin />} />
        <Route path="/signup" element={<StaffSignup />} />
        <Route
          path="/dashboard"
          element={
            <RequireAuth>
              <StaffDashboard apiStatus={apiStatus} socketStatus={socketStatus} />
            </RequireAuth>
          }
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;