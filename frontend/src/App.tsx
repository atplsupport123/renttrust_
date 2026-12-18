import { ReactNode, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
import TenantBills from './pages/tenant/Bills';
import OwnerDashboard from './pages/owner/Dashboard';
import StaffDashboard from './pages/owner/StaffDashboard';
import AuthPage from './pages/public/AuthPage';
import Onboarding from './pages/public/Onboarding';
import ForgotPasswordPage from './pages/public/ForgotPasswordPage';
import PaymentGatewaySettings from './pages/owner/PaymentGatewaySettings';
import ThirdPartySettings from './pages/owner/ThirdPartySettings';
import BusinessSettings from './pages/owner/BusinessSettings';
import FloorManagement from './pages/landlord/FloorManagement';
import LandlordIssues from './pages/landlord/Issues';
import Documents from './pages/Documents';
import { useAuth } from './auth/AuthContext';
import { api } from './lib/api';
import SocialCallback from './pages/public/SocialCallback';
import LandingPage from './pages/public/LandingPage';
import PropertyDetailsPage from './pages/public/PropertyDetailsPage';
import ServicesPage from './pages/public/ServicesPage';
import AboutPage from './pages/public/AboutPage';
import LegalPolicyPage from './pages/public/LegalPolicyPage';
import ContactPage from './pages/public/ContactPage';
import RentListingsPage from './pages/public/RentListingsPage';
import RoleSelect from './pages/public/RoleSelect';
import Kyc from './pages/Kyc';
import KycReview from './pages/owner/KycReview';
import { applyBranding, BrandingContext, DEFAULT_BRANDING, toBranding } from './lib/branding';

function MaintenanceGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const [maintenance, setMaintenance] = useState(false);
  useEffect(() => { api<{maintenanceMode:boolean}>('/business-settings/public').then((value) => setMaintenance(value.maintenanceMode)).catch(() => setMaintenance(false)); }, []);
  const adminEntry = location.pathname === '/login/owner' || location.pathname.startsWith('/forgot-password/owner');
  if (maintenance && !adminEntry && !['owner','staff'].includes(user?.role ?? '')) return <main className="grid min-h-screen place-items-center bg-canvas p-5"><section className="card w-full max-w-lg text-center"><span className="text-4xl">🛠</span><h1 className="mt-3 text-2xl font-extrabold">{"We're under maintenance"}</h1><p className="mt-2 text-sm text-ink-soft">Renttrust is being updated. Please check back soon.</p><Link className="btn-primary mt-5" to="/login/owner">Admin sign in</Link></section></main>;
  return <>{children}</>;
}

const trackedVisitKeys = new Set<string>();
function WebsiteVisitTracker() {
  const location = useLocation();
  useEffect(() => {
    const { pathname } = location;
    const pagePath = pathname === '/' ? '/'
      : pathname.startsWith('/properties/') ? '/properties/detail'
      : ['/services', '/about', '/login/tenant', '/register/tenant', '/forgot-password/tenant'].includes(pathname) ? pathname : '';
    if (!pagePath || trackedVisitKeys.has(location.key)) return;
    trackedVisitKeys.add(location.key);
    if (trackedVisitKeys.size > 100) trackedVisitKeys.delete(trackedVisitKeys.values().next().value!);
    try {
      let visitorId = localStorage.getItem('rt_visitor_id');
      if (!visitorId) {
        visitorId = window.crypto.randomUUID();
        localStorage.setItem('rt_visitor_id', visitorId);
      }
      api('/public/visits', { body: { visitorId, pagePath } }).catch(() => undefined);
    } catch { /* Visit counting is optional when browser storage is disabled. */ }
  }, [location.key, location.pathname]);
  return null;
}

const resourceRoutes = (role: Role) =>
  RESOURCES[role].filter((def) => !(role === 'landlord' && def.path === 'issues')).map((def) => <Route key={def.path} path={def.path} element={<ResourcePage def={def} />} />);

export default function App() {
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  useEffect(() => {
    api<{branding:Record<string,any>}>('/business-settings/public').then((data) => setBranding(toBranding(data.branding ?? {}))).catch(() => undefined);
  }, []);
  useEffect(() => { applyBranding(branding); }, [branding]);
  return (
    <BrandingContext.Provider value={{ branding, setBranding }}>
    <MaintenanceGate>
    <WebsiteVisitTracker />
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/rent" element={<RentListingsPage />} />
      <Route path="/account" element={<RoleSelect />} />
      <Route path="/services" element={<ServicesPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/privacy-policy" element={<LegalPolicyPage policyId="privacy" />} />
      <Route path="/terms-and-conditions" element={<LegalPolicyPage policyId="terms" />} />
      <Route path="/refund-policy" element={<LegalPolicyPage policyId="refund" />} />
      <Route path="/disclaimer" element={<LegalPolicyPage policyId="disclaimer" />} />
      <Route path="/properties/:id" element={<PropertyDetailsPage />} />
      <Route path="/welcome" element={<Onboarding />} />
      <Route path="/login/:role" element={<AuthPage mode="login" />} />
      <Route path="/register/:role" element={<AuthPage mode="register" />} />
      <Route path="/forgot-password/:role" element={<ForgotPasswordPage mode="request" />} />
      <Route path="/reset-password/:role" element={<ForgotPasswordPage mode="reset" />} />
      <Route path="/auth/social" element={<SocialCallback />} />

      <Route path="/landlord" element={<DashboardLayout role="landlord" />}>
        <Route index element={<LandlordDashboard />} />
        {resourceRoutes('landlord')}
        <Route path="issues" element={<LandlordIssues />} />
        <Route path="trust-check" element={<TrustCheck />} />
        <Route path="packages" element={<Packages />} />
        <Route path="messages" element={<Messages />} />
        <Route path="profile" element={<Profile />} />
        <Route path="floor-management" element={<FloorManagement />} />
        <Route path="documents" element={<Documents role="landlord" />} />
        <Route path="payment-method" element={<PaymentGatewaySettings role="landlord" />} />
        <Route path="kyc" element={<Kyc />} />
      </Route>

      <Route path="/tenant" element={<DashboardLayout role="tenant" />}>
        <Route index element={<TenantDashboard />} />
        <Route path="dashboard" element={<TenantDashboard />} />
        {resourceRoutes('tenant')}
        <Route path="trust-score" element={<TrustScore />} />
        <Route path="bills" element={<TenantBills />} />
        <Route path="documents" element={<Documents role="tenant" />} />
        <Route path="kyc" element={<Kyc />} />
        <Route path="messages" element={<Messages />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/owner" element={<DashboardLayout role="owner" />}>
        <Route index element={<OwnerDashboard />} />
        {resourceRoutes('owner')}
        <Route path="payment-gateway" element={<PaymentGatewaySettings />} />
        <Route path="third-party" element={<ThirdPartySettings />} />
        <Route path="business-settings" element={<BusinessSettings />} />
        <Route path="kyc" element={<KycReview />} />
        <Route path="profile" element={<Profile />} />
      </Route>

      <Route path="/staff" element={<DashboardLayout role="staff" />}>
        <Route index element={<StaffDashboard />} />
        {resourceRoutes('staff')}
        <Route path="kyc" element={<Kyc />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </MaintenanceGate>
    </BrandingContext.Provider>
  );
}
