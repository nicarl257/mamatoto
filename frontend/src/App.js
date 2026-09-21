import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import api from './services/api';
import { connectSocket, disconnectSocket } from './services/socket';
import AppShell from './components/AppShell';
import DashboardHome from './components/DashboardHome';
import StaffDashboard from './components/StaffDashboard';
import StaffLayout from './components/StaffLayout';
import Nurses from './components/Nurses';
import NurseDetails from './components/NurseDetails';
import CommunityWorkers from './components/CommunityWorkers';
import Clinicians from './components/Clinicians';
import ClinicianDetails from './components/ClinicianDetails';
import LabScientists from './components/LabScientists';
import Laboratory from './components/Laboratory';
import Radiology from './components/Radiology';
import StaffApprovals from './components/StaffApprovals';
import MotherDetails from './components/MotherDetails';
import StaffLogin from './pages/StaffLogin';
import StaffSignup from './pages/StaffSignup';
import MotherRegister from './pages/MotherRegister';
import MotherShell from './pages/MotherShell';
import MotherDashboard from './pages/MotherDashboard';
import DoctorShell from './pages/DoctorShell';
import DoctorDashboard from './pages/DoctorDashboard';
import DoctorMotherView from './pages/DoctorMotherView';
import LabShell from './pages/LabShell';
import LabDashboard from './pages/LabDashboard';
import RadiologistShell from './pages/RadiologistShell';
import RadiologistDashboard from './pages/RadiologistDashboard';
import NurseShell from './pages/NurseShell';
import NurseDashboard from './pages/NurseDashboard';
import NurseMotherView from './pages/NurseMotherView';
import StaffPreeclampsiaRisk from './pages/StaffPreeclampsiaRisk';
import DoctorPreeclampsiaRisk from './pages/DoctorPreeclampsiaRisk';

function ComingSoon({ title }) {
  return (
    <div className="coming-soon">
      <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#35b6ba" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      <h2>{title}</h2>
      <p>This section is coming soon. Check back after the next sprint.</p>
    </div>
  );
}

function RequireStaffAuth({ children }) {
  const token = localStorage.getItem('mamatoto_link_token');
  return token ? children : <Navigate to="/login" replace />;
}

function RequireMotherAuth({ children }) {
  const token = localStorage.getItem('mamatoto_mother_token');
  return token ? children : <Navigate to="/login" replace />;
}

function RequireDoctorAuth({ children }) {
  const token = localStorage.getItem('mamatoto_clinician_token');
  return token ? children : <Navigate to="/login" replace />;
}

function RequireLabAuth({ children }) {
  const token = localStorage.getItem('mamatoto_labscientist_token');
  return token ? children : <Navigate to="/login" replace />;
}

function RequireRadiologistAuth({ children }) {
  const token = localStorage.getItem('mamatoto_radiologist_token');
  return token ? children : <Navigate to="/login" replace />;
}

function RequireNurseAuth({ children }) {
  const token = localStorage.getItem('mamatoto_nurse_token');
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
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        {/* Staff routes */}
        <Route path="/login" element={<StaffLogin />} />
        <Route path="/signup" element={<StaffSignup />} />
        {/* New AppShell layout - nested tabs */}
        <Route
          path="/dashboard"
          element={
            <RequireStaffAuth>
              <AppShell apiStatus={apiStatus} socketStatus={socketStatus} />
            </RequireStaffAuth>
          }
        >
          <Route index element={<DashboardHome />} />
          <Route path="patients" element={
            <RequireStaffAuth>
              <StaffDashboard />
            </RequireStaffAuth>
          } />
          <Route path="patients/:id" element={
            <RequireStaffAuth>
              <MotherDetails />
            </RequireStaffAuth>
          } />
          <Route path="staff" element={
            <RequireStaffAuth>
              <StaffLayout />
            </RequireStaffAuth>
          }>
            <Route index element={<Navigate to="nurses" replace />} />
            <Route path="nurses" element={<Nurses />} />
            <Route path="community-workers" element={<CommunityWorkers />} />
            <Route path="clinicians" element={<Clinicians />} />
            <Route path="lab-scientists" element={<LabScientists />} />
          </Route>
          <Route path="staff/clinicians/:id" element={
            <RequireStaffAuth>
              <ClinicianDetails />
            </RequireStaffAuth>
          } />
          <Route path="staff/nurses/:id" element={
            <RequireStaffAuth>
              <NurseDetails />
            </RequireStaffAuth>
          } />
          <Route path="laboratory" element={
            <RequireStaffAuth>
              <Laboratory />
            </RequireStaffAuth>
          } />
          <Route path="radiology" element={
            <RequireStaffAuth>
              <Radiology />
            </RequireStaffAuth>
          } />
          <Route path="preeclampsia-risk" element={
            <RequireStaffAuth>
              <StaffPreeclampsiaRisk />
            </RequireStaffAuth>
          } />
          <Route path="billing"           element={<ComingSoon title="Billing" />} />
          <Route path="referrals"         element={<ComingSoon title="Referrals" />} />
          <Route path="approve-staff" element={
            <RequireStaffAuth>
              <StaffApprovals />
            </RequireStaffAuth>
          } />
          <Route path="settings"          element={<ComingSoon title="Settings" />} />
        </Route>

        {/* Mother (patient) routes - sign-in lives on the shared /login page */}
        <Route path="/mother/login" element={<Navigate to="/login" replace />} />
        <Route path="/mother/register" element={<MotherRegister />} />
        <Route
          path="/mother"
          element={
            <RequireMotherAuth>
              <MotherShell />
            </RequireMotherAuth>
          }
        >
          <Route index element={<Navigate to="portal" replace />} />
          <Route path="portal" element={<MotherDashboard />} />
        </Route>

        {/* Doctor (clinician) portal routes - sign-in lives on the shared /login page */}
        <Route path="/doctor/login" element={<Navigate to="/login" replace />} />
        <Route
          path="/doctor"
          element={
            <RequireDoctorAuth>
              <DoctorShell />
            </RequireDoctorAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<DoctorDashboard />} />
          <Route path="preeclampsia-risk" element={<DoctorPreeclampsiaRisk />} />
          <Route path="mothers/:id" element={<DoctorMotherView />} />
        </Route>

        {/* Lab scientist portal routes - sign-in also lives on the shared /login page */}
        <Route
          path="/lab"
          element={
            <RequireLabAuth>
              <LabShell />
            </RequireLabAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<LabDashboard />} />
        </Route>

        {/* Radiologist portal routes - sign-in also lives on the shared /login page */}
        <Route
          path="/radiologist"
          element={
            <RequireRadiologistAuth>
              <RadiologistShell />
            </RequireRadiologistAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<RadiologistDashboard />} />
        </Route>

        {/* Nurse portal routes - sign-in lives on the shared /login page (Staff or HW tab) */}
        <Route
          path="/nurse"
          element={
            <RequireNurseAuth>
              <NurseShell />
            </RequireNurseAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<NurseDashboard />} />
          <Route path="preeclampsia-risk" element={<StaffPreeclampsiaRisk />} />
          <Route path="mothers/:id" element={<NurseMotherView />} />
        </Route>

        {/* Default: staff dashboard */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
