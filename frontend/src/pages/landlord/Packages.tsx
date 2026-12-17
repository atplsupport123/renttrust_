import { useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { inr } from '../../lib/format';

export default function Packages() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; offer: string; discountType: 'fixed' | 'percentage'; discountValue: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [benefit, setBenefit] = useState<{ name: string; price: string; features: string[] } | null>(null);
  const [coupons, setCoupons] = useState<any[]>([]);
  const matchingCoupon = coupons.find((item) => item.code === couponCode.trim().toUpperCase());
  const couponAvailable = Boolean(matchingCoupon?.is_active && matchingCoupon.status === 'available');

  const roomPackages = [
    { name: 'Single Bed', price: '₹6,500', features: ['Own bed and locker', 'WiFi', 'Weekly cleaning'], benefitCount: 3 },
    { name: 'Double Bed', price: '₹8,500', features: [], benefitCount: 3 },
    { name: '1 BHK', price: '₹15,000', features: [], benefitCount: 3 },
    { name: '2 BHK', price: '₹21,000', features: [], benefitCount: 3 },
  ];

  const load = () => { api('/landlord/packages').then(setData).catch((e) => setError(e.message)); api<any[]>('/landlord/packages/coupons').then(setCoupons).catch(() => setCoupons([])); };
  useEffect(() => { load(); }, []);

  const choose = async (plan: string) => {
    setError(''); setDone('');
    try {
      const result = await api<any>('/landlord/packages', { body: { plan, ...(coupon ? { couponCode: coupon.code } : {}) } });
      setDone(coupon ? `${plan} plan is active. ${coupon.code} applied; total ${inr(result.finalPrice)}.` : `${plan} plan is active.`);
      setCoupon(null); setCouponCode(''); load();
    } catch (e: any) { setError(e.message); setCoupon(null); }
  };

  const applyCoupon = async () => {
    setError(''); setDone(''); setCouponBusy(true);
    if (!couponAvailable) { setCoupon(null); setError('This coupon is locked or unavailable. Ask the admin to unlock it first.'); setCouponBusy(false); return; }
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
        <button type="button" className="btn-primary" onClick={applyCoupon} disabled={couponBusy || couponCode.trim().length < 3 || !couponAvailable}>{couponBusy ? 'Checking…' : coupon ? 'Apply another coupon' : 'Apply coupon'}</button>
      </section>
      <section className="card mb-5"><h2 className="mb-3 text-lg font-extrabold">Room services</h2><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-ink-soft"><th className="p-3">Service</th><th className="p-3">Monthly price</th><th className="p-3">Benefits</th><th className="p-3">Details</th></tr></thead><tbody>{roomPackages.map((p) => <tr key={p.name} className="border-b last:border-0"><td className="p-3 font-bold">{p.name}</td><td className="p-3">{p.price}</td><td className="p-3">{p.benefitCount}</td><td className="p-3"><button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => setBenefit(p)}>View</button></td></tr>)}</tbody></table></div></section>
      <h2 className="mb-3 font-bold">Subscription plans</h2>
      <section className="card mb-5 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-ink-soft"><th className="p-3">Plan</th><th className="p-3">Price / month</th><th className="p-3">Features</th><th className="p-3">Status / action</th></tr></thead><tbody>
        {data.plans.map((p: any) => {
          const current = data.current?.plan === p.name && data.current.active;
          const title = p.name === 'Silver' ? 'Starter' : p.name === 'Gold' ? 'Growth' : 'Elite';
          return <tr key={p.name} className="border-b last:border-0"><td className="p-3 font-bold">{title}</td><td className="p-3">{coupon && <span className="mr-2 text-xs text-ink-soft line-through">{inr(p.price)}</span>}{inr(discountedPrice(p.price))}</td><td className="p-3 text-xs text-ink-soft">{p.features.join(' · ')}</td><td className="p-3"><button className={p.popular ? 'btn-primary' : 'btn-soft'} disabled={current} onClick={() => choose(p.name)}>{current ? 'Current plan' : `Choose ${title}`}</button></td></tr>;
        })}
      </tbody></table></section>
      <section className="card mb-5"><h2 className="mb-1 text-lg font-extrabold">Admin coupons</h2><p className="mb-3 text-sm text-ink-soft">All admin coupons appear here. Locked coupons are visible but can only be applied after the admin unlocks them.</p><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-ink-soft"><th className="p-3">Code</th><th className="p-3">Offer</th><th className="p-3">Expiry</th><th className="p-3">Status</th></tr></thead><tbody>{coupons.length ? coupons.map((c) => <tr key={c.code} className="border-b last:border-0"><td className="p-3 font-bold">{c.code}</td><td className="p-3">{c.description || `${c.discount_value}${c.discount_type === 'percentage' ? '%' : ' ₹'} discount`}</td><td className="p-3">{c.expires_on ? new Date(c.expires_on).toLocaleDateString('en-IN') : '—'}</td><td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${c.status === 'locked' ? 'bg-amber-100 text-amber-800' : c.status === 'available' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{c.status === 'locked' ? 'Locked · cannot apply' : c.status}</span></td></tr>) : <tr><td colSpan={4} className="p-4 text-center text-ink-soft">No coupons are available yet.</td></tr>}</tbody></table></div></section>
      {benefit && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setBenefit(null); }}><section className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="package-benefit-title"><h2 id="package-benefit-title" className="text-xl font-extrabold">{benefit.name}</h2><p className="mt-1 text-sm text-ink-soft">{benefit.price} / month</p><ul className="mt-3 divide-y divide-slate-100">{benefit.features.map((item) => <li key={item} className="py-2.5 text-sm font-semibold">✓ {item}</li>)}</ul><button className="btn-soft mt-3 w-full" onClick={() => setBenefit(null)}>Close</button></section></div>}
    </>
  );
}
