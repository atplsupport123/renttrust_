import { useEffect, useState } from 'react';
import { ErrorNote, Loading, StatCard } from '../../components/ui';
import { api } from '../../lib/api';

export default function StaffDashboard() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(0);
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
          {d.queue.map((q: any) => <div key={q.kind + q.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div className="min-w-0"><p className="truncate font-semibold">{q.title}</p><p className="text-xs text-ink-soft">{q.by_name} · {q.kind}</p></div><button className="btn-primary !px-3 !py-1.5 !text-xs" onClick={() => approve(q)}>Accept</button></div>)}
        </section>
        <section className="card">
          <h2 className="mb-3 font-bold">Your permissions</h2>
          {[
            ['Accept requests', 'Allowed'], ['View assigned records', 'Allowed'], ['Edit supported records', 'Unlock first'],
            ['Delete records', 'Not allowed'], ['Add users or blogs', 'Not allowed'],
          ].map(([label, permission]) => <div key={String(label)} className="flex justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0"><span>{label}</span><strong className={permission === 'Not allowed' ? 'text-red-600' : 'text-emerald-700'}>{permission}</strong></div>)}
        </section>
      </div>
    </>
  );
}
