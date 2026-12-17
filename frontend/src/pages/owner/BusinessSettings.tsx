import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { ErrorNote, Loading, PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { applyBranding, toBranding, useBranding } from '../../lib/branding';

type Settings = {
  general: Record<string, any>;
  paymentOptions: Record<string, any>;
  invoice: Record<string, any>;
  updatedAt?: string;
};
const defaults: Settings = {
  general: {
    companyName: 'Renttrust', phone: '+91 98765 43210', email: 'hello@renttrust.in', country: 'India', timezone: 'Asia/Kolkata', language: 'English', companyAddress: 'SCO 12, Sector 67, Mohali, Punjab 160062, India', latitude: '', longitude: '',
    maintenanceMode: false, currency: 'INR', currencyPosition: 'left', forgotPasswordVerification: 'email', emailVerification: true, otpVerification: false,
    pagination: 10, copyrightText: '© Renttrust. All rights reserved.', decimalDigits: 2, appStoreEnabled: false, appStoreUrl: '', playStoreEnabled: false, playStoreUrl: '',
    primaryColor: '#0f766e', backgroundColor: '#e0f0ec', secondaryColor: '#143c32', headerLogo: '', footerLogo: '', favicon: '', loadingGif: '', appLogo: '',
  },
  paymentOptions: { cashOnDelivery: false, digitalPayment: true, offlinePayment: true },
  invoice: { termsUrl: '', businessIdentityType: 'GSTIN', businessIdentityNumber: '', supplierState: '', supplierStateCode: '', invoiceLogo: '' },
};
const tabs = [['general','General'],['payment-options','Payment Options'],['invoice','Invoice']];
const imageLabels: Record<string,string> = { headerLogo:'Website Header Logo', footerLogo:'Website Footer Logo', favicon:'Website Favicon', loadingGif:'Loading GIF', appLogo:'App Logo', invoiceLogo:'Invoice Logo' };

function readImage(file: File): Promise<string> {
  if (file.size > 180_000) return Promise.reject(new Error('Choose an image smaller than 180 KB.'));
  return new Promise((resolve,reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result ?? '')); reader.onerror = () => reject(new Error('Could not read the selected image.')); reader.readAsDataURL(file); });
}

