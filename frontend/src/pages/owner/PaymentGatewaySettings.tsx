import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';

type GatewaySettings = { enabled: boolean; mode: 'test' | 'live'; title: string; hasApiKey: boolean; hasApiSecret: boolean; logoDataUrl: string; updatedAt: string | null };
const empty: GatewaySettings = { enabled: false, mode: 'test', title: 'Razorpay', hasApiKey: false, hasApiSecret: false, logoDataUrl: '', updatedAt: null };

export default function PaymentGatewaySettings({ role = 'owner' }: { role?: 'owner' | 'landlord' }) {
  const endpoint = `/${role}/payment-gateway/razorpay`;
  const [settings, setSettings] = useState<GatewaySettings | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [selectedLogo, setSelectedLogo] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => { api<GatewaySettings>(endpoint).then(setSettings).catch((e) => setError(e.message)); }, [endpoint]);

  const chooseLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setError('Choose a PNG, JPG or WebP logo image.'); event.target.value = ''; return; }
    if (file.size > 500_000) { setError('Logo must be 500 KB or smaller.'); event.target.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => { setSelectedLogo(String(reader.result ?? '')); setRemoveLogo(false); };
    reader.onerror = () => setError('Could not read that logo file.');
    reader.readAsDataURL(file);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!settings) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const updated = await api<GatewaySettings>(endpoint, {
        method: 'PUT', body: {
          enabled: settings.enabled, mode: settings.mode, title: settings.title,
          apiKey, apiSecret, logoDataUrl: selectedLogo, removeLogo,
        },
      });
      setSettings(updated); setApiKey(''); setApiSecret(''); setSelectedLogo(''); setRemoveLogo(false);
      setNotice('Razorpay settings saved securely.');
    } catch (e: any) { setError(e.message); } finally { setSaving(false); }
  };

  if (!settings) return error ? <ErrorNote message={error} /> : <Loading />;
  const logo = selectedLogo || (!removeLogo ? settings.logoDataUrl : '');

  return (
    <>
      <PageHeader title="Razorpay" subtitle={role === 'landlord' ? 'Configure Razorpay for your property payments.' : 'Configure the payment gateway for the admin account.'} />
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {notice && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{notice}</p>}
      <form onSubmit={save} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-5 sm:px-8">
          <h2 className="text-lg font-extrabold">RAZORPAY</h2>
          <label className="flex items-center gap-3 text-sm font-bold text-ink-soft"><span>{settings.enabled ? 'ON' : 'OFF'}</span><input aria-label="Enable Razorpay" type="checkbox" className="peer sr-only" checked={settings.enabled} onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })} /><span className={`relative h-8 w-14 rounded-full transition ${settings.enabled ? 'bg-brand' : 'bg-slate-300'}`}><i className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${settings.enabled ? 'left-7' : 'left-1'}`} /></span></label>
        </div>
        <div className="mx-auto max-w-4xl space-y-5 px-6 py-8 sm:px-8">
          <div className="flex min-h-32 items-center justify-center rounded-2xl bg-white">
            {logo ? <img src={logo} alt={`${settings.title} logo`} className="max-h-28 max-w-[75%] object-contain" /> : <span className="text-4xl font-extrabold italic tracking-tight text-[#0b2854]">Razorpay</span>}
          </div>
          <label className="block text-sm font-semibold">Environment<select className="input mt-1" value={settings.mode} onChange={(e) => setSettings({ ...settings, mode: e.target.value as 'test' | 'live' })}><option value="test">Test</option><option value="live">Live</option></select></label>
          <label className="block text-sm font-semibold">API Key <span className="text-rose-600">*</span><input className="input mt-1" type="password" autoComplete="new-password" value={apiKey} placeholder={settings.hasApiKey ? 'Saved securely · enter to replace' : 'Enter Razorpay API key'} onChange={(e) => setApiKey(e.target.value)} /></label>
          <label className="block text-sm font-semibold">API Secret <span className="text-rose-600">*</span><input className="input mt-1" type="password" autoComplete="new-password" value={apiSecret} placeholder={settings.hasApiSecret ? 'Saved securely · enter to replace' : 'Enter Razorpay API secret'} onChange={(e) => setApiSecret(e.target.value)} /></label>
          <label className="block text-sm font-semibold">Payment Gateway Title <span className="text-rose-600">*</span><input className="input mt-1" required maxLength={80} value={settings.title} onChange={(e) => setSettings({ ...settings, title: e.target.value })} /></label>
          <label className="block text-sm font-semibold">Choose Logo<input className="input mt-1 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2" type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseLogo} /></label>
          {(settings.logoDataUrl || selectedLogo) && <button type="button" className="text-sm font-semibold text-red-700 hover:underline" onClick={() => { setSelectedLogo(''); setRemoveLogo(true); }}>Remove logo</button>}
          <p className="text-xs text-ink-soft">Credentials are encrypted on the server and are never returned to the browser. Leave a credential blank to keep the saved value.</p>
          <div className="flex justify-end"><button className="btn-primary min-w-28" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div>
        </div>
      </form>
    </>
  );
}
