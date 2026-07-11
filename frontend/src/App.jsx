import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth';
import Layout from './components/Layout';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Verify from './pages/Verify';
import Dashboard from './pages/Dashboard';
import NgoRegister from './pages/NgoRegister';
import StartProject from './pages/StartProject';
import MyProjects from './pages/MyProjects';
import ProjectDetail from './pages/ProjectDetail';
import NgoProfile from './pages/NgoProfile';
import Admin from './pages/Admin';
import Analytics from './pages/Analytics';
import Donations from './pages/Donations';
import Profile from './pages/Profile';

function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="page-loading">Loading…</div>;
  if (!user) return <Navigate to="/welcome" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/welcome" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password/:token" element={<ResetPassword />} />
      <Route path="/verify/:token" element={<Verify />} />

      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/ngo-register" element={<NgoRegister />} />
        <Route path="/start-project" element={<Protected roles={['ngo']}><StartProject /></Protected>} />
        <Route path="/my-projects" element={<Protected roles={['ngo']}><MyProjects /></Protected>} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/ngos/:id" element={<NgoProfile />} />
        <Route path="/admin" element={<Protected roles={['admin']}><Admin /></Protected>} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/donations" element={<Donations />} />
        <Route path="/profile" element={<Profile />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
