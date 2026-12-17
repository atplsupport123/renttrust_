import { FormEvent, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { ErrorNote } from '../../components/ui';
import { api, BASE } from '../../lib/api';
import { PROPERTY_TYPES, Role, ROLE_META } from '../../types';

const field = 'block text-xs font-bold text-ink-soft';

type RegistrationChallenge = { challengeId: string; destination: string; channel: 'email' | 'phone' };

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { role } = useParams<{ role: Role }>();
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
  const roleLabel = role === 'tenant' ? 'Customer' : meta.label;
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
      {type === 'password' ? <span className="relative mt-1 block">
        <input className="input pr-16" type={visiblePasswords[k] ? 'text' : 'password'} value={f[k] ?? ''} onChange={set(k)} required {...props} />
        <button type="button" className="absolute inset-y-0 right-3 text-xs font-bold text-brand" onClick={() => setVisiblePasswords({ ...visiblePasswords, [k]: !visiblePasswords[k] })} aria-label={`${visiblePasswords[k] ? 'Hide' : 'Show'} ${label.toLowerCase()}`}>
          {visiblePasswords[k] ? 'Hide' : 'Show'}
        </button>
      </span> : <input className="input mt-1" type={type} value={f[k] ?? ''} onChange={set(k)} required {...props} />}
    </label>
  );

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-forest-800 to-forest-950 p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-3.5 rounded-3xl bg-white p-7 shadow-2xl">
        <span className="text-3xl" aria-hidden>{challenge ? '🔐' : meta.icon}</span>
        <h1 className="text-2xl font-extrabold">{challenge ? 'Verify your account' : `${roleLabel} ${mode === 'login' ? 'sign in' : 'registration'}`}</h1>
        {challenge ? <>
          <p className="text-sm text-ink-soft">Enter the 6-digit code sent to <strong>{challenge.destination}</strong> by {challenge.channel === 'email' ? 'email' : 'SMS'}.</p>
          {input('code', 'Verification code', 'text', { inputMode: 'numeric', pattern: '\\d{6}', maxLength: 6, autoComplete: 'one-time-code', placeholder: '000000' })}
          <button type="button" className="text-sm font-semibold text-brand hover:underline disabled:cursor-not-allowed disabled:opacity-50" onClick={resend} disabled={busy || resendWait > 0}>{resendWait > 0 ? `Send a new code in ${resendWait}s` : 'Send a new code'}</button>
          <button type="button" className="btn-soft w-full" onClick={() => { setChallenge(null); setError(''); setF({ ...f, code: '' }); }}>Edit registration details</button>
        </> : <>
          {mode === 'register' && <>
            {input('fullName', 'Full name')}
            {input('phone', 'Phone (10 digits)', 'tel', { inputMode: 'numeric', maxLength: 10, pattern: '\\d{10}' })}
          </>}
          {input(mode === 'login' ? 'identifier' : 'email', mode === 'login' ? 'Email or verified phone number' : 'Email', mode === 'login' ? 'text' : 'email', mode === 'login' ? { autoComplete: 'username', placeholder: 'name@example.com or 10-digit phone' } : {})}
          {input('password', mode === 'register' ? 'Password (min 8 characters)' : 'Password', 'password', { minLength: mode === 'register' ? 8 : 1, autoComplete: mode === 'register' ? 'new-password' : 'current-password' })}
          {mode === 'login' && <div className="-mt-1 text-right">
            <Link className="text-xs font-semibold text-brand hover:underline" to={`/forgot-password/${role}`}>Forgot password?</Link>
          </div>}
          {mode === 'register' && <>
            {input('confirmPassword', 'Confirm password', 'password', { autoComplete: 'new-password' })}
            <label className={field}>Send verification code to
              <select className="input mt-1" value={f.verificationChannel} onChange={set('verificationChannel')}>
                <option value="email">Email · {f.email || 'enter your email above'}</option>
                <option value="phone">SMS · {f.phone || 'enter your phone above'}</option>
              </select>
            </label>
            {role === 'landlord' && <label className={field}>Property type
              <select className="input mt-1" value={f.propertyType} onChange={set('propertyType')}>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {role !== 'owner' && input('city', 'City')}
            {role === 'tenant' && <label className={field}>Looking for
              <select className="input mt-1" value={f.lookingFor} onChange={set('lookingFor')}>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {role === 'owner' && input('inviteCode', 'Admin invite code')}
          </>}
        </>}
        {error && <ErrorNote message={error} />}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Please wait…' : challenge ? 'Verify code and create account' : mode === 'login' ? `Login as ${roleLabel}` : 'Send verification code'}
        </button>
        {!challenge && (role === 'tenant' || role === 'landlord') && Object.values(social).some(Boolean) && <div className="space-y-2">
          <p className="flex items-center gap-3 text-xs font-semibold text-ink-soft"><span className="h-px flex-1 bg-slate-200" />or continue with<span className="h-px flex-1 bg-slate-200" /></p>
          <div className="flex flex-wrap gap-2">
            {([['google', 'Google', 'G'], ['facebook', 'Facebook', 'f'], ['apple', 'Apple', '']] as const).filter(([id]) => social[id]).map(([id, label, mark]) =>
              <a key={id} className="btn-soft min-w-[8rem] flex-1 gap-2" href={`${BASE}/auth/${id}/start?role=${role}`}>{mark && <span aria-hidden className="font-extrabold">{mark}</span>}{label}</a>)}
          </div>
        </div>}
        {!challenge && !(mode === 'login' && role === 'staff') && <Link className="btn-soft w-full" to={`/${mode === 'login' ? 'register' : 'login'}/${role}`}>
          {mode === 'login' ? 'New here? Register' : 'Already have an account? Login'}
        </Link>}
        <Link className="block text-center text-xs font-semibold text-ink-soft hover:underline" to="/">Back to role selection</Link>
      </form>
    </main>
  );
}
