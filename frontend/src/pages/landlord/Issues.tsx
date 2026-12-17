import { useEffect, useState } from 'react';
import { Badge, ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';

type Issue = {
  id: string;
  issue: string;
  description: string;
  tenant: string;
  priority: 'high' | 'low';
  raised: string;
  status: 'open' | 'pending' | 'resolved';
  resolution_note: string;
  estimated_resolution_days: number | null;
};
type Draft = { status: Issue['status']; note: string; days: string };

export default function LandlordIssues() {
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setError('');
    try {
      const records = await api<Issue[]>('/landlord/issues');
      setIssues(records);
      setDrafts((current) => Object.fromEntries(records.map((issue) => [issue.id, current[issue.id] ?? {
        status: issue.status,
        note: issue.resolution_note ?? '',
        days: issue.estimated_resolution_days == null ? '' : String(issue.estimated_resolution_days),
      }])));
    } catch (e: any) { setError(e.message); }
  };

  useEffect(() => { load(); }, []);

  const edit = (id: string, key: keyof Draft, value: string) => {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));
  };

  const save = async (issue: Issue, resolve = false) => {
    const draft = drafts[issue.id];
    if (!draft) return;
    setBusy(issue.id); setError(''); setNotice('');
    const status = resolve ? 'resolved' : draft.status;
    try {
      await api(`/landlord/issues/${issue.id}`, {
        method: 'PATCH',
        body: {
          status,
          resolutionNote: draft.note,
          estimatedResolutionDays: status === 'resolved' || !draft.days ? null : Number(draft.days),
        },
      });
      setNotice(resolve ? `“${issue.issue}” marked as resolved. The tenant can see your note and updated status.` : `“${issue.issue}” updated. The tenant can see the latest status and resolution details.`);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setBusy(''); }
  };

  if (!issues) return error ? <ErrorNote message={error} /> : <Loading />;

  return <>
    <PageHeader title="Issues" subtitle="Review tenant reports, add a resolution note or ETA, and update each issue’s status." />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    {notice && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{notice}</p>}
    {!issues.length ? <div className="card py-10 text-center"><p className="font-bold">No tenant issues yet</p><p className="mt-1 text-sm text-ink-soft">Issues submitted by your tenants will appear here.</p></div> :
      <div className="card overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-sm"><thead><tr className="border-b text-xs font-bold uppercase text-ink-soft"><th className="p-3">Issue</th><th className="p-3">Tenant</th><th className="p-3">Priority</th><th className="p-3">Reported</th><th className="p-3">Status</th><th className="p-3">Estimated days</th><th className="p-3">Resolution note for tenant</th><th className="p-3">Actions</th></tr></thead><tbody>
        {issues.map((issue) => {
          const draft = drafts[issue.id] ?? { status: issue.status, note: issue.resolution_note ?? '', days: issue.estimated_resolution_days == null ? '' : String(issue.estimated_resolution_days) };
          return <tr key={issue.id} className="border-b align-top last:border-0">
            <td className="max-w-64 p-3"><p className="font-bold">{issue.issue}</p>{issue.description && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">{issue.description}</p>}</td>
            <td className="p-3">{issue.tenant}</td>
            <td className="p-3"><Badge value={issue.priority} /></td>
            <td className="whitespace-nowrap p-3">{new Date(issue.raised).toLocaleDateString('en-IN')}</td>
            <td className="p-3"><label className="sr-only" htmlFor={`issue-status-${issue.id}`}>Status for {issue.issue}</label><select id={`issue-status-${issue.id}`} className="input !mt-0 min-w-32 !py-2" value={draft.status} onChange={(e) => edit(issue.id, 'status', e.target.value)}><option value="open">Open</option><option value="pending">In progress</option><option value="resolved">Resolved</option></select><div className="mt-2"><Badge value={issue.status} /></div></td>
            <td className="p-3"><label className="sr-only" htmlFor={`issue-days-${issue.id}`}>Estimated days to resolve</label><input id={`issue-days-${issue.id}`} className="input !mt-0 w-28" type="number" min="1" max="365" placeholder="Days" value={draft.days} disabled={draft.status === 'resolved'} onChange={(e) => edit(issue.id, 'days', e.target.value)} /></td>
            <td className="p-3"><label className="sr-only" htmlFor={`issue-note-${issue.id}`}>Resolution note for tenant</label><textarea id={`issue-note-${issue.id}`} className="input !mt-0 min-w-56" rows={2} maxLength={1000} placeholder="Add an update for the tenant" value={draft.note} onChange={(e) => edit(issue.id, 'note', e.target.value)} /></td>
            <td className="p-3"><div className="flex min-w-32 flex-col gap-2"><button type="button" className="btn-soft !px-3 !py-2 !text-xs" disabled={busy === issue.id} onClick={() => save(issue)}>{busy === issue.id ? 'Saving…' : 'Save update'}</button>{issue.status !== 'resolved' && <button type="button" className="btn-primary !px-3 !py-2 !text-xs" disabled={busy === issue.id} onClick={() => save(issue, true)}>{busy === issue.id ? 'Saving…' : 'Resolve issue'}</button>}</div></td>
          </tr>;
        })}
      </tbody></table></div>}
  </>;
}
