import { ReactNode } from 'react';
import { titleCase } from '../lib/format';

const GOOD = ['paid', 'active', 'verified', 'signed', 'approved', 'available', 'published', 'live on', 'sent', 'resolved'];
const WARN = ['pending', 'logged', 'due_soon', 'due_today', 'scheduled', 'draft', 'open', 'upcoming', 'awaiting_approval', 'medium'];
const BAD = ['overdue', 'high', 'failed', 'expired', 'live off', 'rejected'];

export function Badge({ value }: { value: string }) {
  const v = String(value).toLowerCase();
  const tone = GOOD.includes(v) ? 'bg-emerald-100 text-emerald-800'
    : WARN.includes(v) ? 'bg-amber-100 text-amber-800'
    : BAD.includes(v) ? 'bg-red-100 text-red-700'
    : 'bg-brand-100 text-brand';
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${tone}`}>{titleCase(String(value))}</span>;
}

export function StatCard({ label, value, note, icon, tone = 'good' }: { label: string; value: ReactNode; note?: string; icon: string; tone?: 'good' | 'warn' }) {
  return (
    <div className="card">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-ink-soft">{label}</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight">{value}</p>
        </div>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-lg">{icon}</span>
      </div>
      {note && <p className={`mt-2 text-xs font-bold ${tone === 'warn' ? 'text-amber-700' : 'text-emerald-700'}`}>{note}</p>}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-emerald-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-6' : 'left-1'}`} />
    </button>
  );
}

export function BarChart({ data, format, inverse = false }: { data: { label: string; value: number }[]; format?: (n: number) => string; inverse?: boolean }) {
  const max = Math.max(...data.map((d) => Number(d.value) || 0), 1);
  return (
    <div className="flex h-56 items-end gap-3 sm:gap-5">
      {data.map((d) => (
        <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={format ? format(d.value) : String(d.value)}>
          <div className="w-full max-w-16 rounded-xl bg-gradient-to-b from-gold to-brand" style={{ height: `${Math.max(((Number(d.value) || 0) / max) * 172, 6)}px` }} />
          <span className={`text-xs ${inverse ? 'text-white/70' : 'text-ink-soft'}`}>{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function CollectionChart({ data }: { data: { label: string; collected: number; pending: number }[] }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-ink-soft">Rent collection data will appear here.</p>;
  const width = 760, height = 300, left = 66, right = 20, top = 20, bottom = 48;
  const plotWidth = width - left - right, plotHeight = height - top - bottom;
  const maxValue = Math.max(1, ...data.flatMap((d) => [Number(d.collected), Number(d.pending)]));
  const x = (i: number) => left + (data.length === 1 ? plotWidth / 2 : (i * plotWidth) / (data.length - 1));
  const y = (value: number) => top + plotHeight - (Number(value) / maxValue) * plotHeight;
  const points = (key: 'collected' | 'pending') => data.map((d, i) => `${x(i)},${y(d[key])}`).join(' ');
  const money = (n: number) => n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` : n >= 1000 ? `₹${Math.round(n / 1000)}k` : `₹${Math.round(n)}`;

  return <div>
    <svg viewBox={`0 0 ${width} ${height}`} className="h-64 w-full overflow-visible" role="img" aria-label="Monthly rent collected compared with pending rent">
      {[0, 1, 2, 3, 4].map((tick) => {
        const value = (maxValue * tick) / 4, yy = y(value);
        return <g key={tick}><line x1={left} x2={width - right} y1={yy} y2={yy} stroke="#e2e8f0" strokeDasharray={tick === 0 ? undefined : '4 5'} /><text x={left - 10} y={yy + 4} textAnchor="end" fontSize="11" fill="#64748b">{money(value)}</text></g>;
      })}
      <polyline points={points('collected')} fill="none" stroke="#0f766e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={points('pending')} fill="none" stroke="#d99a16" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="7 6" />
      {data.map((d, i) => <g key={d.label}>
        <circle cx={x(i)} cy={y(d.collected)} r="5" fill="#0f766e" stroke="white" strokeWidth="2"><title>{`${d.label}: collected ${money(d.collected)}`}</title></circle>
        <circle cx={x(i)} cy={y(d.pending)} r="4.5" fill="#d99a16" stroke="white" strokeWidth="2"><title>{`${d.label}: pending ${money(d.pending)}`}</title></circle>
        <text x={x(i)} y={height - 14} textAnchor="middle" fontSize="12" fill="#64748b">{d.label}</text>
      </g>)}
    </svg>
    <div className="mt-1 flex flex-wrap gap-5 text-xs font-semibold">
      <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-teal-700" />Rent collected</span>
      <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-amber-500" />Pending / overdue</span>
    </div>
  </div>;
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-5">
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      {subtitle && <p className="text-sm text-ink-soft">{subtitle}</p>}
    </header>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="py-12 text-center">
      <p className="font-semibold">{title}</p>
      {hint && <p className="mt-1 text-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export const Loading = () => {
  const gif = typeof document === 'undefined' ? '' : document.documentElement.dataset.loadingGif;
  return gif ? <div className="grid place-items-center py-8" role="status"><img src={gif} alt="Loading…" className="max-h-24 max-w-32 object-contain" /></div>
    : <p className="py-12 text-center text-sm text-ink-soft" role="status">Loading…</p>;
};
export const ErrorNote = ({ message }: { message: string }) => (
  <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700" role="alert">{message}</p>
);
