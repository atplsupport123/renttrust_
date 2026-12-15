import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Badge, ErrorNote, Loading, PageHeader } from '../components/ui';
import { api, uploadFile } from '../lib/api';

const DOCS: Record<string, { label: string; hint: string; placeholder: string; back: boolean }> = {
  aadhaar: { label: 'Aadhaar card', hint: '12 digits', placeholder: '1234 5678 9012', back: true },
  pan: { label: 'PAN card', hint: 'Like ABCDE1234F', placeholder: 'ABCDE1234F', back: false },
  passport: { label: 'Passport', hint: 'Like A1234567', placeholder: 'A1234567', back: true },
  driving_licence: { label: 'Driving licence', hint: 'As printed on the card', placeholder: 'MH0120110012345', back: true },
  voter_id: { label: 'Voter ID', hint: 'Like ABC1234567', placeholder: 'ABC1234567', back: true },
};

interface KycState {
  verification: 'pending' | 'verified';
  latest: null | { id: string; documentType: string; documentNumber: string; status: 'pending' | 'approved' | 'rejected'; rejectionReason: string | null; submittedAt: string };
}

export default function Kyc() {
  const { user } = useAuth();
  const [state, setState] = useState<KycState | null>(null);
  const [docType, setDocType] = useState('aadhaar');
  const [number, setNumber] = useState('');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [dob, setDob] = useState('');
  const [files, setFiles] = useState<{ front?: File; back?: File; selfie?: File }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = () => api<KycState>('/kyc/me').then(setState).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    if (!files.front) { setError('Add a photo of the front of your ID.'); return; }
    setBusy(true);
    try {
      const front = await uploadFile(files.front, 'kyc-document');
      const back = files.back ? await uploadFile(files.back, 'kyc-document') : null;
      const selfie = files.selfie ? await uploadFile(files.selfie, 'kyc-selfie') : null;
      await api('/kyc', { body: {
        documentType: docType, documentNumber: number, fullName, dateOfBirth: dob || undefined,
        frontUploadId: front.id, backUploadId: back?.id, selfieUploadId: selfie?.id,
      } });
      setNumber(''); setFiles({});
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  if (!state) return error ? <ErrorNote message={error} /> : <Loading />;
  const latest = state.latest;
  const canSubmit = state.verification !== 'verified' && latest?.status !== 'pending';
  const doc = DOCS[docType];
  const fileInput = (key: 'front' | 'back' | 'selfie', label: string, accept: string, required = false) => (
    <label className="block text-sm font-semibold">{label}{required && <span className="text-rose-600"> *</span>}
      <input className="input mt-1" type="file" accept={accept} onChange={(e) => setFiles({ ...files, [key]: e.target.files?.[0] })} />
    </label>
  );

  return <>
    <PageHeader title="KYC verification" subtitle="Verify your identity to raise your trust score and build trust with landlords and tenants." />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}

    <section className="card mb-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm text-ink-soft">Status</p>
        <p className="text-xl font-extrabold">
          {state.verification === 'verified' ? 'Verified ✓' : latest?.status === 'pending' ? 'Under review' : latest?.status === 'rejected' ? 'Needs another try' : 'Not verified yet'}
        </p>
        {latest && <p className="mt-1 text-xs text-ink-soft">{DOCS[latest.documentType]?.label ?? latest.documentType} {latest.documentNumber} · submitted {new Date(latest.submittedAt).toLocaleDateString('en-IN')}</p>}
      </div>
      <Badge value={state.verification === 'verified' ? 'verified' : latest?.status ?? 'pending'} />
    </section>

    {latest?.status === 'rejected' && latest.rejectionReason && <p className="mb-5 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Your last submission was not accepted: {latest.rejectionReason}</p>}
    {latest?.status === 'pending' && <p className="mb-5 rounded-xl bg-brand-100/50 p-3 text-sm">Our team is reviewing your documents. This usually takes less than a working day.</p>}

    {canSubmit && <form onSubmit={submit} className="card grid gap-4 sm:grid-cols-2">
      <h2 className="font-bold sm:col-span-2">Submit your ID</h2>
      <label className="text-sm font-semibold">ID type<select className="input mt-1" value={docType} onChange={(e) => setDocType(e.target.value)}>
        {Object.entries(DOCS).map(([key, d]) => <option key={key} value={key}>{d.label}</option>)}
      </select></label>
      <label className="text-sm font-semibold">ID number <span className="font-normal text-ink-soft">({doc.hint})</span>
        <input className="input mt-1 uppercase" required value={number} onChange={(e) => setNumber(e.target.value)} placeholder={doc.placeholder} maxLength={20} autoComplete="off" />
      </label>
      <label className="text-sm font-semibold">Name as on the ID<input className="input mt-1" required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} /></label>
      <label className="text-sm font-semibold">Date of birth (optional)<input className="input mt-1" type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></label>
      {fileInput('front', 'Front of ID', 'image/jpeg,image/png,image/webp,application/pdf', true)}
      {doc.back ? fileInput('back', 'Back of ID', 'image/jpeg,image/png,image/webp,application/pdf') : <div />}
      {fileInput('selfie', 'Selfie holding your ID (optional, speeds up review)', 'image/jpeg,image/png,image/webp')}
      <p className="text-xs text-ink-soft sm:col-span-2">Files: JPG, PNG, WebP or PDF, up to 5 MB each. We store only the last 4 characters of your ID number. Only Renttrust reviewers can see your ID images, not landlords.</p>
      <div className="sm:col-span-2"><button className="btn-primary" disabled={busy}>{busy ? 'Uploading…' : 'Submit for verification'}</button></div>
    </form>}
  </>;
}
