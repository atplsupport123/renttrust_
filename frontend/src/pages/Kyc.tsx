import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Badge, ErrorNote, Loading, PageHeader } from '../components/ui';
import { api, fileLink, uploadFile } from '../lib/api';

type Item = { id:string; name:string; description:string; required:boolean; submission_id:string|null; status:string|null; rejection_reason:string|null; submitted:string|null; file_url:string|null };

export default function Kyc() {
  const { user } = useAuth();
  const [items,setItems] = useState<Item[]|null>(null);
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [links,setLinks] = useState<Record<string,string>>({});
  const load = () => api<Item[]>('/kyc/requirements').then(setItems).catch(e=>setError(e.message));
  useEffect(()=>{load();},[]);
  useEffect(()=>{ items?.forEach(async item=>{ if(item.file_url && !links[item.id]) { try { const link=await fileLink(item.file_url); setLinks(v=>({...v,[item.id]:link})); } catch {} } }); },[items]);
  const submit = async (item:Item,file?:File) => {
    if(!file) return;
    setBusy(item.id); setError('');
    try { const upload=await uploadFile(file,'kyc-document'); await api('/kyc/documents',{body:{requirementId:item.id,uploadId:upload.id}}); await load(); }
    catch(e:any){setError(e.message);} finally{setBusy('');}
  };
  if(!items) return error ? <ErrorNote message={error}/> : <Loading/>;
  return <>
    <PageHeader title="KYC documents" subtitle="Upload the documents requested by Renttrust. The admin reviews each submission." />
    {error && <div className="mb-4"><ErrorNote message={error}/></div>}
    {!items.length ? <div className="card py-10 text-center"><p className="font-bold">No documents requested yet</p><p className="mt-1 text-sm text-ink-soft">The admin checklist will appear here when it is set up.</p></div> :
      <div className="card overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-xs font-bold uppercase text-ink-soft"><th className="p-3">Document</th><th className="p-3">Description</th><th className="p-3">Status</th><th className="p-3">Submitted</th><th className="p-3">File / upload</th></tr></thead><tbody>{items.map(item=><tr key={item.id} className="border-b align-top last:border-0"><td className="p-3 font-bold">{item.name} {item.required && <span className="text-rose-600">*</span>}</td><td className="p-3 text-ink-soft">{item.rejection_reason ? `Please upload again: ${item.rejection_reason}` : item.description || 'Upload a clear photo or PDF.'}</td><td className="p-3"><Badge value={item.status || 'needed'}/></td><td className="p-3">{item.submitted ? new Date(item.submitted).toLocaleDateString('en-IN') : '—'}</td><td className="p-3">{item.file_url && links[item.id] && <a className="mr-3 font-semibold text-brand-700 underline" href={links[item.id]} target="_blank" rel="noreferrer">View file</a>}{item.status==='pending' ? <span className="text-xs text-ink-soft">Waiting for admin review</span> : <label className="block max-w-56 text-xs font-semibold">{busy===item.id?'Uploading…':item.submission_id?'Replace document':'Choose document'}<input className="input mt-1 !text-xs" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>submit(item,e.target.files?.[0])} disabled={busy===item.id}/></label>}</td></tr>)}</tbody></table></div>}
    <p className="mt-4 text-xs text-ink-soft">Signed in as {user?.fullName}. Files can be PDF, JPG, PNG or WebP up to 5 MB.</p>
  </>;
}
