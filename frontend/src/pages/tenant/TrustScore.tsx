import { useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';

export default function TrustScore() {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/tenant/trust-score').then(setD).catch((e) => setError(e.message)); }, []);
  if (!d) return error ? <ErrorNote message={error} /> : <Loading />;

  const R = 52, C = 2 * Math.PI * R;
  return (
    <>
      <PageHeader title="My Trust Score" subtitle="Manage and track my trust score" />
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="card flex flex-col items-center py-8 lg:col-span-2">
          <svg width="140" height="140" viewBox="0 0 120 120" role="img" aria-label={`Trust score ${d.score} out of 100`}>
            <circle cx="60" cy="60" r={R} fill="none" stroke="#e3ebe8" strokeWidth="9" />
            <circle cx="60" cy="60" r={R} fill="none" stroke="#0f766e" strokeWidth="9" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - d.score / 100)} transform="rotate(-90 60 60)" />
            <text x="60" y="68" textAnchor="middle" fontSize="30" fontWeight="800" fill="#0d2a23">{d.score}</text>
          </svg>
          <p className="mt-3 font-bold">{d.label} · {d.badge} badge</p>
          <p className="text-sm text-ink-soft">Score auto-increases after 3 consecutive on-time months.</p>
        </section>
        <section className="card">
          <h2 className="mb-4 font-bold">What builds your score</h2>
          {d.factors.map((f: any) => (
            <div key={f.name} className="mb-4">
              <div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{f.name}</span><span className="text-ink-soft">{f.value}%</span></div>
              <div className="h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-gradient-to-r from-brand to-gold" style={{ width: `${f.value}%` }} /></div>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
