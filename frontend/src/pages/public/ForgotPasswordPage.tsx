import { FormEvent, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ErrorNote } from '../../components/ui';
import { api } from '../../lib/api';
import { Role, ROLE_META } from '../../types';

export default function ForgotPasswordPage({ mode }: { mode: 'request' | 'reset' }) {
  const { role } = useParams<{ role: Role }>();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (!role || !(role in ROLE_META)) return <Navigate to="/" replace />;
  const meta = ROLE_META[role];
  const token = searchParams.get('token') ?? '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (mode === 'request') {
        await api('/auth/forgot-password', { body: { role, email } });
        setMessage('If an account matches that email, password reset instructions will be sent shortly.');
      } else {
        if (!token) throw new Error('This reset link is incomplete. Request a new password reset link.');
        if (password !== confirmPassword) throw new Error('Passwords do not match.');
        await api('/auth/reset-password', { body: { role, token, password, confirmPassword } });
        setMessage('Your password has been reset. You can now sign in with your new password.');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const completed = mode === 'request' ? !!message : message.startsWith('Your password');

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-forest-800 to-forest-950 p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-3.5 rounded-3xl bg-white p-7 shadow-2xl">
        <span className="text-3xl" aria-hidden>{meta.icon}</span>
        <h1 className="text-2xl font-extrabold">{mode === 'request' ? 'Forgot password?' : 'Set a new password'}</h1>
        <p className="text-sm text-ink-soft">{mode === 'request'
          ? `Enter your email and we’ll send reset instructions for your ${meta.label.toLowerCase()} account.`
          : `Choose a new password for your ${meta.label.toLowerCase()} account.`}</p>

        {mode === 'request' && <label className="block text-xs font-bold text-ink-soft">Email
          <input className="input mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>}
        {mode === 'reset' && <>
          <label className="block text-xs font-bold text-ink-soft">New password
            <input className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
          </label>
          <label className="block text-xs font-bold text-ink-soft">Confirm new password
            <input className="input mt-1" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
          </label>
        </>}

        {error && <ErrorNote message={error} />}
        {message && <p role="status" className="rounded-xl bg-brand-100 px-3.5 py-3 text-sm font-medium text-forest-800">{message}</p>}
        {!completed && <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'request' ? 'Send reset link' : 'Reset password'}
        </button>}
        <Link className="btn-soft w-full" to={`/login/${role}`}>Back to {meta.label.toLowerCase()} login</Link>
      </form>
    </main>
  );
}
