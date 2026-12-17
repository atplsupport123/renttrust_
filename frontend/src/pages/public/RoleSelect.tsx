import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { BarChart } from '../../components/ui';
import { api } from '../../lib/api';
import { Role, ROLE_META } from '../../types';
import { useBranding } from '../../lib/branding';

export default function RoleSelect() {
  const { user } = useAuth();
  const { branding } = useBranding();
  const [overview, setOverview] = useState<any>(null);
  useEffect(() => { api('/overview').then(setOverview).catch(() => setOverview(null)); }, []);
  if (user) return <Navigate to={`/${user.role}`} replace />;
  if (!localStorage.getItem('rt_seen_intro')) return <Navigate to="/welcome" replace />;

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col justify-between bg-gradient-to-b from-forest-800 to-forest-950 p-8 text-white sm:p-14">
        <div className="flex items-center gap-2.5">
          {branding.appLogo && <img src={branding.appLogo} alt="App logo" className="h-10 w-10 rounded-xl object-contain" />}
          {branding.headerLogo ? <img src={branding.headerLogo} alt={`${branding.companyName} header logo`} className="max-h-12 max-w-48 object-contain" /> : <span className="text-2xl font-extrabold">{branding.companyName}</span>}
        </div>
        <div className="my-16">
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight">Rent with <span className="text-gold">trust.</span><br />Manage with ease.</h1>
          <p className="mt-5 max-w-md text-white/75">One platform for PGs, hostels, rooms and apartments. Automated rent, verified tenants and live trust scores.</p>
        </div>
        {overview && <section className="mb-8 rounded-3xl border border-white/10 bg-white/10 p-5 backdrop-blur-sm">
          <div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-gold">Renttrust snapshot</p><h2 className="font-bold">New live properties</h2></div><span className="rounded-full bg-white/10 px-3 py-1 text-xs">Last 6 months</span></div>
          <BarChart data={overview.chart} inverse />
          <div className="mt-3 flex gap-5 border-t border-white/10 pt-3 text-sm"><span><strong className="text-gold">{overview.live_properties}</strong> live properties</span><span><strong className="text-gold">{overview.available_rooms}</strong> available rooms</span></div>
        </section>}
        <div className="flex flex-wrap gap-2">
          {['PGs', 'Hostels', 'Rooms', 'Apartments'].map((t) => <span key={t} className="rounded-full bg-white/10 px-4 py-1.5 text-sm font-bold">{t}</span>)}
        </div>
      </section>
      <section className="flex items-center bg-canvas p-6 sm:p-14">
        <div className="mx-auto w-full max-w-lg">
          <h2 className="text-3xl font-extrabold">Welcome back</h2>
          <p className="mb-6 mt-1 text-ink-soft">Choose how you want to sign in</p>
          <div className="space-y-4">
            {(['landlord', 'tenant'] as Role[]).map((r) => (
              <div key={r} className="card flex items-center gap-4">
                <span className="grid h-14 w-20 shrink-0 place-items-center rounded-2xl bg-brand-100 text-2xl">{ROLE_META[r].icon}</span>
                <div className="min-w-0 flex-1"><p className="font-bold">{ROLE_META[r].label} Login</p><p className="text-xs text-ink-soft">{ROLE_META[r].blurb}</p></div>
                <div className="flex w-28 flex-col gap-1.5">
                  <Link to={`/login/${r}`} className="btn-primary !py-2">Login</Link>
                  {r !== 'staff' && <Link to={`/register/${r}`} className="btn-soft !py-1.5 !text-xs">Register</Link>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-slate-200 pt-4 text-center">
            <p className="text-xs text-ink-soft">Platform team?</p>
            <div className="mt-2 flex justify-center gap-4 text-sm font-semibold">
              <Link className="text-brand hover:underline" to="/login/owner">Admin login</Link>
              <Link className="text-brand hover:underline" to="/login/staff">Staff login</Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
