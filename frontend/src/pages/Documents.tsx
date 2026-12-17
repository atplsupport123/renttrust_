import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ErrorNote, Loading, PageHeader } from '../components/ui';
import { api, fileLink, uploadFile } from '../lib/api';

const MAX_FILE_BYTES = 500 * 1024;

export default function Documents({ role }: { role: 'landlord' | 'tenant' }) {
  const landlordView = role === 'landlord';
  const location = useLocation();
  const [documents, setDocuments] = useState<any[] | null>(null);
  const [fileLinks, setFileLinks] = useState<Record<string, string>>({});
  const [name, setName] = useState('');
  const [documentType, setDocumentType] = useState('Identity proof');
  const [file, setFile] = useState<File | null>(null);
  const [dataUrl, setDataUrl] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (landlordView) {
      Promise.all([api<any[]>('/landlord/documents/mine'), api<any[]>('/landlord/documents')])
        .then(([mine, tenants]) => setDocuments([...mine.map((doc) => ({ ...doc, owner: 'Landlord' })), ...tenants]))
        .catch((e: any) => setError(e.message));
    } else {
      api<any[]>('/tenant/documents')
        .then(setDocuments).catch((e: any) => setError(e.message));
    }
  };
  useEffect(() => { setDocuments(null); load(); }, [location.pathname]);
  useEffect(() => {
    let live = true;
    documents?.forEach((doc) => {
      if (typeof doc.data_url !== 'string' || !doc.data_url.startsWith('/api/uploads/') || fileLinks[doc.id]) return;
      fileLink(doc.data_url).then((url) => { if (live) setFileLinks((current) => ({ ...current, [doc.id]: url })); }).catch(() => undefined);
    });
    return () => { live = false; };
  }, [documents, fileLinks]);

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0] ?? null;
    setFile(picked); setDataUrl(''); setError('');
    if (!picked) return;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(picked.type)) {
      setError('Choose a PDF, JPG, PNG, or WEBP file.'); setFile(null); event.target.value = ''; return;
    }
    if (picked.size > MAX_FILE_BYTES) {
      setError('The maximum file size is 500 KB.'); setFile(null); event.target.value = ''; return;
    }
    const reader = new FileReader();
    reader.onload = () => setDataUrl(String(reader.result ?? ''));
    reader.onerror = () => setError('Could not read that file. Please choose it again.');
    reader.readAsDataURL(picked);
  };

  const upload = async (event: FormEvent) => {
    event.preventDefault();
    if (!file) { setError('Choose a document to upload.'); return; }
    if (!landlordView && !dataUrl) { setError('Choose a document to upload.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      if (landlordView) {
        const uploaded = await uploadFile(file, 'document');
        await api('/landlord/documents', { body: { uploadId: uploaded.id, name: name.trim() || file.name, documentType } });
        setNotice('Document uploaded successfully. It is now visible to the admin panel.');
      } else {
        await api('/tenant/documents', { body: { name: name.trim() || file.name, documentType, mimeType: file.type, dataUrl } });
        setNotice('Document uploaded successfully. Your landlord and admin can now view it.');
      }
      setName(''); setFile(null); setDataUrl('');
      const input = document.getElementById('tenant-document-file') as HTMLInputElement | null;
      if (input) input.value = '';
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return <>
    <PageHeader title={landlordView ? 'My & Tenant Documents' : 'My Documents'} subtitle={landlordView ? 'Upload your own documents and view tenant documents from your properties.' : 'Upload Identity proof and Address proof to earn 100 reward points.'} />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}
    {notice && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{notice}</p>}
    <form onSubmit={upload} className="card mb-5 grid gap-3 sm:grid-cols-2">
      <h2 className="font-bold sm:col-span-2">Upload a document</h2>
      <label className="text-sm font-semibold">Document type<select className="input mt-1" value={documentType} onChange={(e) => setDocumentType(e.target.value)}><option>Identity proof</option><option>Address proof</option><option>Signed agreement</option><option>Other</option></select></label>
      <label className="text-sm font-semibold">Display name (optional)<input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} placeholder="For example, Passport" /></label>
      <label className="text-sm font-semibold sm:col-span-2">File (PDF, JPG, PNG, WEBP · max 500 KB)<input id="tenant-document-file" className="input mt-1" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={chooseFile} /></label>
      {file && <p className="text-xs text-ink-soft sm:col-span-2">Selected: {file.name}</p>}
      <div className="sm:col-span-2"><button className="btn-primary" disabled={busy || (!landlordView && !dataUrl)}>{busy ? 'Uploading…' : 'Upload document'}</button></div>
    </form>
    {documents === null ? <Loading /> : documents.length === 0 ? <div className="card py-10 text-center"><p className="font-bold">{landlordView ? 'No documents yet' : 'No documents uploaded yet'}</p><p className="mt-1 text-sm text-ink-soft">{landlordView ? 'Upload a document above or wait for tenant documents.' : 'Upload a document above to share it with your landlord.'}</p></div> : landlordView ?
      <div className="card overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs font-bold uppercase text-ink-soft"><th className="p-3">Document</th><th className="p-3">Type</th><th className="p-3">Uploaded by</th><th className="p-3">Tenant / property</th><th className="p-3">Date uploaded</th><th className="p-3">File</th></tr></thead><tbody>{documents.map((doc) => <tr key={doc.id} className="border-b align-top last:border-0"><td className="p-3 font-bold">{doc.name}</td><td className="p-3">{doc.document_type || 'Document'}</td><td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${doc.owner === 'Landlord' ? 'bg-blue-50 text-blue-800' : 'bg-amber-50 text-amber-800'}`}>{doc.owner === 'Landlord' ? 'Landlord' : 'Tenant'}</span></td><td className="p-3">{doc.owner === 'Landlord' ? 'My document' : <>{doc.tenant}<span className="block text-xs text-ink-soft">{doc.property}{doc.room ? ` · ${doc.room}` : ''}</span></>}</td><td className="p-3">{doc.created_at ? new Date(doc.created_at).toLocaleDateString('en-IN') : '—'}</td><td className="p-3">{doc.data_url?.startsWith('data:') ? <a className="btn-primary !px-3 !py-1.5 !text-xs" href={doc.data_url} target="_blank" rel="noreferrer">View</a> : fileLinks[doc.id] ? <a className="btn-primary !px-3 !py-1.5 !text-xs" href={fileLinks[doc.id]} target="_blank" rel="noreferrer">View</a> : <span className="text-xs text-ink-soft">Preparing…</span>}</td></tr>)}</tbody></table></div> :
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{documents.map((doc) => <article key={doc.id} className="card">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-100 text-xl">📄</span><div className="flex flex-wrap justify-end gap-2">{landlordView && <span className={`rounded-full px-3 py-1 text-xs font-bold ${doc.owner === 'Landlord' ? 'bg-blue-50 text-blue-800' : 'bg-amber-50 text-amber-800'}`}>{doc.owner === 'Landlord' ? 'Landlord document' : 'Tenant document'}</span>}<span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{doc.document_type}</span></div></div>
        <h2 className="break-words font-extrabold">{doc.name}</h2>
        {landlordView && <p className="mt-1 text-sm text-ink-soft">{doc.owner === 'Landlord' ? 'My document' : `${doc.tenant} · ${doc.property}, ${doc.room}`}</p>}
        <p className="mt-1 text-xs text-ink-soft">Uploaded {new Date(doc.created_at).toLocaleDateString('en-IN')}</p>
        <a className="btn-primary mt-4 inline-flex" href={doc.data_url} target="_blank" rel="noreferrer">View document</a>
      </article>)}</div>}
  </>;
}
