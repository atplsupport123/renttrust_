import { FormEvent, useEffect, useState } from 'react';
import { DataTable } from '../../components/DataTable';
import { ErrorNote, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';

const COLS = [
  { key: 'name', label: 'Name' }, { key: 'property', label: 'Property' },
  { key: 'rent', label: 'Rent', type: 'money' as const }, { key: 'trust', label: 'Trust' }, { key: 'status', label: 'Status', type: 'badge' as const },
];

export default function TrustCheck() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [error, setError] = useState('');

  const search = (term: string) =>
    api<any[]>(`/landlord/trust-check?q=${encodeURIComponent(term)}`).then(setRows).catch((e) => setError(e.message));
  useEffect(() => { search(''); }, []);
  const submit = (e: FormEvent) => { e.preventDefault(); setError(''); search(q); };

  return (
    <>
      <PageHeader title="Trust score check" subtitle="Check a tenant's score before you rent to them" />
      <form onSubmit={submit} className="card mb-5">
        <h2 className="mb-3 font-bold">Verify a tenant</h2>
        <div className="flex gap-3">
          <input className="input" placeholder="Search tenant by name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tenant search" />
          <button className="btn-primary" type="submit">Check</button>
        </div>
      </form>
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      <div className="card !p-3"><DataTable columns={COLS} rows={rows} /></div>
    </>
  );
}
