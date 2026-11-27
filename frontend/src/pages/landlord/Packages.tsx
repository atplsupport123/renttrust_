import { useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader, Toggle } from '../../components/ui';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';

export default function Packages() {
  const [data, setData] = useState<any>(null);
  const [autoPay, setAutoPay] = useState(true);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const load = () => api('/landlord/packages').then((d) => { setData(d); setAutoPay(d.current?.auto_pay ?? true); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const choose = async (plan: string) => {
    setError(''); setDone('');
    try { await api('/landlord/packages', { body: { plan, autoPay } }); setDone(`${plan} plan is active.`); load(); }
    catch (e: any) { setError(e.message); }
  };

  if (!data) return error ? <ErrorNote message={error} /> : <Loading />;

  return (
    <>
      <PageHeader title="Packages & Services" subtitle="Pick the plan that fits your portfolio" />
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {done && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{done}</p>}
      <div className="grid gap-5 md:grid-cols-3">
        {data.plans.map((p: any) => {
          const current = data.current?.plan === p.name && data.current.active;
          return (
            <section key={p.name} className={`card text-center ${p.popular ? 'ring-2 ring-gold' : ''}`}>
              <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand">{p.name}</span>
              <p className="mt-3 text-4xl font-extrabold">{inr(p.price)}<span className="text-sm font-medium text-ink-soft">/mo</span></p>
              <ul className="my-4 space-y-1.5 text-sm text-ink-soft">{p.features.map((f: string) => <li key={f}>✓ {f}</li>)}</ul>
              <button className={p.popular ? 'btn-primary' : 'btn-soft'} disabled={current} onClick={() => choose(p.name)}>
                {current ? 'Current plan' : `Choose ${p.name}`}
              </button>
            </section>
          );
        })}
      </div>
      <div className="card mt-5 flex items-center justify-between">
        <div><p className="font-bold">Auto Pay Monthly</p><p className="text-xs text-ink-soft">GST-compliant invoice generated automatically</p></div>
        <Toggle on={autoPay} onChange={setAutoPay} label="Auto Pay Monthly" />
      </div>
    </>
  );
}
