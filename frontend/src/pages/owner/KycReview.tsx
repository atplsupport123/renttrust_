import { useEffect, useState } from 'react';
import { Badge, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api, fileLink } from '../../lib/api';
import { titleCase } from '../../lib/format';

const DOC_LABELS: Record<string, string> = { aadhaar: 'Aadhaar', pan: 'PAN', passport: 'Passport', driving_licence: 'Driving licence', voter_id: 'Voter ID' };

interface KycRow {
  id: string; user: string; role: string; email: string; document_type: string; document_number: string;
  name_on_document: string; date_of_birth: string | null; status: string; rejection_reason: string | null; submitted: string;
  front_url: string; back_url: string | null; selfie_url: string | null;
}

/** Shows a stored ID file. Uses a short-lived signed link because <img> cannot send the login token. */
function FilePreview({ url, label }: { url: string; label: string }) {
  const [src, setSrc] = useState('');
  const [isPdf, setIsPdf] = useState(false);
  useEffect(() => {
    let live = true;
    fileLink(url).then(async (signed) => {
      const head = await fetch(signed, { method: 'HEAD' }).catch(() => null);
      if (!live) return;
      setIsPdf(head?.headers.get('content-type') === 'application/pdf');
      setSrc(signed);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [url]);
  if (!src) return <div className="grid h-40 place-items-center rounded-xl bg-slate-100 text-xs text-ink-soft">Loading {label.toLowerCase()}…</div>;
  return <a href={src} target="_blank" rel="noreferrer" className="block">
    {isPdf ? <div className="grid h-40 place-items-center rounded-xl bg-slate-100 text-sm font-bold">📄 Open {label} (PDF)</div>
      : <img src={src} alt={label} className="h-40 w-full rounded-xl border border-slate-200 object-cover" />}
    <span className="mt-1 block text-xs text-ink-soft">{label} · open full size</span>
  </a>;
}

export default function KycReview() {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState<KycRow[] | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => { setRows(null); api<KycRow[]>(`/kyc/requests?status=${status}`).then(setRows).catch((e) => setError(e.message)); };
  useEffect(load, [status]);

  const decide = async (row: KycRow, approve: boolean) => {
    setBusy(row.id); setError(''); setNotice('');
    try {
      await api(`/kyc/requests/${row.id}/${approve ? 'approve' : 'reject'}`, { body: approve ? {} : { reason } });
      setNotice(`${row.user}'s KYC ${approve ? 'approved' : 'rejected'}.`);
      setRejecting(null); setReason(''); load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  return <>
    <PageHeader title="KYC review" subtitle="Check tenant and landlord IDs. Approving marks the account as verified." />
    <div className="mb-4 flex flex-wrap gap-2">
      {['pending', 'approved', 'rejected', 'all'].map((s) => <button key={s} className={s === status ? 'btn-primary !py-2' : 'btn-soft !py-2'} onClick={() => setStatus(s)}>{titleCase(s)}</button>)}
    </div>
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    {notice && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{notice}</p>}
    {!rows ? <Loading /> : rows.length === 0 ? <div className="card py-10 text-center"><p className="font-bold">{status === 'pending' ? 'No KYC requests waiting' : 'Nothing here'}</p><p className="mt-1 text-sm text-ink-soft">New submissions appear here as users send them.</p></div> :
      <div className="grid gap-4 lg:grid-cols-2">{rows.map((row) => <article key={row.id} className="card space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">{row.user} <span className="text-xs font-semibold text-ink-soft">· {titleCase(row.role)}</span></h2>
            <p className="text-sm text-ink-soft">{row.email}</p>
          </div>
          <Badge value={row.status} />
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div><dt className="text-xs text-ink-soft">ID</dt><dd className="font-semibold">{DOC_LABELS[row.document_type] ?? titleCase(row.document_type)} · {row.document_number}</dd></div>
          <div><dt className="text-xs text-ink-soft">Name on ID</dt><dd className="font-semibold">{row.name_on_document}</dd></div>
          <div><dt className="text-xs text-ink-soft">Date of birth</dt><dd className="font-semibold">{row.date_of_birth ? new Date(row.date_of_birth).toLocaleDateString('en-IN') : '—'}</dd></div>
          <div><dt className="text-xs text-ink-soft">Submitted</dt><dd className="font-semibold">{new Date(row.submitted).toLocaleString('en-IN')}</dd></div>
        </dl>
        <div className="grid gap-3 sm:grid-cols-3">
          <FilePreview url={row.front_url} label="Front" />
          {row.back_url && <FilePreview url={row.back_url} label="Back" />}
          {row.selfie_url && <FilePreview url={row.selfie_url} label="Selfie" />}
        </div>
        {row.rejection_reason && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Reason: {row.rejection_reason}</p>}
        {row.status === 'pending' && (rejecting === row.id
          ? <div className="space-y-2">
              <label className="block text-sm font-semibold">Why is it rejected? The user will see this.
                <input className="input mt-1" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: photo is blurry, name does not match" maxLength={300} autoFocus />
              </label>
              <div className="flex gap-2">
                <button className="rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={busy === row.id || reason.trim().length < 3} onClick={() => decide(row, false)}>Reject</button>
                <button className="btn-soft" onClick={() => { setRejecting(null); setReason(''); }}>Back</button>
              </div>
            </div>
          : <div className="flex gap-2">
              <button className="btn-primary" disabled={busy === row.id} onClick={() => decide(row, true)}>{busy === row.id ? 'Saving…' : 'Approve'}</button>
              <button className="btn-soft" disabled={busy === row.id} onClick={() => { setRejecting(row.id); setReason(''); }}>Reject…</button>
            </div>)}
      </article>)}</div>}
  </>;
}
