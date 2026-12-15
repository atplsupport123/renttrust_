import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { ErrorNote, PageHeader } from '../components/ui';
import { api } from '../lib/api';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', profileImage: '' });
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [documents, setDocuments] = useState<any[]>([]);
  const [documentType, setDocumentType] = useState('Identity proof');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [documentData, setDocumentData] = useState('');
  const [uploadingDocument, setUploadingDocument] = useState(false);

  useEffect(() => {
    api('/auth/me').then((u) => setForm({ fullName: u.fullName, email: u.email, phone: u.phone, profileImage: u.profileImage ?? '' }));
    api<any[]>('/auth/me/documents').then(setDocuments).catch((e) => setError(e.message));
  }, []);
  const set = (k: 'fullName' | 'email' | 'phone') => (e: ChangeEvent<HTMLInputElement>) => { setSaved(false); setForm({ ...form, [k]: e.target.value }); };
  const chooseImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    setError(''); setSaved(false);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError('Choose a JPG, PNG, or WebP image.'); e.target.value = ''; return; }
    if (file.size > 500_000) { setError('Profile image must be 500 KB or smaller.'); e.target.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => setForm((current) => ({ ...current, profileImage: String(reader.result ?? '') }));
    reader.onerror = () => setError('Could not read the selected image.');
    reader.readAsDataURL(file);
  };

  const chooseDocument = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null; setDocumentFile(file); setDocumentData('');
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError('Choose a PDF, JPG, PNG, or WebP document.'); setDocumentFile(null); e.target.value = ''; return; }
    if (file.size > 500_000) { setError('Document must be 500 KB or smaller.'); setDocumentFile(null); e.target.value = ''; return; }
    const reader = new FileReader(); reader.onload = () => setDocumentData(String(reader.result ?? ''));
    reader.onerror = () => setError('Could not read the selected document.'); reader.readAsDataURL(file);
  };

  const uploadDocument = async () => {
    if (!documentFile || !documentData) { setError('Choose a document to upload.'); return; }
    setError(''); setUploadingDocument(true);
    try {
      await api('/auth/me/documents', { body: { name: documentFile.name, documentType, mimeType: documentFile.type, dataUrl: documentData } });
      setDocuments(await api<any[]>('/auth/me/documents')); setDocumentFile(null); setDocumentData(''); setSaved(false);
      const input = document.getElementById('profile-document-file') as HTMLInputElement | null; if (input) input.value = '';
    } catch (e: any) { setError(e.message); } finally { setUploadingDocument(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError('');
    try { setUser(await api('/auth/me', { method: 'PUT', body: form })); setSaved(true); } catch (err: any) { setError(err.message); }
  };

  return (
    <>
      <PageHeader title="My Profile" subtitle="Personal account settings & credentials" />
      <form onSubmit={submit} className="card max-w-lg space-y-4">
        {form.profileImage ? <img src={form.profileImage} alt="Profile" className="h-16 w-16 rounded-full object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-gold to-gold-300 text-2xl font-extrabold text-forest-800">{user?.fullName[0]}</span>}
        <label className="block text-sm font-semibold">Profile image (JPG, PNG, WebP · max 500 KB)<input className="input mt-1 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>
        <label className="block text-sm font-semibold">Full name<input className="input mt-1" value={form.fullName} onChange={set('fullName')} required /></label>
        <label className="block text-sm font-semibold">Email<input className="input mt-1" type="email" value={form.email} onChange={set('email')} required /></label>
        <label className="block text-sm font-semibold">Phone<input className="input mt-1" value={form.phone} onChange={set('phone')} required /></label>
        <section className="space-y-3 border-t border-slate-100 pt-4"><div><h2 className="font-bold">Profile documents</h2><p className="text-xs text-ink-soft">Upload Identity proof and Address proof to earn 100 reward points. (PDF, JPG, PNG, WebP · max 500 KB each.)</p></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Document type<select className="input mt-1" value={documentType} onChange={(e) => setDocumentType(e.target.value)}><option>Identity proof</option><option>Address proof</option><option>Other</option></select></label><label className="text-sm font-semibold">Choose file<input id="profile-document-file" className="input mt-1" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={chooseDocument} /></label></div>{documentFile && <p className="text-xs text-ink-soft">Selected: {documentFile.name}</p>}<button type="button" className="btn-soft" disabled={uploadingDocument || !documentData} onClick={uploadDocument}>{uploadingDocument ? 'Uploading…' : 'Upload document'}</button>{documents.length > 0 && <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">{documents.map((doc) => <li key={doc.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm"><span className="truncate">{doc.name} · {doc.document_type}</span><a className="font-bold text-brand hover:underline" href={doc.data_url} target="_blank" rel="noreferrer">View</a></li>)}</ul>}</section>
        {error && <ErrorNote message={error} />}
        {saved && <p className="text-sm font-semibold text-emerald-700" role="status">Changes saved.</p>}
        <button className="btn-primary w-full">Save changes</button>
        {user?.role === 'tenant' && <Link className="btn-soft w-full" to="/tenant/documents">Upload or manage my documents</Link>}
        {user && <Link className="btn-soft w-full" to={`/forgot-password/${user.role}`}>Forgot / change password</Link>}
      </form>
    </>
  );
}
