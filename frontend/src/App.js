import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import api from './services/api';
import { connectSocket, disconnectSocket } from './services/socket';
import StaffDashboard from './components/StaffDashboard';
import StaffLogin from './pages/StaffLogin';
import StaffSignup from './pages/StaffSignup';
import MotherLogin from './pages/MotherLogin';
import MotherRegister from './pages/MotherRegister';
import MotherPortal from './components/MotherPortal';

function RequireStaffAuth({ children }) {
  const token = localStorage.getItem('mamatoto_link_token');
  return token ? children : <Navigate to="/login" replace />;
}

function RequireMotherAuth({ children }) {
  const token = localStorage.getItem('mamatoto_mother_token');
  return token ? children : <Navigate to="/mother/login" replace />;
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
        {/* Staff routes */}
        <Route path="/login" element={<StaffLogin />} />
        <Route path="/signup" element={<StaffSignup />} />
        <Route
          path="/dashboard"
          element={
            <RequireStaffAuth>
              <StaffDashboard apiStatus={apiStatus} socketStatus={socketStatus} />
            </RequireStaffAuth>
          }
        />

        {/* Mother (patient) routes */}
        <Route path="/mother/login" element={<MotherLogin />} />
        <Route path="/mother/register" element={<MotherRegister />} />
        <Route
          path="/mother/portal"
          element={
            <RequireMotherAuth>
              <MotherPortal />
            </RequireMotherAuth>
          }
        />

        {/* Default: staff dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
