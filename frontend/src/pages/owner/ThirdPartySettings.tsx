import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import PaymentGatewaySettings from './PaymentGatewaySettings';

type ProviderSettings = { enabled: boolean; config: Record<string, string>; configured: Record<string, boolean>; updatedAt: string | null };
type SettingsMap = Record<string, ProviderSettings>;
const blank = (): ProviderSettings => ({ enabled: false, config: {}, configured: {}, updatedAt: null });
const titleFor = (id: string) => ({ 'google-login': 'Google Login', 'facebook-login': 'Facebook Login', 'apple-login': 'Apple Login', smtp: 'SMTP Mail Config', '2factor': '2Factor SMS', 'google-maps': 'Google Map API Setup', wati: 'WhatsApp OTP Verification (WATI)' }[id] ?? id);

export default function ThirdPartySettings() {
  const [settings, setSettings] = useState<SettingsMap | null>(null);
  const [secrets, setSecrets] = useState<Record<string, Record<string, string>>>({});
  const [tab, setTab] = useState('razorpay');
  const [testEmail, setTestEmail] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => {
    api<SettingsMap>('/owner/third-party/settings').then(setSettings).catch((e) => setError(e.message));
    api<{url:string}>('/owner/third-party/wati/webhook-url').then((data) => setWebhookUrl(data.url)).catch(() => undefined);
  };
  useEffect(() => { load(); }, []);

  const update = (provider: string, patch: Partial<ProviderSettings>) => setSettings((current) => current ? { ...current, [provider]: { ...current[provider], ...patch } } : current);
  const configField = (provider: string, key: string, value: string) => update(provider, { config: { ...settings![provider].config, [key]: value } });
  const secretField = (provider: string, key: string, value: string) => setSecrets((current) => ({ ...current, [provider]: { ...current[provider], [key]: value } }));

  const save = async (provider: string, event?: FormEvent) => {
    event?.preventDefault();
    if (!settings) return;
    setSaving(provider); setError(''); setNotice('');
    try {
      const saved = await api<ProviderSettings>(`/owner/third-party/${provider}`, { method: 'PUT', body: { enabled: settings[provider].enabled, config: settings[provider].config, secrets: secrets[provider] ?? {} } });
      update(provider, saved); setSecrets((current) => ({ ...current, [provider]: {} }));
      setNotice(`${titleFor(provider)} settings saved securely.`);
    } catch (e: any) { setError(e.message); } finally { setSaving(null); }
  };

  const reset = async (provider: string) => {
    setSaving(provider); setError(''); setNotice('');
    try {
      const cleared = await api<ProviderSettings>(`/owner/third-party/${provider}`, { method: 'PUT', body: { reset: true } });
      update(provider, cleared); setSecrets((current) => ({ ...current, [provider]: {} })); setNotice(`${titleFor(provider)} settings reset.`);
    } catch (e: any) { setError(e.message); } finally { setSaving(null); }
  };

  const sendTestMail = async (event: FormEvent) => {
    event.preventDefault(); setTesting(true); setError(''); setNotice('');
    try { await api('/owner/third-party/mail/test', { method: 'POST', body: { to: testEmail } }); setNotice(`Test email sent to ${testEmail}.`); }
    catch (e: any) { setError(e.message); } finally { setTesting(false); }
  };

  const sendTestOtp = async (event: FormEvent) => {
    event.preventDefault(); setTesting(true); setError(''); setNotice('');
    try { await api('/owner/third-party/wati/test-otp', { method: 'POST', body: { phone: testPhone } }); setNotice(`Test OTP sent to ${testPhone}.`); }
    catch (e: any) { setError(e.message); } finally { setTesting(false); }
  };
  const copyWebhook = async () => {
    try { await navigator.clipboard.writeText(webhookUrl); setNotice('WATI webhook URL copied.'); }
    catch { setError('Could not copy the webhook URL. Select and copy it manually.'); }
  };

  if (!settings) return error ? <ErrorNote message={error} /> : <Loading />;
  const tabs = [
    ['razorpay', 'Razorpay'], ['social', 'Social Media Login'], ['smtp', 'Mail Config'], ['2factor', 'SMS Config'], ['wati', 'WhatsApp OTP & Alerts'], ['maps', 'Google Map APIs'],
  ];
  const card = (provider: string, children: ReactNode, className = '') => {
    const value = settings[provider] ?? blank();
    return <form key={provider} onSubmit={(event) => save(provider, event)} className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card ${className}`}>
      <div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 via-rose-400 to-emerald-400" />
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4"><h2 className="font-extrabold">{titleFor(provider)}</h2><label className="flex items-center gap-2 text-xs font-bold text-ink-soft"><span>{value.enabled ? 'ON' : 'OFF'}</span><input type="checkbox" checked={value.enabled} onChange={(e) => update(provider, { enabled: e.target.checked })} aria-label={`Enable ${titleFor(provider)}`} className="h-4 w-4 accent-emerald-600" /></label></div>
      <div className="space-y-4 p-5">{children}<p className="text-xs text-ink-soft">Secret values are encrypted and never shown again. Leave a secret blank to keep the saved value.</p><div className="flex justify-end gap-2"><button type="button" className="btn-soft !px-3 !py-2 text-xs" disabled={saving === provider} onClick={() => reset(provider)}>Reset</button><button className="btn-primary !px-4 !py-2 text-xs" disabled={saving === provider}>{saving === provider ? 'Saving…' : 'Save'}</button></div></div>
    </form>;
  };
  const input = (provider: string, key: string, label: string, options: { secret?: boolean; placeholder?: string; type?: string; required?: boolean; readOnly?: boolean } = {}) => {
    const value = settings[provider] ?? blank();
    const val = options.secret ? secrets[provider]?.[key] ?? '' : value.config[key] ?? '';
    const placeholder = options.secret && value.configured[key] ? 'Saved securely · enter to replace' : options.placeholder ?? `Enter ${label.toLowerCase()}`;
    return <label key={`${provider}-${key}`} className="block text-sm font-semibold">{label}{options.required && <span className="text-rose-600"> *</span>}<input className="input mt-1" type={options.secret ? 'password' : options.type ?? 'text'} autoComplete={options.secret ? 'new-password' : undefined} required={Boolean(value.enabled && options.required && !value.configured[key])} readOnly={options.readOnly} value={val} placeholder={placeholder} onChange={(event) => options.secret ? secretField(provider, key, event.target.value) : configField(provider, key, event.target.value)} /></label>;
  };

  return <>
    <PageHeader title="3rd Party" subtitle="Configure payment, login, mail, SMS and map providers for the Admin Panel." />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}{notice && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{notice}</p>}
    <nav className="mb-5 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-card" aria-label="Third-party categories">{tabs.map(([key,label]) => <button key={key} type="button" className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${tab === key ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-md' : 'text-ink-soft hover:bg-slate-50 hover:text-ink'}`} onClick={() => setTab(key)}>{label}</button>)}</nav>
    {tab === 'razorpay' && <PaymentGatewaySettings />}
    {tab === 'social' && <div className="grid gap-4 xl:grid-cols-2">
      {card('google-login', <>{input('google-login','callbackUri','Callback URI',{placeholder:'https://your-domain/api/auth/google/callback',required:true})}{input('google-login','clientId','Store Client ID',{required:true})}{input('google-login','clientSecret','Store Client Secret Key',{secret:true,required:true})}</>)}
      {card('facebook-login', <>{input('facebook-login','callbackUri','Callback URI',{placeholder:'https://your-domain/api/auth/facebook/callback',required:true})}{input('facebook-login','clientId','Store Client ID',{required:true})}{input('facebook-login','clientSecret','Store Client Secret Key',{secret:true,required:true})}</>)}
      {card('apple-login', <>{input('apple-login','clientId','Client ID',{required:true})}{input('apple-login','teamId','Team ID',{required:true})}{input('apple-login','keyId','Key ID',{required:true})}{input('apple-login','callbackUri','Callback URI',{placeholder:'https://your-domain/api/auth/apple/callback',required:true})}{input('apple-login','privateKey','Private Key',{secret:true,required:true})}</>)}
    </div>}
    {tab === 'smtp' && <div className="space-y-4">
      {card('smtp', <div className="grid gap-3 sm:grid-cols-2">{input('smtp','mailerName','Mailer Name',{required:true})}{input('smtp','host','Host',{required:true})}{input('smtp','port','Port',{type:'number',required:true})}{input('smtp','username','Username')}{input('smtp','fromEmail','Email ID',{type:'email',required:true})}<label className="block text-sm font-semibold">Encryption<select className="input mt-1" value={settings.smtp.config.encryption ?? 'TLS'} onChange={(e) => configField('smtp','encryption',e.target.value)}><option>TLS</option><option>SSL</option><option>None</option></select></label>{input('smtp','password','Password',{secret:true,required:true})}<p className="text-xs text-ink-soft sm:col-span-2">Driver: SMTP</p></div>)}
      <form onSubmit={sendTestMail} className="card flex flex-col gap-3 sm:flex-row sm:items-end"><label className="flex-1 text-sm font-semibold">Send test mail to<input className="input mt-1" type="email" required value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="name@example.com" /></label><button className="btn-primary" disabled={testing}>{testing ? 'Sending…' : '✉ Send test mail'}</button></form>
    </div>}
    {tab === '2factor' && <div className="mb-4 rounded-xl border-l-4 border-blue-500 bg-blue-50 p-4 text-sm text-slate-700">Use the API key from your 2Factor account. SMS delivery uses the configured provider when enabled.</div>}
    {tab === '2factor' && <div className="grid gap-4 xl:grid-cols-2">{card('2factor', <>{input('2factor','apiKey','API Key',{secret:true,required:true})}</>)}</div>}
    {tab === 'wati' && <div className="space-y-4">
      <div className="rounded-xl border-l-4 border-blue-500 bg-blue-50 p-4 text-sm text-slate-700">Connect your WATI account to deliver sign-up OTPs and approved transactional WhatsApp templates. Approve the templates in WATI before using them here.</div>
      {card('wati', <>
        <div className="grid gap-4 md:grid-cols-3">
          {input('wati','apiEndpoint','WATI_API_ENDPOINT',{required:true,placeholder:'https://live-server-XXXXX.wati.io'})}
          {input('wati','accessToken','WATI_ACCESS_TOKEN',{secret:true,required:true})}
          {input('wati','channelNumber','WhatsApp Number',{required:true,placeholder:'+919876543210'})}
          {input('wati','otpTemplate','WATI OTP Template',{required:true,placeholder:'login_otp'})}
          {input('wati','otpParamName','OTP Parameter Name',{placeholder:'1'})}
          {input('wati','broadcastName','Broadcast Name',{placeholder:'Renttrust'})}
        </div>
        <section className="overflow-hidden rounded-2xl border border-slate-200"><div className="border-b border-slate-100 bg-slate-50 px-4 py-3"><h3 className="font-extrabold">Transactional Notification Templates</h3><p className="text-xs text-ink-soft">Approved WATI template names used for automatic WhatsApp updates.</p></div><div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {input('wati','welcomeTemplate','Welcome Customer')}{input('wati','orderConfirmationTemplate','Order Confirmation')}{input('wati','paymentSuccessTemplate','Payment Success')}{input('wati','orderShippedTemplate','Order Shipped')}{input('wati','outForDeliveryTemplate','Out for Delivery')}{input('wati','orderDeliveredTemplate','Order Delivered')}{input('wati','orderCancelledTemplate','Order Cancelled')}{input('wati','passwordResetTemplate','Password Reset OTP')}{input('wati','reminderTemplate','Payment Reminder')}{input('wati','dueTodayTemplate','Payment Due Today')}{input('wati','overdueTemplate','Payment Overdue')}
        </div></section>
        <label className="block text-sm font-semibold">WATI Webhook URL <span className="font-normal text-ink-soft">(copy this into WATI webhook settings)</span><span className="mt-1 flex gap-2"><input className="input !mt-0" readOnly value={webhookUrl} placeholder="Loading webhook URL…"/><button type="button" className="btn-soft shrink-0" disabled={!webhookUrl} onClick={copyWebhook}>Copy</button></span></label>
      </>)}
      <form onSubmit={sendTestOtp} className="card flex flex-col gap-3 sm:flex-row sm:items-end"><div className="flex-1"><p className="font-bold">Test WhatsApp OTP delivery</p><p className="text-xs text-ink-soft">Send a real test OTP using the saved WATI OTP template.</p><label className="mt-2 block text-sm font-semibold">WhatsApp number<input className="input mt-1" required value={testPhone} onChange={(e)=>setTestPhone(e.target.value)} placeholder="+919876543210 (with country code)" /></label></div><button className="btn-primary" disabled={testing || !settings.wati?.enabled}>{testing?'Sending…':'➤ Send Test OTP'}</button></form>
    </div>}
    {tab === 'maps' && <div className="card overflow-hidden !p-0"><div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-400" /><form onSubmit={(event) => save('google-maps', event)} className="space-y-4 p-5"><div className="flex items-center justify-between"><div><h2 className="font-extrabold">Google Map API Setup</h2><p className="text-xs text-ink-soft">Restrict the client key by website referrer and server key by IP in Google Cloud.</p></div><label className="flex items-center gap-2 text-xs font-bold">{settings['google-maps'].enabled ? 'ON' : 'OFF'}<input type="checkbox" checked={settings['google-maps'].enabled} onChange={(e) => update('google-maps',{enabled:e.target.checked})} /></label></div><div className="grid gap-4 md:grid-cols-2">{input('google-maps','clientKey','Map API Key (Client)',{secret:true,required:true})}{input('google-maps','serverKey','Map API Key (Server)',{secret:true,required:true})}</div><p className="text-xs text-ink-soft">Credentials are encrypted on the server and never returned to the browser.</p><div className="flex justify-end gap-2"><button type="button" className="btn-soft" onClick={() => reset('google-maps')}>Reset</button><button className="btn-primary" disabled={saving === 'google-maps'}>{saving === 'google-maps' ? 'Saving…' : 'Submit'}</button></div></form></div>}
  </>;
}
