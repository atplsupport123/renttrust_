import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { Badge, ErrorNote, Loading, StatCard, Toggle } from '../../components/ui';
import { api } from '../../lib/api';
import { inr, shortDate } from '../../lib/format';
import PayRent from './PayRent';

export default function TenantDashboard() {
  const { user } = useAuth();
  const [d, setD] = useState<any>(null);
  const [autoPay, setAutoPay] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { load(); }, []);

  const toggleAuto = async (enabled: boolean) => {
    setAutoPay(enabled);
    try { await api('/tenant/auto-pay', { method: 'PATCH', body: { enabled } }); } catch (e: any) { setAutoPay(!enabled); setError(e.message); }
  };

  const [paying, setPaying] = useState(false);
  const load = () => api('/tenant/dashboard').then((r) => { setD(r); setAutoPay(!!r.stay?.auto_pay); }).catch((e) => setError(e.message));
  const payNow = () => { setMsg(''); setError(''); setPaying(true); };
  const paid = (message: string) => { setPaying(false); setMsg(message); load(); };

  if (!d) return error ? <ErrorNote message={error} /> : <Loading />;
  const s = d.stay;

  return (
    <>
      <h1 className="text-2xl font-extrabold">Hello, {user?.fullName.split(' ')[0]} 👋</h1>
      <p className="mb-5 text-sm text-ink-soft">Tenant dashboard · Your stay, rent & trust score</p>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {paying && <PayRent rent={s?.rent ?? 0} onClose={() => setPaying(false)} onDone={paid} />}
      {msg && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{msg}</p>}

      {s ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-forest-800 to-brand p-5 text-white shadow-card">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-gold">Current stay</p>
            <p className="text-xl font-bold">{s.room} · {s.property}, {s.city}</p>
            <p className="text-sm text-white/75">Rent {inr(s.rent)} · Auto Pay {autoPay ? 'on' : 'off'}</p>
          </div>
          <button className="btn-gold" onClick={payNow}>{d.dues > 0 ? `Pay overdue · ${inr(d.dues)}` : 'Pay rent now'}</button>
        </div>
      ) : (
        <div className="card mb-5 flex flex-wrap items-center justify-between gap-4"><div><p className="font-semibold">No active stay yet</p><p className="text-sm text-ink-soft">Explore live listings and save homes with available rooms.</p></div><Link className="btn-primary" to="/tenant/discover">Find a home</Link></div>
      )}

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Trust score" value={d.trustScore} icon="🛡" note="Gold badge at 85+" />
        <StatCard label="Reward points" value={d.rewardPoints ?? 0} icon="🎁" note="Profile, documents & payments" />
        <StatCard label="On-time streak" value={`${d.streakMonths} months`} icon="🔥" note="Keep it going" />
        <StatCard label="Dues" value={inr(d.dues)} icon="✔" note={d.dues ? 'Payment pending' : 'All clear'} tone={d.dues ? 'warn' : 'good'} />
        <StatCard label="Open requests" value={d.openRequests} icon="🛠" note={d.openRequestTitle ?? 'None open'} />
      </div>
      <p className="mb-5 rounded-xl bg-gold-50 px-4 py-3 text-sm text-forest-800">Rewards: +100 for completing your profile, +100 for uploading Identity and Address proof, +10 for an on-time payment, and −10 for a late payment.</p>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-bold">Payment timeline</h2>
          {d.timeline.map((t: any, i: number) => (
            <div key={i} className="flex items-center justify-between border-b border-slate-100 py-3 last:border-0">
              <div><p className="font-semibold">{t.label}</p><p className="text-xs text-ink-soft">{t.paid_on ? `Paid ${shortDate(t.paid_on)} · ${t.mode}` : 'Due soon'}</p></div>
              <Badge value={t.status} />
            </div>
          ))}
        </section>
        <section className="card">
          <h2 className="mb-3 font-bold">Auto Pay</h2>
          <div className="flex items-center justify-between">
            <div><p className="font-semibold">Monthly Auto Pay</p><p className="text-xs text-ink-soft">Never miss a due date</p></div>
            <Toggle on={autoPay} onChange={toggleAuto} label="Monthly Auto Pay" />
          </div>
        </section>
      </div>
    </>
  );
}
