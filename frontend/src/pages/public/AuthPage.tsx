import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { ErrorNote } from '../../components/ui';
import { api, BASE } from '../../lib/api';
import { PROPERTY_TYPES, Role, ROLE_META } from '../../types';
import './auth-page.css';

const field = 'auth-field';

type RegistrationChallenge = { challengeId: string; destination: string; channel: 'email' | 'phone' };

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { role: selectedRole } = useParams<{ role: Role | 'customer' }>();
  const { login, beginRegistration, verifyRegistration } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState<Record<string, string>>({ propertyType: 'PG', lookingFor: 'PG', verificationChannel: 'email' });
  const [challenge, setChallenge] = useState<RegistrationChallenge | null>(null);
  const [registrationPayload, setRegistrationPayload] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendWait, setResendWait] = useState(0);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({});
  const [social, setSocial] = useState<Record<string, boolean>>({});
  const isCustomerPortal = selectedRole === 'customer';
  const role: Role | undefined = isCustomerPortal ? 'tenant' : selectedRole;

  useEffect(() => {
    if (role !== 'tenant' && role !== 'landlord') return;
    api<Record<string, boolean>>('/auth/social/providers').then(setSocial).catch(() => setSocial({}));
  }, [role]);

  useEffect(() => {
    if (!challenge || resendWait <= 0) return;
    const timer = window.setTimeout(() => setResendWait((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [challenge, resendWait]);

  if (!role || !(role in ROLE_META)) return <Navigate to="/" replace />;
  if (mode === 'register' && role === 'staff') return <Navigate to="/login/staff" replace />;
  const meta = ROLE_META[role];
  const roleLabel = isCustomerPortal ? 'Customer' : meta.label;
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      if (mode === 'login') {
        const u = await login(role, f.identifier ?? '', f.password ?? '');
        navigate(`/${u.role}`);
      } else if (!challenge) {
        const payload = { role, ...f };
        const next = await beginRegistration(payload);
        setRegistrationPayload(payload);
        setChallenge(next);
        setResendWait(60);
      } else {
        const u = await verifyRegistration(challenge.challengeId, f.code ?? '');
        navigate(`/${u.role}`);
      }
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const resend = async () => {
    if (!registrationPayload) return;
    setError(''); setBusy(true);
    try { setChallenge(await beginRegistration(registrationPayload)); setF({ ...f, code: '' }); setResendWait(60); }
    catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const input = (k: string, label: string, type = 'text', props: object = {}) => (
    <label className={field}>{label}
      {type === 'password' ? <span className="auth-password-wrap">
        <input className="auth-input auth-password-input" type={visiblePasswords[k] ? 'text' : 'password'} value={f[k] ?? ''} onChange={set(k)} required {...props} />
        <button type="button" className="auth-password-toggle" onClick={() => setVisiblePasswords({ ...visiblePasswords, [k]: !visiblePasswords[k] })} aria-label={`${visiblePasswords[k] ? 'Hide' : 'Show'} ${label.toLowerCase()}`}>
          {visiblePasswords[k] ? 'Hide' : 'Show'}
        </button>
      </span> : <input className="auth-input" type={type} value={f[k] ?? ''} onChange={set(k)} required {...props} />}
    </label>
  );

  return (
    <main className="auth-screen">
      <section className="auth-welcome">
        <Link to="/" className="auth-brand"><span>R</span> Renttrust</Link>
        <div className="auth-welcome-copy">
          <span className="auth-welcome-icon" aria-hidden="true">⌂</span>
          <h2>Welcome back to<br /><em>Renttrust.</em></h2>
          <p>Find your next home or manage your property with a clearer, more connected rental experience.</p>
          <div className="auth-benefits"><span>✓ Verified rental listings</span><span>✓ Simple rent tracking</span><span>✓ Customer and owner dashboards</span></div>
        </div>
        <Link to="/rent" className="auth-browse-link">Explore available homes <span aria-hidden="true">↗</span></Link>
      </section>
      <section className="auth-panel">
      <form onSubmit={submit} className="auth-form-card">
        <div className="auth-card-heading">
          <span className="auth-card-icon" aria-hidden="true">{challenge ? '✓' : meta.icon}</span>
          <h1>{challenge ? 'Verify your account' : `${roleLabel} ${mode === 'login' ? 'login' : 'sign up'}`}</h1>
          <p>{challenge ? 'Enter the verification code to finish creating your account.' : mode === 'login' ? 'Log in to continue to your Renttrust account.' : 'Create your account to get started with Renttrust.'}</p>
        </div>
        {(role === 'tenant' || role === 'landlord') && <div className="auth-role-tabs" aria-label="Choose account type">
          <Link className={isCustomerPortal ? 'active' : ''} to={`/${mode}/customer`}>Customer</Link>
          <Link className={!isCustomerPortal && role === 'tenant' ? 'active' : ''} to={`/${mode}/tenant`}>Tenant</Link>
          <Link className={role === 'landlord' ? 'active' : ''} to={`/${mode}/landlord`}>Landlord</Link>
        </div>}
        <div className="auth-fields">
        {challenge ? <>
          <p className="auth-help-text">Enter the 6-digit code sent to <strong>{challenge.destination}</strong> by {challenge.channel === 'email' ? 'email' : 'SMS'}.</p>
          {input('code', 'Verification code', 'text', { inputMode: 'numeric', pattern: '\\d{6}', maxLength: 6, autoComplete: 'one-time-code', placeholder: '000000' })}
          <button type="button" className="auth-text-button" onClick={resend} disabled={busy || resendWait > 0}>{resendWait > 0 ? `Send a new code in ${resendWait}s` : 'Send a new code'}</button>
          <button type="button" className="auth-secondary-button" onClick={() => { setChallenge(null); setError(''); setF({ ...f, code: '' }); }}>Edit registration details</button>
        </> : <>
          {mode === 'register' && <>
            {input('fullName', 'Full name')}
            {input('phone', 'Phone (10 digits)', 'tel', { inputMode: 'numeric', maxLength: 10, pattern: '\\d{10}' })}
          </>}
          {input(mode === 'login' ? 'identifier' : 'email', mode === 'login' ? 'Email or verified phone number' : 'Email', mode === 'login' ? 'text' : 'email', mode === 'login' ? { autoComplete: 'username', placeholder: 'name@example.com or 10-digit phone' } : {})}
          {input('password', mode === 'register' ? 'Password (min 8 characters)' : 'Password', 'password', { minLength: mode === 'register' ? 8 : 1, autoComplete: mode === 'register' ? 'new-password' : 'current-password' })}
          {mode === 'login' && <div className="auth-forgot-row">
            <Link to={`/forgot-password/${role}`}>Forgot password?</Link>
          </div>}
          {mode === 'register' && <>
            {input('confirmPassword', 'Confirm password', 'password', { autoComplete: 'new-password' })}
            <label className={field}>Send verification code to
              <select className="auth-input" value={f.verificationChannel} onChange={set('verificationChannel')}>
                <option value="email">Email · {f.email || 'enter your email above'}</option>
                <option value="phone">SMS · {f.phone || 'enter your phone above'}</option>
              </select>
            </label>
            {role === 'landlord' && <label className={field}>Property type
              <select className="auth-input" value={f.propertyType} onChange={set('propertyType')}>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {role !== 'owner' && input('city', 'City')}
            {role === 'tenant' && <label className={field}>Looking for
              <select className="auth-input" value={f.lookingFor} onChange={set('lookingFor')}>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {role === 'owner' && input('inviteCode', 'Admin invite code')}
          </>}
        </>}
        </div>
        {error && <ErrorNote message={error} />}
        <button className="auth-submit-button" disabled={busy}>
          {busy ? 'Please wait…' : challenge ? 'Verify code and create account' : mode === 'login' ? `Login as ${roleLabel}` : 'Send verification code'}
        </button>
        {!challenge && (role === 'tenant' || role === 'landlord') && Object.values(social).some(Boolean) && <div className="auth-social-area">
          <p className="auth-divider"><span />or continue with<span /></p>
          <div className="auth-social-actions">
            {([['google', 'Google', 'G'], ['facebook', 'Facebook', 'f'], ['apple', 'Apple', '']] as const).filter(([id]) => social[id]).map(([id, label, mark]) =>
              <a key={id} className="auth-secondary-button" href={`${BASE}/auth/${id}/start?role=${role}`}>{mark && <span aria-hidden className="font-extrabold">{mark}</span>}{label}</a>)}
          </div>
        </div>}
        {!challenge && !(mode === 'login' && role === 'staff') && <Link className="auth-mode-switch" to={`/${mode === 'login' ? 'register' : 'login'}/${role}`}>
          {mode === 'login' ? 'New here? Sign up' : 'Already have an account? Log in'}
        </Link>}
        <Link className="auth-back-link" to="/">Back to home</Link>
      </form>
      </section>
    </main>
  );
}