export default function BusinessSettings() {
  const { setBranding } = useBranding();
  const [settings,setSettings] = useState<Settings | null>(null);
  const [tab,setTab] = useState('general');
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const load = () => api<Settings>('/owner/business-settings').then((value) => setSettings({ ...defaults, ...value, general: { ...defaults.general, ...value.general, phone: value.general?.phone || defaults.general.phone, email: value.general?.email || defaults.general.email, companyAddress: value.general?.companyAddress || defaults.general.companyAddress }, paymentOptions: { ...defaults.paymentOptions, ...value.paymentOptions }, invoice: { ...defaults.invoice, ...value.invoice } })).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (settings) setBranding(toBranding(settings.general)); }, [settings?.general, setBranding]);
  useEffect(() => () => {
    api<{branding:Record<string,any>}>('/business-settings/public').then((data) => {
      const saved = toBranding(data.branding ?? {}); setBranding(saved); applyBranding(saved);
    }).catch(() => undefined);
  }, [setBranding]);

  const setField = (section: keyof Settings,key: string,value: any) => setSettings((current) => current ? { ...current, [section]: { ...(current[section] as Record<string,any>), [key]: value } } : current);
  const save = async (section: string,event?: FormEvent) => {
    event?.preventDefault(); if (!settings) return;
    setSaving(true); setError(''); setNotice('');
    try { await api(`/owner/business-settings/${section}`, { method:'PUT', body: settings[section === 'payment-options' ? 'paymentOptions' : section as keyof Settings] }); setNotice(`${tabs.find(([key]) => key === section)?.[1]} settings saved.`); }
    catch (e: any) { setError(e.message); } finally { setSaving(false); }
  };

  const input = (section: keyof Settings,key: string,label: string,type='text',optional=false) => {
    const values = settings![section] as Record<string,any>;
    const min = key === 'latitude' ? -90 : key === 'longitude' ? -180 : type === 'number' ? 0 : undefined;
    const max = key === 'latitude' ? 90 : key === 'longitude' ? 180 : undefined;
    return <label key={key} className="block text-sm font-semibold">{label}<input className="input mt-1" type={type} step={['latitude','longitude'].includes(key) ? 'any' : undefined} min={min} max={max} value={values[key] ?? ''} required={!optional} onChange={(e) => setField(section,key,e.target.value)} /></label>;
  };
  const select = (section: keyof Settings,key: string,label: string,options: [string,string][]) => {
    const values = settings![section] as Record<string,any>;
    return <label key={key} className="block text-sm font-semibold">{label}<select className="input mt-1" value={values[key] ?? options[0][0]} onChange={(e) => setField(section,key,e.target.value)}>{options.map(([value,text]) => <option key={value} value={value}>{text}</option>)}</select></label>;
  };
  const toggle = (section: keyof Settings,key: string,label: string,description?: string) => {
    const values = settings![section] as Record<string,any>;
    return <label key={key} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-3"><span><strong className="block text-sm">{label}</strong>{description && <small className="text-xs text-ink-soft">{description}</small>}</span><input className="h-4 w-4 accent-emerald-600" type="checkbox" checked={!!values[key]} onChange={(e) => setField(section,key,e.target.checked)} /></label>;
  };
  const imageUpload = (section: keyof Settings,key: string) => {
    const values = settings![section] as Record<string,any>;
    const change = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]; if (!file) return;
      setError('');
      try {
        const data = await readImage(file);
        const current = settings!;
        const total = ['headerLogo','footerLogo','favicon','loadingGif','appLogo'].reduce((sum,item) => sum + String(item === key && section === 'general' ? data : current.general[item] ?? '').length,0) + String(section === 'invoice' && key === 'invoiceLogo' ? data : current.invoice.invoiceLogo ?? '').length;
        if (total > 750_000) throw new Error('All branding images together exceed the 750 KB limit.');
        setField(section,key,data);
      } catch (e:any) { setError(e.message); }
      event.target.value = '';
    };
    return <div key={key} className="rounded-xl border border-slate-200 p-3"><label className="block text-sm font-semibold">{imageLabels[key]}<input className="input mt-2 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2" type="file" accept={key === 'loadingGif' ? 'image/gif,image/png,image/jpeg,image/webp' : 'image/png,image/jpeg,image/webp'} onChange={change} /></label>{values[key] && <div className="mt-2 flex items-center justify-between"><img src={values[key]} alt={`${imageLabels[key]} preview`} className={`rounded-lg border border-slate-100 object-contain p-1 ${key === 'favicon' ? 'h-12 w-12' : 'h-16 max-w-44'}`} /><button className="text-xs font-semibold text-red-700" type="button" onClick={() => setField(section,key,'')}>Remove</button></div>}</div>;
  };

  const resetBrandColors = () => {
    setField('general','primaryColor',defaults.general.primaryColor);
    setField('general','backgroundColor',defaults.general.backgroundColor);
    setField('general','secondaryColor',defaults.general.secondaryColor);
  };

  if (!settings) return error ? <ErrorNote message={error} /> : <Loading />;
  return <>
    <PageHeader title="Business Setup" subtitle="Manage Renttrust company, payment and invoice settings." />
    {error && <div className="mb-4"><ErrorNote message={error} /></div>}{notice && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{notice}</p>}
    <nav className="mb-5 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-card" aria-label="Business settings">{tabs.map(([key,label]) => <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-xl px-4 py-2.5 text-sm font-bold ${tab === key ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white shadow-md' : 'text-ink-soft hover:bg-slate-50'}`}>{label}</button>)}</nav>

    {tab === 'general' && <form onSubmit={(e) => save('general',e)} className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-400"/><div className="space-y-4 p-5"><h2 className="font-extrabold">System & Company Information</h2>{toggle('general','maintenanceMode','Maintenance mode','Keep Admin access available while maintenance mode is on.') }<div className="grid gap-3 md:grid-cols-3">{input('general','companyName','Company name')}{input('general','phone','Phone number','tel')}{input('general','email','Email','email')}{select('general','country','Country',[['India','India']])}{select('general','timezone','Time zone',[['Asia/Kolkata','(GMT+05:30) Kolkata'],['UTC','(GMT+00:00) UTC']])}{select('general','language','Language',[['English','English'],['Hindi','Hindi']])}{input('general','companyAddress','Company address','text',true)}{input('general','latitude','Latitude','number',true)}{input('general','longitude','Longitude','number',true)}</div></div></section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-400"/><div className="space-y-4 p-5"><h2 className="font-extrabold">Business Information</h2><div className="grid gap-3 md:grid-cols-3">{select('general','currency','Currency',[['INR','Indian Rupee (₹)']])}{select('general','currencyPosition','Currency position',[['left','(₹) Left'],['right','Right (₹)']])}{select('general','forgotPasswordVerification','Forgot password verification by',[['email','Email'],['phone','Phone (OTP)']])}{toggle('general','emailVerification','Email verification')}{toggle('general','otpVerification','OTP verification')}{input('general','pagination','Pagination','number')}{input('general','copyrightText','Company copyright text','text',true)}{input('general','decimalDigits','Digits after decimal point','number')}</div></div></section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-400"/><div className="space-y-4 p-5"><h2 className="font-extrabold">App Download Info</h2><div className="grid gap-3 md:grid-cols-2">{toggle('general','appStoreEnabled','Apple Store download link')}{input('general','appStoreUrl','App Store URL','url',true)}{toggle('general','playStoreEnabled','Google Play Store download link')}{input('general','playStoreUrl','Google Play URL','url',true)}</div></div></section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><div className="h-1" style={{background:`linear-gradient(90deg,${settings.general.primaryColor},${settings.general.secondaryColor})`}}/><div className="space-y-4 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold">Website Colors & Logos</h2><p className="text-xs text-ink-soft">Preview changes live. Save Information to publish them across the website.</p></div><button type="button" className="btn-soft !py-2 text-xs" onClick={resetBrandColors}>Reset colors</button></div><div className="grid gap-3 md:grid-cols-3">{input('general','primaryColor','Primary color','color')}{input('general','backgroundColor','Background color','color')}{input('general','secondaryColor','Secondary color','color')}</div><div className="grid gap-3 md:grid-cols-2">{['headerLogo','footerLogo','favicon','loadingGif','appLogo'].map((key) => imageUpload('general',key))}</div>
        <div><h3 className="mb-2 text-sm font-bold">Live website preview</h3><div className="overflow-hidden rounded-2xl border border-slate-200 shadow-card">
          <header className="flex min-h-16 items-center gap-3 px-5 py-3 text-white" style={{background:settings.general.secondaryColor}}>{settings.general.headerLogo || settings.general.appLogo ? <img src={settings.general.headerLogo || settings.general.appLogo} alt="Website logo preview" className="max-h-10 max-w-40 object-contain"/> : <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/20 font-extrabold">{String(settings.general.companyName || 'R')[0]}</span>}<strong>{settings.general.companyName || 'Your website name'}</strong></header>
          <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto]" style={{background:settings.general.backgroundColor}}><div><p className="text-xs font-semibold opacity-70">Dashboard preview</p><h4 className="mt-1 text-xl font-extrabold">Welcome to {settings.general.companyName || 'your website'}</h4><p className="mt-1 text-sm opacity-75">Primary buttons, page background and navigation use these colors.</p><button type="button" className="mt-4 rounded-xl px-4 py-2 text-sm font-bold text-white shadow" style={{background:settings.general.primaryColor}}>Sample primary button</button><button type="button" className="ml-2 rounded-xl px-4 py-2 text-sm font-bold text-white" style={{background:settings.general.secondaryColor}}>Secondary action</button></div><div className="flex items-center gap-2 rounded-xl p-3 text-sm font-bold text-white" style={{background:settings.general.secondaryColor}}>◈ Sidebar sample</div></div>
          <footer className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-xs text-white" style={{background:settings.general.secondaryColor}}>{settings.general.footerLogo && <img src={settings.general.footerLogo} alt="Footer logo preview" className="max-h-8 max-w-36 object-contain"/>}<span>{settings.general.copyrightText || `© ${settings.general.companyName}`}</span><span className="flex items-center gap-2">{settings.general.favicon && <img src={settings.general.favicon} alt="Favicon preview" className="h-5 w-5 object-contain"/>}{settings.general.loadingGif && <img src={settings.general.loadingGif} alt="Loading GIF preview" className="h-8 max-w-12 object-contain"/>}{settings.general.appLogo && <img src={settings.general.appLogo} alt="App logo preview" className="h-8 max-w-12 object-contain"/>}</span></footer>
        </div></div>
      </div></section>
      <div className="flex justify-end"><button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save Information'}</button></div>
    </form>}

    {tab === 'payment-options' && <form onSubmit={(e) => save('payment-options',e)} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-400"/><div className="space-y-4 p-5"><h2 className="font-extrabold">Payment Methods</h2><div className="grid gap-3 md:grid-cols-3">{toggle('paymentOptions','cashOnDelivery','Cash payment','For rent or booking payments handled outside online checkout.')}{toggle('paymentOptions','digitalPayment','Digital payment','Online payment gateway methods configured in Payment Gateway.')}{toggle('paymentOptions','offlinePayment','Offline payment','Bank transfer or payment marked manually by admin/landlord.')}</div><div className="flex justify-end"><button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div></div></form>}

    {tab === 'invoice' && <form onSubmit={(e) => save('invoice',e)} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"><div className="h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-400"/><div className="space-y-4 p-5"><h2 className="font-extrabold">Invoice Settings</h2><div className="grid gap-4 md:grid-cols-2"><div className="space-y-3">{input('invoice','termsUrl','Terms & conditions URL','url',true)}{select('invoice','businessIdentityType','Business identity',[['GSTIN','GST Number / GSTIN'],['BIN','BIN Number'],['MUSAK','MUSAK']])}{input('invoice','businessIdentityNumber','Enter tax ID','text',true)}{input('invoice','supplierState','Supplier state','text',true)}{input('invoice','supplierStateCode','Supplier state code','text',true)}</div>{imageUpload('invoice','invoiceLogo')}</div><p className="text-xs text-ink-soft">The GSTIN and supplier details are used when generating GST invoices. Configure a valid state and state code for GST invoice generation.</p><div className="flex justify-end"><button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div></div></form>}
  </>;
}
