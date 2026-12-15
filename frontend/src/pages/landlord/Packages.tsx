import { useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader, Toggle } from '../../components/ui';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';

export default function Packages() {
  const [data, setData] = useState<any>(null);
  const [autoPay, setAutoPay] = useState(true);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; offer: string; discountType: 'fixed' | 'percentage'; discountValue: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [benefit, setBenefit] = useState<{ name: string; price: string; features: string[] } | null>(null);

  const roomPackages = [
    { name: 'Single Bed', price: '₹6,500', features: ['Own bed and locker', 'WiFi', 'Weekly cleaning'], benefitCount: 3 },
    { name: 'Double Bed', price: '₹8,500', features: [], benefitCount: 3 },
    { name: '1 BHK', price: '₹15,000', features: [], benefitCount: 3 },
    { name: '2 BHK', price: '₹21,000', features: [], benefitCount: 3 },
  ];

  const load = () => api('/landlord/packages').then((d) => { setData(d); setAutoPay(d.current?.auto_pay ?? true); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const choose = async (plan: string) => {
    setError(''); setDone('');
    try {
      const result = await api<any>('/landlord/packages', { body: { plan, autoPay, ...(coupon ? { couponCode: coupon.code } : {}) } });
      setDone(coupon ? `${plan} plan is active. ${coupon.code} applied; total ${inr(result.finalPrice)}.` : `${plan} plan is active.`);
      setCoupon(null); setCouponCode(''); load();
    } catch (e: any) { setError(e.message); setCoupon(null); }
  };

  const applyCoupon = async () => {
    setError(''); setDone(''); setCouponBusy(true);
    try {
      const result = await api<{ code: string; offer: string; discountType: 'fixed' | 'percentage'; discountValue: number }>('/landlord/packages/coupons/validate', { body: { code: couponCode } });
      setCoupon(result); setCouponCode(result.code); setDone(`Coupon ${result.code} applied to subscription plans.`);
    } catch (e: any) { setCoupon(null); setError(e.message); }
    finally { setCouponBusy(false); }
  };

  const discountedPrice = (price: number) => coupon
    ? Math.max(0, price - (coupon.discountType === 'percentage' ? Math.round(price * coupon.discountValue / 100) : Math.min(price, coupon.discountValue)))
    : price;

  if (!data) return error ? <ErrorNote message={error} /> : <Loading />;

  return (
    <>
      <PageHeader title="Packages & Services" subtitle="Pick the plan that fits your portfolio" />
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {done && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{done}</p>}
      <section className="card mb-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1 text-sm font-semibold">Coupon code<input className="input mt-1" value={couponCode} onChange={(e) => { setCouponCode(e.target.value); setCoupon(null); }} placeholder="Enter coupon code" autoCapitalize="characters" /></label>
        <button type="button" className="btn-primary" onClick={applyCoupon} disabled={couponBusy || couponCode.trim().length < 3}>{couponBusy ? 'Checking…' : coupon ? 'Apply another coupon' : 'Apply coupon'}</button>
      </section>
      <div className="mb-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{roomPackages.map((p) => <button key={p.name} className="card text-left transition hover:-translate-y-0.5" onClick={() => setBenefit(p)}><span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand">{p.name}</span><p className="mt-3 text-2xl font-extrabold">{p.price}<span className="text-sm font-medium text-ink-soft"> / month</span></p><p className="mt-2 text-xs text-ink-soft">{p.benefitCount} benefits</p></button>)}</div>
      <h2 className="mb-3 font-bold">Subscription plans</h2>
      <div className="grid gap-5 md:grid-cols-3">
        {data.plans.map((p: any) => {
          const current = data.current?.plan === p.name && data.current.active;
          const title = p.name === 'Silver' ? 'Starter' : p.name === 'Gold' ? 'Growth' : 'Elite';
          return (
            <section key={p.name} className={`card text-center ${p.popular ? 'ring-2 ring-gold' : ''}`}>
              <span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand">{title}</span>
              <p className="mt-3 text-4xl font-extrabold">{coupon && <span className="mr-2 text-base font-medium text-ink-soft line-through">{inr(p.price)}</span>}{inr(discountedPrice(p.price))}<span className="text-sm font-medium text-ink-soft">/mo</span></p>
              <ul className="my-4 space-y-1.5 text-sm text-ink-soft">{p.features.map((f: string) => <li key={f}>✓ {f}</li>)}</ul>
              <button className={p.popular ? 'btn-primary' : 'btn-soft'} disabled={current} onClick={() => choose(p.name)}>
                {current ? 'Current plan' : `Choose ${title}`}
              </button>
            </section>
          );
        })}
      </div>
      <div className="card mt-5 flex items-center justify-between">
        <div><p className="font-bold">Auto Pay Monthly</p><p className="text-xs text-ink-soft">GST-compliant invoice generated automatically</p></div>
        <Toggle on={autoPay} onChange={setAutoPay} label="Auto Pay Monthly" />
      </div>
      {benefit && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setBenefit(null); }}><section className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="package-benefit-title"><h2 id="package-benefit-title" className="text-xl font-extrabold">{benefit.name}</h2><p className="mt-1 text-sm text-ink-soft">{benefit.price} / month</p><ul className="mt-3 divide-y divide-slate-100">{benefit.features.map((item) => <li key={item} className="py-2.5 text-sm font-semibold">✓ {item}</li>)}</ul><button className="btn-soft mt-3 w-full" onClick={() => setBenefit(null)}>Close</button></section></div>}
    </>
  );
}
