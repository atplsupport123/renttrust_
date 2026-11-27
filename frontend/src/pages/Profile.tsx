import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { ErrorNote, PageHeader } from '../components/ui';
import { api } from '../lib/api';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '' });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => { api('/auth/me').then((u) => setForm({ fullName: u.fullName, email: u.email, phone: u.phone })); }, []);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => { setSaved(false); setForm({ ...form, [k]: e.target.value }); };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('');
    try { setUser(await api('/auth/me', { method: 'PUT', body: form })); setSaved(true); } catch (err: any) { setError(err.message); }
  };

  return (
    <>
      <PageHeader title="My Profile" subtitle="Personal account settings & credentials" />
      <form onSubmit={submit} className="card max-w-lg space-y-4">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-gold to-gold-300 text-2xl font-extrabold text-forest-800">{user?.fullName[0]}</span>
        <label className="block text-sm font-semibold">Full name<input className="input mt-1" value={form.fullName} onChange={set('fullName')} required /></label>
        <label className="block text-sm font-semibold">Email<input className="input mt-1" type="email" value={form.email} onChange={set('email')} required /></label>
        <label className="block text-sm font-semibold">Phone<input className="input mt-1" value={form.phone} onChange={set('phone')} required /></label>
        {error && <ErrorNote message={error} />}
        {saved && <p className="text-sm font-semibold text-emerald-700" role="status">Changes saved.</p>}
        <button className="btn-primary w-full">Save changes</button>
      </form>
    </>
  );
}
