import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { DataTable } from '../components/DataTable';
import type { PortalContext } from '../components/DashboardLayout';
import { ErrorNote, Loading, PageHeader } from '../components/ui';
import { ResourceDef } from '../config/portal';
import { api } from '../lib/api';

export default function ResourcePage({ def }: { def: ResourceDef }) {
  const { search } = useOutletContext<PortalContext>();
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setRows(null); setError('');
    api<any[]>(def.endpoint).then(setRows).catch((e) => setError(e.message));
  }, [def.endpoint]);
  useEffect(load, [load]);

  const act = async (row: any) => {
    if (!def.action) return;
    setBusy(row.id);
    try {
      await api(def.action.url(row), { method: def.action.method, body: def.action.body ?? {} });
      load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const q = search.trim().toLowerCase();
  const shown = rows?.filter((r) => !q || JSON.stringify(Object.values(r)).toLowerCase().includes(q));

  return (
    <>
      <PageHeader title={def.title} subtitle={def.subtitle} />
      {def.steps && (
        <ol className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {def.steps.map((s, i) => (
            <li key={s.title} className="rounded-2xl bg-brand-100 p-4">
              <span className="mb-2 grid h-7 w-7 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span>
              <p className="font-bold">{s.title}</p>
              <p className="text-xs text-ink-soft">{s.text}</p>
            </li>
          ))}
        </ol>
      )}
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <div className="card !p-3">
        {!shown ? (error ? null : <Loading />) : (
          <DataTable columns={def.columns} rows={shown} action={def.action} busyId={busy} onAction={act} />
        )}
      </div>
    </>
  );
}
