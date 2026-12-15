import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Badge, BarChart, ErrorNote, Loading, StatCard, Toggle } from '../../components/ui';
import { api } from '../../lib/api';
import { inr, lakh } from '../../lib/format';

export default function LandlordDashboard() {
  const { user } = useAuth();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => { api('/landlord/dashboard').then(setD).catch((e) => setError(e.message)); }, []);

  const setLive = async (live: boolean) => {
    try { await api('/landlord/live', { method: 'PATCH', body: { live } }); setD({ ...d, live }); setError(''); }
    catch (e: any) { setError(e.message); }
  };

  if (!d) return error ? <ErrorNote message={error} /> : <Loading />;
  const sub = d.subscription;

  return (
    <>
      <h1 className="text-2xl font-extrabold">Hello, {user?.fullName.split(' ')[0]} 👋</h1>
      <p className="mb-5 text-sm text-ink-soft">Landlord dashboard · Properties, tenants, rent & bills</p>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}

      <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-forest-800 to-brand p-5 text-white shadow-card">
        <div>
          <p className="text-lg font-bold">Property is Live {d.live ? 'On' : 'Off'}</p>
          <p className="text-sm text-white/75">
            {sub?.active ? `Subscription active · renews ${new Date(sub.renews_on).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} · auto-expires to Live Off`
              : 'No active subscription. Choose a package to go live.'}
          </p>
        </div>
        {sub?.active ? <Toggle on={d.live} onChange={setLive} label="Property live" /> : <Link className="btn-gold" to="/landlord/packages">View packages</Link>}
      </div>

      {d.propertyCount === 0 && <section className="card mb-5 flex flex-wrap items-center justify-between gap-4 border border-gold/40 bg-amber-50">
        <div><h2 className="font-extrabold">Set up your landlord dashboard</h2><p className="text-sm text-ink-soft">Add your first property and room inventory to see occupancy, bookings, and rent collection here.</p></div>
        <Link className="btn-primary" to="/landlord/property-profile">＋ Add your first property</Link>
      </section>}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Occupancy" value={`${d.occupancy}%`} icon="🛏" note="Across all units" />
        <StatCard label="Monthly revenue" value={lakh(d.revenue)} icon="₹" note="Collected this month" />
        <StatCard label="Pending approvals" value={d.pendingApprovals} icon="✔" note="Payments & bookings" tone="warn" />
        <StatCard label="Open issues" value={d.openIssues} icon="🛠" note={`${d.highPriority} high priority`} tone="warn" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="mb-4"><h2 className="font-bold">Rent collection</h2><p className="text-xs text-ink-soft">Monthly collected rent compared with pending and overdue payments</p></div>
          <BarChart data={d.chart ?? []} format={inr} />
        </section>
        <section className="card">
          <h2 className="mb-3 font-bold">Recent payments</h2>
          {d.recent.map((p: any, i: number) => (
            <div key={i} className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0">
              <span className="font-semibold">{p.name}</span>
              {p.status === 'paid' ? <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">{inr(p.amount)}</span> : <Badge value={p.status} />}
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
