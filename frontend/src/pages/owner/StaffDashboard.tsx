import { useEffect, useState } from 'react';
import { ErrorNote, Loading, StatCard } from '../../components/ui';
import { api } from '../../lib/api';

export default function StaffDashboard() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(0);
  const [selected, setSelected] = useState<any | null>(null);
  const load = () => api('/staff/dashboard').then(setD).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const approve = async (item: any) => {
    try {
      await api(`/staff/${item.kind}/${item.id}/approve`, { method: 'POST', body: {} });
      setAccepted((n) => n + 1);
      load();
    } catch (e: any) { setError(e.message); }
  };

  if (!d) return error ? <ErrorNote message={error} /> : <Loading />;
  return (
    <>
      <h1 className="text-2xl font-extrabold">Hello, Staff 👋</h1>
      <p className="mb-5 text-sm text-ink-soft">Staff dashboard · Approve requests (limited access)</p>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <p className="mb-4 rounded-xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-800">🔒 Staff can approve requests and edit supported records after unlocking them. Adding and deleting records remain restricted.</p>
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pending approvals" value={d.pendingApprovals} icon="⏳" note="Waiting for you" tone="warn" />
        <StatCard label="Accepted by you" value={accepted} icon="✔" note="This session" />
        <StatCard label="Delete access" value="No" icon="🔒" note="Owner only" />
        <StatCard label="Edit access" value="Unlock" icon="🔓" note="Unlock each record first" />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Approval queue</h2><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Accept only</span></div>
          {d.queue.length === 0 && <p className="py-6 text-center text-sm text-ink-soft">You are all caught up.</p>}
          {d.queue.map((q: any) => <div key={q.kind + q.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div className="min-w-0"><p className="truncate font-semibold">{q.title}</p><p className="text-xs text-ink-soft">{q.by_name} · {q.kind}</p></div><div className="flex shrink-0 gap-2"><button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => setSelected(q)}>View</button><button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => approve(q)}>Accept</button></div></div>)}
        </section>
        <section className="card">
          <h2 className="mb-3 font-bold">Your permissions</h2>
          {[
            ['Accept requests', 'Allowed'], ['View assigned records', 'Allowed'], ['Edit supported records', 'Unlock first'],
            ['Delete records', 'Not allowed'], ['Add users or blogs', 'Not allowed'],
          ].map(([label, permission]) => <div key={String(label)} className="flex justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0"><span>{label}</span><strong className={permission === 'Not allowed' ? 'text-red-600' : 'text-emerald-700'}>{permission}</strong></div>)}
        </section>
      </div>
      {selected && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
        <section className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="staff-approval-details-title">
          <div className="mb-3 flex items-start justify-between gap-4"><div><h2 id="staff-approval-details-title" className="text-xl font-extrabold">Approval details</h2><p className="mt-1 text-sm text-ink-soft">{selected.title}</p></div><button type="button" className="btn-soft !px-3" onClick={() => setSelected(null)} aria-label="Close">✕</button></div>
          <dl className="divide-y divide-slate-100 text-sm">{Object.entries(selected.details ?? {}).map(([key, value]) => <div key={key} className="flex items-start justify-between gap-4 py-2.5"><dt className="text-ink-soft">{key}</dt><dd className="max-w-[65%] break-words text-right font-semibold">{String(value ?? '—')}</dd></div>)}</dl>
          <div className="mt-4 flex justify-end gap-2"><button className="btn-soft" onClick={() => setSelected(null)}>Close</button><button className="btn-primary" onClick={() => { approve(selected); setSelected(null); }}>Accept</button></div>
        </section>
      </div>}
    </>
  );
}
