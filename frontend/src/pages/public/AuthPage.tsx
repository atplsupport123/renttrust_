import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { ErrorNote } from '../../components/ui';
import { PROPERTY_TYPES, Role, ROLE_META } from '../../types';

const field = 'block text-xs font-bold text-ink-soft';

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { role } = useParams<{ role: Role }>();
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [f, setF] = useState<Record<string, string>>({ propertyType: 'PG', lookingFor: 'PG' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!role || !(role in ROLE_META)) return <Navigate to="/" replace />;
  const meta = ROLE_META[role];
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const u = mode === 'login' ? await login(role, f.email ?? '', f.password ?? '') : await register({ role, ...f });
      navigate(`/${u.role}`);
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };

  const input = (k: string, label: string, type = 'text', props: object = {}) => (
    <label className={field}>{label}<input className="input mt-1" type={type} value={f[k] ?? ''} onChange={set(k)} required {...props} /></label>
  );

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-forest-800 to-forest-950 p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-3.5 rounded-3xl bg-white p-7 shadow-2xl">
        <span className="text-3xl" aria-hidden>{meta.icon}</span>
        <h1 className="text-2xl font-extrabold">{meta.label} {mode === 'login' ? 'sign in' : 'registration'}</h1>
        {mode === 'register' && <>
          {input('fullName', 'Full name')}
          {input('phone', 'Phone (10 digits)', 'tel', { inputMode: 'numeric', maxLength: 10, pattern: '\\d{10}' })}
        </>}
        {input('email', 'Email', 'email')}
        {input('password', mode === 'register' ? 'Password (min 8 characters)' : 'Password', 'password', { minLength: mode === 'register' ? 8 : 1 })}
        {mode === 'login' && <div className="-mt-1 text-right">
          <Link className="text-xs font-semibold text-brand hover:underline" to={`/forgot-password/${role}`}>Forgot password?</Link>
        </div>}
        {mode === 'register' && <>
          {input('confirmPassword', 'Confirm password', 'password')}
          {role === 'landlord' && <label className={field}>Property type
            <select className="input mt-1" value={f.propertyType} onChange={set('propertyType')}>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
          {role !== 'owner' && input('city', 'City')}
          {role === 'tenant' && <label className={field}>Looking for
            <select className="input mt-1" value={f.lookingFor} onChange={set('lookingFor')}>{PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>}
          {role === 'owner' && input('inviteCode', 'Admin invite code (demo: RT-OWNER-2026)')}
        </>}
        {error && <ErrorNote message={error} />}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'login' ? `Login as ${meta.label}` : 'Create account'}
        </button>
        <Link className="btn-soft w-full" to={`/${mode === 'login' ? 'register' : 'login'}/${role}`}>
          {mode === 'login' ? 'New here? Register' : 'Already have an account? Login'}
        </Link>
        <Link className="block text-center text-xs font-semibold text-ink-soft hover:underline" to="/">Back to role selection</Link>
      </form>
    </main>
  );
}
