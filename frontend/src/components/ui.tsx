import { ReactNode } from 'react';
import { titleCase } from '../lib/format';

const GOOD = ['paid', 'active', 'verified', 'signed', 'approved', 'available', 'published', 'live on', 'sent', 'resolved'];
const WARN = ['pending', 'scheduled', 'draft', 'open', 'upcoming', 'awaiting_approval', 'medium'];
const BAD = ['overdue', 'high', 'failed', 'expired', 'live off'];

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

export function BarChart({ data, format }: { data: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div className="flex h-56 items-end gap-3 sm:gap-5">
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-2" title={format ? format(d.value) : String(d.value)}>
          <div className="w-full max-w-16 rounded-xl bg-gradient-to-b from-gold to-brand" style={{ height: `${Math.max((d.value / max) * 100, 4)}%` }} />
          <span className="text-xs text-ink-soft">{d.label}</span>
        </div>
      ))}
    </div>
  );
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

export const Loading = () => <p className="py-12 text-center text-sm text-ink-soft" role="status">Loading…</p>;
export const ErrorNote = ({ message }: { message: string }) => (
  <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700" role="alert">{message}</p>
);
