import { FormEvent, useEffect, useState } from 'react';
import { Badge, ErrorNote, Loading } from '../../components/ui';
import { api, uploadFile } from '../../lib/api';
import { inr, shortDate } from '../../lib/format';

interface Due { id: string; for_label: string; amount: number; late_fee: number; total_due: number; due_on: string | null; status: string }
interface GatewayConfig { enabled: boolean; keyId?: string; title?: string; mode?: 'test' | 'live' }

declare global { interface Window { Razorpay?: any } }

let checkoutScript: Promise<void> | null = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  checkoutScript ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => { checkoutScript = null; reject(new Error('Could not load Razorpay. Check your internet connection.')); };
    document.body.appendChild(s);
  });
  return checkoutScript;
}

export default function PayRent({ rent, onClose, onDone }: { rent: number; onClose: () => void; onDone: (message: string) => void }) {
  const [dues, setDues] = useState<Due[] | null>(null);
  const [gateway, setGateway] = useState<GatewayConfig>({ enabled: false });
  const [selected, setSelected] = useState<Due | null>(null);
  const [amount, setAmount] = useState(String(rent || ''));
  const [mode, setMode] = useState('UPI');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Due[]>('/tenant/dues').then((list) => {
      setDues(list);
      if (list[0]) { setSelected(list[0]); setAmount(String(list[0].total_due)); }
    }).catch((e) => { setDues([]); setError(e.message); });
    api<GatewayConfig>('/payments/razorpay/config').then(setGateway).catch(() => setGateway({ enabled: false }));
  }, []);

  const pick = (due: Due) => { setSelected(due); setAmount(String(due.total_due)); };

  const payOnline = async (due: Due) => {
    setBusy(due.id); setError('');
    try {
      await loadCheckout();
      const order = await api<any>('/payments/razorpay/order', { body: { paymentId: due.id } });
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const rz = new window.Razorpay({
          key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
          name: order.name, description: order.description, prefill: order.prefill, theme: { color: '#0f766e' },
          handler: async (r: any) => {
            settled = true;
            try { await api('/payments/razorpay/verify', { body: r }); resolve(); } catch (e) { reject(e); }
          },
          modal: {
            ondismiss: () => {
              if (settled) return;
              api('/payments/razorpay/failed', { body: { razorpay_order_id: order.orderId, reason: 'Checkout closed' } }).catch(() => undefined);
              reject(new Error('Payment cancelled. You have not been charged.'));
            },
          },
        });
        rz.on('payment.failed', (r: any) => {
          api('/payments/razorpay/failed', { body: { razorpay_order_id: order.orderId, reason: r?.error?.description } }).catch(() => undefined);
        });
        rz.open();
      });
      onDone(`Payment of ${inr(order.amount / 100)} received. Thank you!`);
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const submitProof = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    const value = Number(amount);
    if (!Number.isInteger(value) || value <= 0) { setError('Enter the amount you paid, in whole rupees.'); return; }
    if (mode !== 'Cash' && !file) { setError('Attach a screenshot of the payment so your landlord can approve it.'); return; }
    setBusy('proof');
    try {
      const upload = file ? await uploadFile(file, 'payment-screenshot') : null;
      await api('/tenant/payments', { body: { amount: value, mode, forLabel: selected?.for_label ?? 'Rent', screenshotUploadId: upload?.id } });
      onDone('Payment sent to your landlord for approval.');
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <section className="w-full max-w-lg space-y-5 rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="pay-title">
        <div className="flex items-start justify-between">
          <h2 id="pay-title" className="text-xl font-extrabold">Pay rent</h2>
          <button className="btn-soft !px-3 !py-1.5 !text-xs" onClick={onClose} disabled={!!busy} aria-label="Close">✕</button>
        </div>
        {error && <ErrorNote message={error} />}

        {dues === null ? <Loading /> : dues.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Your dues</p>
            {dues.map((due) => (
              <div key={due.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3 ${selected?.id === due.id ? 'border-brand bg-brand-100/40' : 'border-slate-200'}`}>
                <button type="button" className="text-left" onClick={() => pick(due)}>
                  <p className="font-bold">{due.for_label}</p>
                  <p className="text-xs text-ink-soft">Due {shortDate(due.due_on)}{due.late_fee > 0 ? ` · includes ${inr(due.late_fee)} late fee` : ''}</p>
                </button>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold">{inr(due.total_due)}</span>
                  <Badge value={due.status} />
                  {gateway.enabled && <button className="btn-primary !px-3 !py-1.5 !text-xs" disabled={!!busy} onClick={() => payOnline(due)}>{busy === due.id ? 'Opening…' : 'Pay online'}</button>}
                </div>
              </div>
            ))}
            {gateway.enabled && <p className="text-xs text-ink-soft">Online payments are confirmed instantly through {gateway.title ?? 'Razorpay'} (UPI, cards, net banking){gateway.mode === 'test' ? ' · test mode' : ''}.</p>}
          </div>
        )}

        <form onSubmit={submitProof} className="space-y-3 rounded-2xl bg-canvas p-4">
          <p className="font-bold">{gateway.enabled && dues?.length ? 'Already paid another way?' : 'Paid by UPI or bank transfer?'}</p>
          <p className="text-xs text-ink-soft">Send the details and a screenshot. Your landlord approves it in their payment approvals.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Amount paid (₹)<input className="input mt-1 !bg-white" type="number" min="1" step="1" required value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
            <label className="text-sm font-semibold">Paid by<select className="input mt-1 !bg-white" value={mode} onChange={(e) => setMode(e.target.value)}><option>UPI</option><option>Bank transfer</option><option>Cash</option></select></label>
          </div>
          {mode !== 'Cash' && <label className="block text-sm font-semibold">Payment screenshot (JPG, PNG or WebP · max 5 MB)
            <input className="input mt-1 !bg-white" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>}
          <button className="btn-gold w-full" disabled={!!busy}>{busy === 'proof' ? 'Sending…' : 'Send for approval'}</button>
        </form>
      </section>
    </div>
  );
}
