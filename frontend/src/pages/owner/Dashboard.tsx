import { useEffect, useState } from 'react';
import { BarChart, ErrorNote, Loading, StatCard } from '../../components/ui';
import { api } from '../../lib/api';
import { lakh } from '../../lib/format';

export default function OwnerDashboard() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<any | null>(null);
  const [website, setWebsite] = useState<any | null>(null);
  const load = () => {
    api('/owner/dashboard').then(setD).catch((e) => setError(e.message));
    api('/owner/website-analytics').then(setWebsite).catch(() => setWebsite(null));
  };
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
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total users" value={d.totalUsers.toLocaleString('en-IN')} icon="👥" note={`${d.usersGrowth}% new this month`} />
        <StatCard label="Landlords" value={d.landlords.toLocaleString('en-IN')} icon="🏠" note={`${d.newLandlords} new`} />
        <StatCard label="Revenue (this month)" value={lakh(d.revenue)} icon="📈" note={`${d.revenueGrowth}% vs last month`} />
        <StatCard label="Pending approvals" value={d.pendingApprovals} icon="⏳" note="Review queue" tone="warn" />
        {website && <>
          <StatCard label="Website visits" value={website.totalViews.toLocaleString('en-IN')} icon="🌐" note={`${website.todayViews.toLocaleString('en-IN')} visits today`} />
          <StatCard label="Unique browsers" value={website.uniqueBrowsers.toLocaleString('en-IN')} icon="👀" note={`${website.todayBrowsers.toLocaleString('en-IN')} today`} />
        </>}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2"><h2 className="mb-4 font-bold">Platform revenue (₹ lakh)</h2><BarChart data={d.chart} format={lakh} /></section>
        <section className="card">
          <h2 className="mb-3 font-bold">Approval queue</h2>
          {d.queue.length === 0 && <p className="py-6 text-center text-sm text-ink-soft">You are all caught up.</p>}
          {d.queue.map((q: any) => <div key={q.kind + q.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div className="min-w-0"><p className="truncate font-semibold">{q.title}</p><p className="text-xs text-ink-soft">{q.by_name}</p></div><div className="flex shrink-0 gap-2"><button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => setSelected(q)}>View</button><button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => review(q, 'approve')}>Approve</button><button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => review(q, 'cancel')}>Cancel</button></div></div>)}
        </section>
      </div>
      {website && <section className="card mt-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-bold">Website visits · last 7 days</h2><p className="mt-1 text-xs text-ink-soft">Anonymous page views and approximate unique browsers</p></div><span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand">Today · {website.todayViews.toLocaleString('en-IN')} views</span></div>
        <BarChart data={website.chart.map((day: any) => ({ label: day.label, value: day.views }))} />
        {website.pages?.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{website.pages.map((page: any) => <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-ink-soft" key={page.page_path}>{page.page_path === '/' ? 'Homepage' : page.page_path === '/properties/detail' ? 'Property details' : page.page_path.replace('/', '')} · {page.views.toLocaleString('en-IN')}</span>)}</div>}
      </section>}
      {selected && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
        <section className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="approval-details-title">
          <div className="mb-3 flex items-start justify-between gap-4"><div><h2 id="approval-details-title" className="text-xl font-extrabold">Approval details</h2><p className="mt-1 text-sm text-ink-soft">{selected.title}</p></div><button type="button" className="btn-soft !px-3" onClick={() => setSelected(null)} aria-label="Close">✕</button></div>
          <dl className="divide-y divide-slate-100 text-sm">{Object.entries(selected.details ?? {}).map(([key, value]) => <div key={key} className="flex items-start justify-between gap-4 py-2.5"><dt className="text-ink-soft">{key}</dt><dd className="max-w-[65%] break-words text-right font-semibold">{String(value ?? '—')}</dd></div>)}</dl>
          <div className="mt-4 flex justify-end gap-2"><button className="btn-soft" onClick={() => setSelected(null)}>Close</button><button className="btn-primary" onClick={() => { review(selected, 'approve'); setSelected(null); }}>Approve</button></div>
        </section>
      </div>}
    </>
  );
}
