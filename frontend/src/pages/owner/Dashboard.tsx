import { useEffect, useState } from 'react';
import { BarChart, ErrorNote, Loading, StatCard } from '../../components/ui';
import { api } from '../../lib/api';
import { lakh } from '../../lib/format';

export default function OwnerDashboard() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => api('/owner/dashboard').then(setD).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const review = async (item: any, decision: 'approve' | 'cancel') => {
    try { await api(`/owner/${item.kind}/${item.id}/${decision}`, { method: 'POST', body: {} }); load(); }
    catch (e: any) { setError(e.message); }
  };

  if (!d) return error ? <ErrorNote message={error} /> : <Loading />;
  return (
    <>
      <h1 className="text-2xl font-extrabold">Hello, Platform 👋</h1>
      <p className="mb-5 text-sm text-ink-soft">Admin dashboard · Platform control & revenue</p>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total users" value={d.totalUsers.toLocaleString('en-IN')} icon="👥" note={`${d.usersGrowth}% new this month`} />
        <StatCard label="Landlords" value={d.landlords.toLocaleString('en-IN')} icon="🏠" note={`${d.newLandlords} new`} />
        <StatCard label="Revenue (this month)" value={lakh(d.revenue)} icon="📈" note={`${d.revenueGrowth}% vs last month`} />
        <StatCard label="Pending approvals" value={d.pendingApprovals} icon="⏳" note="Review queue" tone="warn" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2"><h2 className="mb-4 font-bold">Platform revenue (₹ lakh)</h2><BarChart data={d.chart} format={lakh} /></section>
        <section className="card">
          <h2 className="mb-3 font-bold">Approval queue</h2>
          {d.queue.length === 0 && <p className="py-6 text-center text-sm text-ink-soft">You are all caught up.</p>}
          {d.queue.map((q: any) => <div key={q.kind + q.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div className="min-w-0"><p className="truncate font-semibold">{q.title}</p><p className="text-xs text-ink-soft">{q.by_name}</p></div><div className="flex shrink-0 gap-2"><button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => review(q, 'approve')}>Approve</button><button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => review(q, 'cancel')}>Cancel</button></div></div>)}
        </section>
      </div>
    </>
  );
}
