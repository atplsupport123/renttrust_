import { Navigate, Route, Routes } from 'react-router-dom';
import DashboardLayout from './components/DashboardLayout';
import { RESOURCES } from './config/portal';
import { Role } from './types';
import Messages from './pages/Messages';
import Profile from './pages/Profile';
import ResourcePage from './pages/ResourcePage';
import LandlordDashboard from './pages/landlord/Dashboard';
import Packages from './pages/landlord/Packages';
import TrustCheck from './pages/landlord/TrustCheck';
import TenantDashboard from './pages/tenant/Dashboard';
import TrustScore from './pages/tenant/TrustScore';
import OwnerDashboard from './pages/owner/Dashboard';
import AuthPage from './pages/public/AuthPage';
import Onboarding from './pages/public/Onboarding';
import RoleSelect from './pages/public/RoleSelect';
import ForgotPasswordPage from './pages/public/ForgotPasswordPage';

const resourceRoutes = (role: Role) =>
  RESOURCES[role].map((def) => <Route key={def.path} path={def.path} element={<ResourcePage def={def} />} />);

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RoleSelect />} />
      <Route path="/welcome" element={<Onboarding />} />
      <Route path="/login/:role" element={<AuthPage mode="login" />} />
      <Route path="/register/:role" element={<AuthPage mode="register" />} />
      <Route path="/forgot-password/:role" element={<ForgotPasswordPage mode="request" />} />
      <Route path="/reset-password/:role" element={<ForgotPasswordPage mode="reset" />} />

      <Route path="/landlord" element={<DashboardLayout role="landlord" />}>
        <Route index element={<LandlordDashboard />} />
        {resourceRoutes('landlord')}
        <Route path="trust-check" element={<TrustCheck />} />
        <Route path="packages" element={<Packages />} />
        <Route path="messages" element={<Messages />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/tenant" element={<DashboardLayout role="tenant" />}>
        <Route index element={<TenantDashboard />} />
        {resourceRoutes('tenant')}
        <Route path="trust-score" element={<TrustScore />} />
        <Route path="messages" element={<Messages />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/owner" element={<DashboardLayout role="owner" />}>
        <Route index element={<OwnerDashboard />} />
        {resourceRoutes('owner')}
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
