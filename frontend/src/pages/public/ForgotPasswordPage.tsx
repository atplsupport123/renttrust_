import { FormEvent, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ErrorNote } from '../../components/ui';
import { api } from '../../lib/api';
import { Role, ROLE_META } from '../../types';

export default function ForgotPasswordPage({ mode }: { mode: 'request' | 'reset' }) {
  const { role } = useParams<{ role: Role }>();
  const [searchParams] = useSearchParams();
  const [channel, setChannel] = useState<'email' | 'phone'>('email');
  const [destination, setDestination] = useState('');
  const [otp, setOtp] = useState('');
  const [phase, setPhase] = useState<'request' | 'verify'>('request');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (!role || !(role in ROLE_META)) return <Navigate to="/" replace />;
  const meta = ROLE_META[role];
  const roleLabel = role === 'tenant' ? 'Customer' : meta.label;
  const token = searchParams.get('token') ?? '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (mode === 'request') {
        if (phase === 'request') {
          await api('/auth/forgot-password', { body: { role, channel, destination } });
          setPhase('verify');
          setMessage('If an account matches those details, a one-time code will be sent shortly. Enter the code below to continue.');
        } else {
          if (password !== confirmPassword) throw new Error('Passwords do not match.');
          await api('/auth/reset-password', { body: { role, channel, destination, otp, password, confirmPassword } });
          setMessage('Your password has been reset. You can now sign in with your new password.');
        }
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

  const completed = message.startsWith('Your password has been reset');
  const requestingOtp = mode === 'request' && phase === 'request';
  const verifyingOtp = mode === 'request' && phase === 'verify';

  return (
    <main className="grid min-h-screen place-items-center bg-gradient-to-br from-forest-800 to-forest-950 p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-3.5 rounded-3xl bg-white p-7 shadow-2xl">
        <span className="text-3xl" aria-hidden>{meta.icon}</span>
        <h1 className="text-2xl font-extrabold">{requestingOtp ? 'Forgot password?' : verifyingOtp ? 'Verify OTP' : 'Set a new password'}</h1>
        <p className="text-sm text-ink-soft">{requestingOtp
          ? `Choose where to receive a one-time code for your ${roleLabel.toLowerCase()} account.`
          : verifyingOtp ? 'Enter the six-digit code and choose a new password.'
          : `Choose a new password for your ${roleLabel.toLowerCase()} account.`}</p>

        {requestingOtp && <>
          <label className="block text-xs font-bold text-ink-soft">Send OTP to
            <select className="input mt-1" value={channel} onChange={(e) => { setChannel(e.target.value as 'email' | 'phone'); setDestination(''); }}>
              <option value="email">Email</option><option value="phone">Mobile number</option>
            </select>
          </label>
          <label className="block text-xs font-bold text-ink-soft">{channel === 'email' ? 'Email address' : 'Mobile number'}
            <input className="input mt-1" type={channel === 'email' ? 'email' : 'tel'} inputMode={channel === 'phone' ? 'tel' : 'email'} value={destination} onChange={(e) => setDestination(e.target.value)} required autoComplete={channel === 'email' ? 'email' : 'tel'} placeholder={channel === 'phone' ? 'Enter your registered mobile number' : 'Enter your registered email'} />
          </label>
        </>}
        {verifyingOtp && <>
          <p className="rounded-xl bg-slate-50 p-3 text-sm">Code delivery: <strong>{channel === 'email' ? 'Email' : 'Mobile number'}</strong> · {destination}</p>
          <label className="block text-xs font-bold text-ink-soft">One-time password (OTP)
            <input className="input mt-1" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} required />
          </label>
          <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={() => { setPhase('request'); setOtp(''); setPassword(''); setConfirmPassword(''); setMessage(''); setError(''); }}>Change email or mobile number</button>
        </>}
        {(mode === 'reset' || verifyingOtp) && <>
          <label className="block text-xs font-bold text-ink-soft">New password
            <input className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
          </label>
          <label className="block text-xs font-bold text-ink-soft">Confirm new password
            <input className="input mt-1" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
          </label>
        </>}

        {error && <ErrorNote message={error} />}
        {message && <p role="status" className="rounded-xl bg-brand-100 px-3.5 py-3 text-sm font-medium text-forest-800">{message}</p>}
        {!completed && <button className="btn-primary w-full" disabled={busy || (verifyingOtp && otp.length !== 6)}>
          {busy ? 'Please wait…' : requestingOtp ? 'Send OTP' : verifyingOtp ? 'Verify OTP & reset password' : 'Reset password'}
        </button>}
        <Link className="btn-soft w-full" to={`/login/${role}`}>Back to {roleLabel.toLowerCase()} login</Link>
      </form>
    </main>
  );
}
