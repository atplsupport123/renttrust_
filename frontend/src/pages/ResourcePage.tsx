import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { DataTable } from '../components/DataTable';
import type { PortalContext } from '../components/DashboardLayout';
import { ErrorNote, Loading, PageHeader } from '../components/ui';
import { ResourceDef, RowAction } from '../config/portal';
import { api, fileLink } from '../lib/api';
import { inr } from '../lib/format';

const TYPES = ['PG', 'Hostel', 'Rooms', 'Apartment', 'Co-living', 'Studio', 'RK', 'Co-work'];
const BLOG_DRAFT_KEY = 'renttrust_admin_blog_draft';
function roomInfo(label: string, row?: any) {
  const suffix = label.match(/\(([^)]+)\)/)?.[1];
  const room = label.match(/Room\s+[\w-]+/i)?.[0] ?? label.replace(/\s*\([^)]*\)/, '');
  const floorNumber = room.match(/\b(\d{3})\b/)?.[1]?.[0];
  const type = row?.room_type ?? suffix ?? 'Single';
  const beds = /four|4\s*(sharing|bed)/i.test(type) ? 4 : /triple|3\s*(sharing|bed)/i.test(type) ? 3 : /double|2\s*(sharing|bed)/i.test(type) ? 2 : 1;
  const bedStatuses = Array.isArray(row?.bed_statuses) && row.bed_statuses.length
    ? row.bed_statuses
    : Array.from({ length: beds }, () => row?.status ?? 'available');
  return { room, type, floor: row?.floor ? `Floor ${row.floor}` : `Floor ${floorNumber ?? '1'}`, beds: bedStatuses.length, bedStatuses };
}

function resourceForm(path: string) {
  switch (path) {
    case 'users': return { title: 'Add user', endpoint: '/owner/users', fields: ['fullName', 'email', 'phone', 'role', 'password', 'city'] };
    case 'landlords': return { title: 'Add landlord', endpoint: '/owner/users', fields: ['fullName', 'email', 'phone', 'password', 'city'] };
    case 'property-profile': return { title: 'Add property', endpoint: '/landlord/properties', fields: ['sectionBasic', 'name', 'type', 'yearsOld', 'email', 'phone', 'socialLink', 'sectionLocation', 'city', 'address', 'pincode', 'logo', 'images', 'description', 'sectionRooms', 'unitCount', 'rent', 'sectionOperations', 'gateOpen', 'gateClose', 'foodMenu', 'facilities', 'amenities'] };
    case 'bookings': return { title: 'Create booking request', endpoint: '/landlord/bookings', fields: ['guestName', 'propertyId', 'moveIn', 'amount'] };
    case 'notices': return { title: 'Create a tenant notice', endpoint: '/landlord/notices', fields: ['title', 'audience', 'date'] };
    case 'issues': return { title: 'Report an issue', endpoint: '/tenant/issues', fields: ['title', 'description', 'priority'] };
    case 'expenses': return { title: 'Record an expense', endpoint: '/landlord/expenses', fields: ['propertyId', 'category', 'amount', 'date'] };
    case 'bills': return { title: 'Create tenant bill', endpoint: '/landlord/bills', fields: ['tenantId', 'bill', 'amount', 'due', 'uploadedBillId'] };
    case 'electricity': return { title: 'Generate electricity bill', endpoint: '/landlord/electricity', fields: ['unitId', 'previous', 'current', 'rate'] };
    case 'coupons': return { title: 'Create Coupon', endpoint: '/owner/coupons', fields: ['code', 'description', 'discountType', 'discountValue', 'minimumPurchaseAmount', 'expiresOn', 'usageLimit', 'perUserLimit'] };
    case 'invoices': return { title: 'Create GST Invoice', endpoint: '/owner/invoices', fields: ['landlordId', 'amount', 'gstPct', 'serviceDescription', 'sacCode', 'recipientGstin', 'recipientAddress', 'recipientState', 'recipientStateCode'] };
    case 'blogs': return { title: 'Create blog post', endpoint: '/owner/blogs', fields: ['title', 'author', 'body'] };
    default: return null;
  }
}

const LABELS: Record<string, string> = {
  fullName: 'Full name', email: 'Email', phone: 'Phone (10 digits)', role: 'Account type', password: 'Temporary password (min 8 characters)',
  unitId: 'Room', previous: 'Previous meter reading', current: 'Current meter reading', rate: 'Rate per unit (₹)',
  discountType: 'Discount type', discountValue: 'Discount value', usageLimit: 'Global usage limit', perUserLimit: 'Per user limit', minimumPurchaseAmount: 'Minimum purchase amount (₹)',
  discount_type: 'Discount type', discount_value: 'Discount value', usage_limit: 'Global usage limit (0 = unlimited)', per_user_limit: 'Per user limit', minimum_purchase_amount: 'Minimum purchase amount (₹)',
  name: 'Property name', type: 'Property type', city: 'City', unitCount: 'Number of rooms / units', rent: 'Monthly rent (₹)',
  yearsOld: 'Years of property', socialLink: 'Social media link', pincode: 'Pincode (6 digits)', gateOpen: 'Gate opening time', gateClose: 'Gate closing time',
  years_old: 'Years of property', contact_email: 'Property contact email', contact_phone: 'Property contact mobile', social_link: 'Social media link', gate_open: 'Gate opening time', gate_close: 'Gate closing time',
  logo: 'Property logo', foodMenu: 'Food menu (PDF or image)', facilities: 'Facility details', sectionBasic: 'Basic info & contact', sectionLocation: 'Location & media', sectionRooms: 'Rooms & pricing', sectionOperations: 'Operations & amenities',
  base_rent: 'Monthly base rent (₹)', promotion_type: 'Promotion type', promotion_value: 'Promotion value', promotion_expires_on: 'Promotion expiry date',
  address: 'Address', amenities: 'Amenities',
  guestName: 'Guest name', propertyId: 'Property', moveIn: 'Move-in date', amount: 'Amount (₹)',
  title: 'Title', author: 'Author', audience: 'Audience', date: 'Date', category: 'Expense category', bill: 'Bill type / description', due: 'Due date', tenantId: 'Tenant',
  uploadedBillId: 'Tenant uploaded bill (optional)',
  description: 'Description / issue details', priority: 'Priority',
  code: 'Coupon code', active: 'Active', offer: 'Offer details', expiresOn: 'Expiry date (dd/mm/yyyy)', body: 'Article body', publish: 'Publish now',
  landlordId: 'Landlord', gstPct: 'GST rate (%)', serviceDescription: 'Service description', sacCode: 'SAC code',
  recipientGstin: 'Recipient GSTIN (optional)', recipientAddress: 'Recipient address', recipientState: 'Place of supply state', recipientStateCode: 'Place of supply state code',
};
const ADMIN_EDIT_FIELDS: Record<string, string[]> = {
  notices: ['title', 'audience', 'date', 'status'],
  users: ['name', 'email', 'phone', 'city', 'verification', 'status'],
  landlords: ['landlord', 'email', 'phone', 'city', 'onboarding', 'status'],
  'pending-changes': ['request', 'type'],
  portfolio: ['property', 'type'],
  'landlord-properties': ['name', 'type', 'years_old', 'contact_email', 'contact_phone', 'social_link', 'city', 'address', 'pincode', 'base_rent', 'unit_rents', 'promotion_type', 'promotion_value', 'promotion_expires_on', 'gate_open', 'gate_close', 'facilities', 'amenities', 'description', 'live'],
  revenue: ['this_month', 'last_month'],
  payments: ['gateway', 'amount', 'status'],
  refunds: ['amount', 'reason'],
  coupons: ['code', 'description', 'discount_type', 'discount_value', 'minimum_purchase_amount', 'usage_limit', 'per_user_limit', 'expires'],
  invoices: ['invoice', 'amount', 'date', 'status'],
  subscriptions: ['plan', 'renews_on', 'auto_pay', 'active'],
  blogs: ['title', 'author', 'body', 'published', 'status', 'locked'],
  chats: ['last_message', 'status'],
};
const STAFF_EDIT_FIELDS: Record<string, string[]> = {
  users: ['name', 'email', 'phone', 'city', 'verification', 'status'],
  landlords: ['landlord', 'email', 'phone', 'city', 'onboarding', 'status'],
  'pending-changes': ['request', 'type'], portfolio: ['property', 'type'],
  payments: ['gateway', 'amount', 'status'], refunds: ['amount', 'reason'],
  coupons: ['code', 'description', 'discount_type', 'discount_value', 'minimum_purchase_amount', 'usage_limit', 'per_user_limit', 'expires'],
  invoices: ['invoice', 'amount', 'date', 'status'], blogs: ['title', 'author', 'body'], chats: ['last_message', 'status'],
};

const humanize = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
const detailValue = (key: string, value: unknown) => {
  if (value === null || value === undefined || value === '') return '—';
  if (['amount', 'rent', 'revenue', 'this_month', 'last_month'].includes(key) && Number.isFinite(Number(value))) return inr(Number(value));
  if (Array.isArray(value)) return value.some((item) => item && typeof item === 'object') ? JSON.stringify(value, null, 2) : value.join(', ') || '—';
  if (typeof value === 'object') return JSON.stringify(value);
  if (/(created_at|updated_at|joined|submitted|published|expires|date|_on|_in|time)$/i.test(key)) {
    const date = new Date(String(value));
    if (!Number.isNaN(date.getTime())) return date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: /time|_at$/i.test(key) ? 'short' : undefined });
  }
  return String(value);
};

async function encodePropertyImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.78));
  if (blob && blob.size > 180_000) blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.58));
  if (!blob) throw new Error('Could not process one of the selected photos.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read one of the selected photos.'));
    reader.readAsDataURL(blob);
  });
}

async function encodePropertyUpload(file: File): Promise<string> {
  if (file.type === 'application/pdf') {
    if (file.size > 240_000) throw new Error('Choose a food menu PDF smaller than 240 KB.');
    return await new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Could not read the food menu.')); reader.readAsDataURL(file);
    });
  }
  if (!file.type.startsWith('image/')) throw new Error('Upload the food menu as a PDF or image.');
  return encodePropertyImage(file);
}

function UploadedDocuments({ documents }: { documents: any[] }) {
  const [links, setLinks] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    documents.forEach((doc) => {
      if (typeof doc.url !== 'string') return;
      fileLink(doc.url).then((link) => {
        if (live) setLinks((current) => ({ ...current, [doc.id]: link }));
      }).catch(() => undefined);
    });
    return () => { live = false; };
  }, [documents]);
  if (!documents.length) return <p className="text-sm text-ink-soft">No documents uploaded.</p>;
  return <div className="grid gap-2 sm:grid-cols-2">{documents.map((doc) => <article key={doc.id} className="rounded-xl border border-slate-200 p-3">
    <p className="break-words text-sm font-bold">{doc.name || doc.original_name || 'Document'}</p>
    <p className="mt-1 text-xs text-ink-soft">{doc.document_type || 'Document'} · {doc.created_at ? new Date(doc.created_at).toLocaleDateString('en-IN') : 'Upload date unavailable'}</p>
    <span className="mt-2 inline-flex rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand">Uploaded by {String(doc.uploaded_by_role ?? 'user').replace(/\b\w/g, (letter) => letter.toUpperCase())}</span>
    {doc.url && (doc.url.startsWith('data:') || links[doc.id]) && <a className="btn-primary mt-2 inline-flex !px-3 !py-1.5 !text-xs" href={doc.url.startsWith('data:') ? doc.url : links[doc.id]} target="_blank" rel="noreferrer">Review document</a>}
  </article>)}</div>;
}

export default function ResourcePage({ def }: { def: ResourceDef }) {
  const { search } = useOutletContext<PortalContext>();
  const { user, setUser } = useAuth();
  const [rows, setRows] = useState<any[] | null>(null);
  const [wallet, setWallet] = useState<any | null>(null);
  const [lateFeePolicy, setLateFeePolicy] = useState({ lateFee: 0, graceDays: 0 });
  const [savingLateFee, setSavingLateFee] = useState(false);
  const [finePayment, setFinePayment] = useState<any | null>(null);
  const [fineAmount, setFineAmount] = useState('0');
  const [expenseFrom, setExpenseFrom] = useState('');
  const [expenseTo, setExpenseTo] = useState('');
  const [historyMonth, setHistoryMonth] = useState('all');
  const [couponLockFilter, setCouponLockFilter] = useState<'all' | 'locked' | 'unlocked'>('all');
  const [expenseEdit, setExpenseEdit] = useState<any | null>(null);
  const [expenseDraft, setExpenseDraft] = useState({ propertyId: '', category: '', amount: '', date: '' });
  const [availablePackages, setAvailablePackages] = useState<any[]>([]);
  const [unlockedRows, setUnlockedRows] = useState<Set<string>>(new Set());
  const [propertyOptions, setPropertyOptions] = useState<any[]>([]);
  const [billUploads, setBillUploads] = useState<any[]>([]);
  const [reviewOptions, setReviewOptions] = useState<Array<{ tenant_id: string; tenant: string; property_id: string; property: string }>>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [reviewDialog, setReviewDialog] = useState(false);
  const [reviewForm, setReviewForm] = useState({ target: '', rating: '5', comment: '' });
  const [selectedTenant, setSelectedTenant] = useState<any | null>(null);
  const [selectedSaved, setSelectedSaved] = useState<any | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [editingRecord, setEditingRecord] = useState<any | null>(null);
  const [recordDraft, setRecordDraft] = useState<Record<string, any>>({});
  const [editingProperty, setEditingProperty] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, any>>({ type: 'PG', unitCount: 1, rent: '', audience: 'All tenants', publish: false, amenities: [] });
  const create = resourceForm(def.path);

  const load = useCallback(() => {
    setRows(null); setError('');
    api<any[]>(def.endpoint).then(setRows).catch((e) => setError(e.message));
    if (def.path === 'payments' && def.endpoint.startsWith('/landlord/')) {
      api('/landlord/wallet').then(setWallet).catch((e) => setError(e.message));
      api<any>('/landlord/late-fee-policy').then((policy) => setLateFeePolicy({ lateFee: Number(policy.late_fee ?? 0), graceDays: Number(policy.grace_days ?? 0) })).catch((e) => setError(e.message));
    }
    if (['bookings', 'expenses'].includes(def.path)) {
      api<any[]>('/landlord/property-profile').then(setPropertyOptions).catch(() => setPropertyOptions([]));
    }
    if (def.path === 'bills') { api<any[]>('/landlord/tenants').then(setPropertyOptions).catch(() => setPropertyOptions([])); api<any[]>('/landlord/bill-uploads').then(setBillUploads).catch(() => setBillUploads([])); }
    if (def.path === 'electricity') api<any[]>('/landlord/available').then((rooms) => setPropertyOptions(rooms.map((room) => ({ id: room.id, listing: room.unit, city: room.property })))).catch(() => setPropertyOptions([]));
    if (def.path === 'invoices') api<any[]>('/owner/landlords').then(setPropertyOptions).catch(() => setPropertyOptions([]));
    if (def.path === 'property-profile') api<any>('/landlord/packages').then((data) => setAvailablePackages(data.plans ?? [])).catch(() => setAvailablePackages([]));
    if (def.path === 'reviews' && def.endpoint.startsWith('/landlord/')) {
      api<any[]>('/landlord/reviews/options').then(setReviewOptions).catch((e) => setError(e.message));
    }
  }, [def.endpoint, def.path]);
  useEffect(load, [load]);

  useEffect(() => {
    if (def.path !== 'blogs' || !dialog || editingRecord) return;
    localStorage.setItem(BLOG_DRAFT_KEY, JSON.stringify({ title: form.title ?? '', author: form.author ?? 'Team', body: form.body ?? '' }));
  }, [def.path, dialog, editingRecord, form.author, form.body, form.title]);

  useEffect(() => {
    if (def.path !== 'blogs' || !dialog || !(form.title || form.body)) return;
    const warnOnLeave = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warnOnLeave);
    return () => window.removeEventListener('beforeunload', warnOnLeave);
  }, [def.path, dialog, form.body, form.title]);

  const act = async (row: any, selectedAction?: RowAction) => {
    const action: RowAction | undefined = def.path === 'discover'
      ? { label: 'Save home', method: 'POST', url: (r) => `/tenant/saved/${r.id}` }
      : selectedAction ?? def.action;
    if (!action) return;
    setBusy(row.id); setError(''); setNotice('');
    try {
      await api(action.url(row), { method: action.method, body: action.body ?? {} });
      if (def.path === 'issues' && def.endpoint.startsWith('/landlord/') && action.label === 'Resolve') {
        setRows((current) => current?.map((issue) => issue.id === row.id ? { ...issue, status: 'resolved' } : issue) ?? current);
        setNotice('Issue marked as resolved. The tenant can now see the updated status.');
        api<any[]>(def.endpoint).then(setRows).catch(() => undefined);
      } else {
        setNotice(def.path === 'discover' ? 'Listing saved. Find it under Saved properties.' : action.label === 'Remind' ? 'Reminder sent to the tenant on WhatsApp.' : `${action.label} completed.`);
        load();
      }
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const toggleCouponLock = async (row: any) => {
    const action = row.active ? 'lock' : 'unlock';
    setBusy(row.id); setError(''); setNotice('');
    try {
      const result = await api<{ active: boolean }>(`/owner/coupons/${encodeURIComponent(row.id)}/access`, { method: 'PATCH', body: { action } });
      setRows((current) => current?.map((coupon) => coupon.id === row.id ? { ...coupon, active: result.active, status: !result.active ? 'locked' : ['expired', 'used up'].includes(coupon.status) ? coupon.status : 'unlocked' } : coupon) ?? current);
      setNotice(`Coupon ${row.code} ${result.active ? 'unlocked' : 'locked'} for landlords.`);
      api<any[]>(def.endpoint).then(setRows).catch(() => undefined);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(null); }
  };

  const editProperty = (r:any) => {
    setEditingProperty(r.id); setForm({ ...form, name:r.listing,type:r.type,city:r.city,address:r.address??'',pincode:r.pincode??'',yearsOld:r.years_old??0,unitCount:r.units,rent:r.base_rent??'',amenities:r.amenities??[],facilities:r.facilities??[],description:r.description??'',email:r.email??'',phone:r.phone??'',socialLink:r.social_link??'',gateOpen:r.gate_open?.slice(0,5)??'',gateClose:r.gate_close?.slice(0,5)??'',logoData:r.logo_data??'',images:r.images??[],foodMenuData:r.food_menu_data??'',foodMenuName:r.food_menu_name??'' }); setDialog(true);
  };

  const downloadInvoice = (row: any) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) { setError('Allow pop-ups to download the invoice.'); return; }
    const safe = (value: unknown) => String(value ?? '—').replace(/[&<>"']/g, (char) => {
      if (char === '&') return '&amp;';
      if (char === '<') return '&lt;';
      if (char === '>') return '&gt;';
      if (char === '"') return '&quot;';
      return '&#39;';
    });
    const date = row.date ? new Date(row.date).toLocaleDateString('en-IN', { dateStyle: 'long' }) : '—';
    const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const taxable = Number(row.amount) || 0;
    const gstRate = Number(row.gst_pct) || 0;
    const tax = taxable * gstRate / 100;
    const sameState = Boolean(row.supplier_state_code && row.supplier_state_code === row.recipient_state_code);
    const total = taxable + tax;
    const isPaid = String(row.status).toLowerCase() === 'paid';
    const paid = isPaid ? total : 0;
    const due = total - paid;
    const logo = typeof row.invoice_logo === 'string' && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(row.invoice_logo)
      ? `<img src="${row.invoice_logo}" alt="Supplier logo">` : '';
    const supplier = row.supplier_name || 'Renttrust';
    const billedTo = row.landlord || row.tenant || '—';
    const description = row.service_description || row.details || row.description || 'Services';
    const taxRows = gstRate ? (sameState
      ? `<tr><td>CGST (${safe(gstRate / 2)}%)</td><td>${safe(rupees(tax / 2))}</td></tr><tr><td>SGST (${safe(gstRate / 2)}%)</td><td>${safe(rupees(tax / 2))}</td></tr>`
      : `<tr><td>${row.supplier_state_code && row.recipient_state_code ? 'IGST' : 'GST'} (${safe(gstRate)}%)</td><td>${safe(rupees(tax))}</td></tr>`)
      : `<tr><td>GST</td><td>${safe(rupees(0))}</td></tr>`;
    printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${safe(row.invoice)}</title><style>
      *{box-sizing:border-box}body{font:13px Arial,sans-serif;color:#17191d;margin:32px}header{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:30px}.brand{font-size:20px;font-weight:800;letter-spacing:1px}.brand img{display:block;max-width:150px;max-height:48px;object-fit:contain;margin-bottom:10px}.supplier{margin-top:20px;line-height:1.6}.meta h1{font-size:29px;margin:0 0 12px}.meta p{margin:7px 0}.status{color:${isPaid ? '#16a34a' : '#b45309'};font-weight:bold;text-transform:uppercase;margin-top:12px}.billto{margin:25px 0 28px;line-height:1.65}.billto h2{font-size:13px;margin:0 0 8px}.rule{border:0;border-top:1px solid #ddd;margin:26px 0}table{width:100%;border-collapse:collapse;font-size:12px}th{text-transform:uppercase;text-align:right;font-size:10px;white-space:nowrap;padding:10px 7px;border-bottom:1px solid #ddd}th:first-child,td:first-child{text-align:left}td{text-align:right;padding:14px 7px;border-bottom:1px solid #e5e5e5;vertical-align:top}.description{font-weight:bold}.period{display:block;color:#777;font-size:10px;margin-top:7px}.summary{width:min(380px,100%);margin:18px 0 0 auto}.summary td{padding:8px 5px;border:0}.summary td:first-child{text-align:right}.summary td:last-child{text-align:right;white-space:nowrap}.summary .total td{border-top:1px solid #ddd;font-weight:bold}.summary .due td{border-top:1px solid #ddd;font-weight:bold;font-size:14px}.note{margin-top:40px;color:#777;font-size:10px}@media print{body{margin:16mm}thead{display:table-header-group}tr{break-inside:avoid}}@media(max-width:650px){body{margin:18px}header{grid-template-columns:1fr}.meta h1{font-size:24px}table{font-size:10px}th{font-size:8px;padding:8px 3px}td{padding:10px 3px}}
      </style></head><body><header><div><div class="brand">${logo}${safe(supplier)}</div><div class="supplier">${safe(row.supplier_address)}${row.supplier_address ? '<br>' : ''}${row.supplier_state ? `${safe(row.supplier_state)}${row.supplier_state_code ? ` · ${safe(row.supplier_state_code)}` : ''}<br>` : ''}${row.supplier_gstin ? `GST Reg #: ${safe(row.supplier_gstin)}` : ''}</div></div><div class="meta"><h1>INVOICE</h1><p>Invoice # <strong>${safe(row.invoice)}</strong></p><p>Invoice Issued # <strong>${safe(date)}</strong></p><p>Invoice Amount # <strong>${safe(rupees(total))} (INR)</strong></p>${row.due_date ? `<p>Due Date # <strong>${safe(new Date(row.due_date).toLocaleDateString('en-IN', { dateStyle: 'long' }))}</strong></p>` : ''}<p class="status">${safe(row.status)}</p></div></header><section class="billto"><h2>BILLED TO</h2><strong>${safe(billedTo)}</strong>${row.recipient_gstin ? `<br>${safe(row.recipient_gstin)}` : ''}${row.recipient_address ? `<br>${safe(row.recipient_address)}` : ''}${row.recipient_state ? `<br>${safe(row.recipient_state)}` : ''}${row.email ? `<br>${safe(row.email)}` : ''}${row.phone ? `<br>${safe(row.phone)}` : ''}</section><hr class="rule"><table><thead><tr><th style="text-align:left;width:40%">Description</th><th>Price</th><th>Discount</th><th>Total excl. GST</th><th>GST</th><th>Amount (INR)</th></tr></thead><tbody><tr><td class="description">${safe(description)}${row.sac_code ? `<span class="period">SAC ${safe(row.sac_code)}</span>` : ''}</td><td>${safe(rupees(taxable))} × 1</td><td>—</td><td>${safe(rupees(taxable))}</td><td>${safe(rupees(tax))}</td><td><strong>${safe(rupees(total))}</strong></td></tr></tbody></table><table class="summary"><tbody><tr><td>Total excl. GST</td><td>${safe(rupees(taxable))}</td></tr>${taxRows}<tr class="total"><td>Total</td><td>${safe(rupees(total))}</td></tr><tr><td>Payments</td><td>${safe(rupees(paid))}</td></tr><tr class="due"><td>Amount Due (INR)</td><td>${safe(rupees(due))}</td></tr></tbody></table><p class="note">Generated by Renttrust. Keep this invoice for your records.</p><script>window.onload=()=>{window.focus();window.print()}</script></body></html>`);
    printWindow.document.close();
  };

  const beginRecordEdit = (row: any) => {
    setError('');
    setEditingRecord(row);
    const fields = def.endpoint.startsWith('/staff/') ? STAFF_EDIT_FIELDS[def.path] ?? [] : ADMIN_EDIT_FIELDS[def.path] ?? [];
    const draft = Object.fromEntries(fields.map((key) => {
      const value = row[key];
      return [key, Array.isArray(value) ? value.join(', ') : typeof value === 'boolean' ? String(value) : value ?? ''];
    }));
    if (def.path === 'landlord-properties') draft.unit_rents = (row.units ?? []).map((unit: any) => ({ id: unit.id, label: unit.label, rent: unit.rent }));
    setRecordDraft(draft);
  };

  const saveRecordEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;
    const payload = { ...recordDraft };
    for (const key of ['amount', 'this_month', 'last_month', 'base_rent', 'promotion_value', 'discount_value', 'minimum_purchase_amount', 'usage_limit', 'per_user_limit', 'years_old']) if (payload[key] !== '' && payload[key] !== null) payload[key] = Number(payload[key]);
    if (payload.base_rent === '') payload.base_rent = null;
    if (payload.promotion_value === '') payload.promotion_value = 0;
    if (payload.promotion_expires_on === '') payload.promotion_expires_on = null;
    if (payload.published === '') payload.published = null;
    if (typeof payload.amenities === 'string') payload.amenities = payload.amenities.split(',').map((item: string) => item.trim()).filter(Boolean);
    if (typeof payload.facilities === 'string') payload.facilities = payload.facilities.split(',').map((item: string) => item.trim()).filter(Boolean);
    if (typeof payload.live === 'string') payload.live = payload.live === 'true';
    if (typeof payload.active === 'string') payload.active = payload.active === 'true';
    if (def.path === 'coupons' && payload.expires === '') payload.expires = null;
    if (typeof payload.locked === 'string') payload.locked = payload.locked === 'true';
    for (const key of ['active', 'auto_pay']) if (typeof payload[key] === 'string') payload[key] = payload[key] === 'true';
    if (def.path === 'blogs' && editingRecord.locked && payload.locked === false) {
      for (const key of Object.keys(payload)) if (key !== 'locked') delete payload[key];
    }
    setBusy(editingRecord.id); setError(''); setNotice('');
    try {
      const base = def.path === 'notices' && def.endpoint.startsWith('/landlord/') ? '/landlord' : def.endpoint.startsWith('/staff/') ? '/staff' : '/owner';
      await api(`${base}/${def.path}/${encodeURIComponent(editingRecord.id)}`, { method: 'PATCH', body: payload });
      setEditingRecord(null); setNotice(`${def.title} updated successfully.`);
      if (def.endpoint.startsWith('/staff/')) setUnlockedRows((current) => { const next = new Set(current); next.delete(String(editingRecord.id)); return next; });
      load();
    } catch (e: any) {
      setError(e.message);
      if (def.endpoint.startsWith('/staff/') && e.status === 403) setUnlockedRows((current) => { const next = new Set(current); next.delete(String(editingRecord.id)); return next; });
    } finally { setBusy(null); }
  };

  const unlockStaffRecord = async (row: any) => {
    setBusy(row.id); setError(''); setNotice('');
    try {
      await api(`/staff/${def.path}/${encodeURIComponent(row.id)}/unlock`, { method: 'POST', body: {} });
      const editableRow = { ...row, ...(def.path === 'blogs' ? { locked: false } : {}) };
      setUnlockedRows((current) => new Set(current).add(String(row.id)));
      setRows((current) => current?.map((item) => item.id === row.id ? editableRow : item) ?? current);
      setNotice(`${def.title} record unlocked for editing for 15 minutes.`);
      beginRecordEdit(editableRow);
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const deleteRecord = async (row: any) => {
    const label = row.name ?? row.notice ?? row.landlord ?? row.property ?? row.source ?? row.txn_id ?? row.request ?? row.code ?? row.invoice ?? row.title ?? row.user ?? def.title;
    if (!window.confirm(`Delete “${label}”? This may permanently remove the record.`)) return;
    setBusy(row.id); setError(''); setNotice('');
    try {
      const base = def.path === 'notices' && def.endpoint.startsWith('/landlord/') ? '/landlord' : '/owner';
      await api(`${base}/${def.path}/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      setNotice(`${def.title} record deleted.`); load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const removePayment = async (row: any) => {
    if (!window.confirm(`Remove the payment record for ${row.tenant} (${inr(row.amount)}) from this panel? The record will be retained in the audit history.`)) return;
    setBusy(row.id); setError(''); setNotice('');
    try {
      await api(`/landlord/payments/${encodeURIComponent(row.id)}`, { method: 'DELETE' });
      setNotice('Payment removed from the active records.'); load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const saveLateFeePolicy = async (event: FormEvent) => {
    event.preventDefault(); setSavingLateFee(true); setError(''); setNotice('');
    try {
      const saved = await api<any>('/landlord/late-fee-policy', { method: 'PUT', body: lateFeePolicy });
      setLateFeePolicy({ lateFee: Number(saved.late_fee), graceDays: Number(saved.grace_days) });
      setNotice('Late payment fine policy saved. It applies to overdue payments after the grace period.'); load();
    } catch (e: any) { setError(e.message); } finally { setSavingLateFee(false); }
  };

  const editPaymentFine = (row: any) => {
    setFinePayment(row); setFineAmount(String(row.late_fee ?? 0)); setError(''); setNotice('');
  };
  const savePaymentFine = async (event: FormEvent, amount: number | null = Number(fineAmount)) => {
    event.preventDefault(); if (!finePayment) return;
    setBusy(finePayment.id); setError(''); setNotice('');
    try {
      await api(`/landlord/payments/${encodeURIComponent(finePayment.id)}/late-fee`, { method: 'PUT', body: { amount } });
      setNotice(amount === null ? 'Automatic late fee policy restored for this payment.' : `Fine updated for ${finePayment.tenant}.`);
      setFinePayment(null); load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const saveExpense = async (event: FormEvent) => {
    event.preventDefault(); if (!expenseEdit) return;
    setBusy(expenseEdit.id); setError(''); setNotice('');
    try { await api(`/landlord/expenses/${expenseEdit.id}`, { method: 'PUT', body: { ...expenseDraft, amount: Number(expenseDraft.amount) } }); setExpenseEdit(null); setNotice('Expense updated.'); load(); }
    catch (e:any) { setError(e.message); } finally { setBusy(null); }
  };

  const setRoomAvailability = async (row: any, status: string) => {
    setBusy(row.id); setError(''); setNotice('');
    try {
      await api(`/landlord/units/${encodeURIComponent(row.id)}/availability`, { method: 'PATCH', body: { status } });
      setNotice(`${row.unit} availability updated to ${status}.`); load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const submitReview = async (event: FormEvent) => {
    event.preventDefault();
    const [tenantId, propertyId] = reviewForm.target.split(':');
    if (!tenantId || !propertyId) { setError('Choose a tenant and property.'); return; }
    setBusy('review-form'); setError(''); setNotice('');
    try {
      await api('/landlord/reviews', {
        method: 'POST',
        body: { tenantId, propertyId, rating: Number(reviewForm.rating), comment: reviewForm.comment },
      });
      setReviewDialog(false);
      setReviewForm({ target: '', rating: '5', comment: '' });
      setNotice('Your review was submitted.');
      load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!create) return;
    setBusy('form'); setError(''); setNotice('');
    const payload: Record<string, any> = { ...form };
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const publishBlog = def.path === 'blogs' && submitter?.value === 'publish';
    if (def.path === 'blogs') { payload.author = payload.author?.trim() || 'Team'; payload.publish = publishBlog; }
    if (def.path === 'bills' && !payload.uploadedBillId) delete payload.uploadedBillId;
    if (def.path === 'property-profile') for (const key of ['email', 'phone']) if (!String(payload[key] ?? '').trim()) delete payload[key];
    if (def.path === 'landlords') payload.role = 'landlord';
    for (const k of ['unitCount', 'rent', 'yearsOld', 'amount', 'gstPct', 'discountValue', 'usageLimit', 'perUserLimit', 'minimumPurchaseAmount', 'previous', 'current', 'rate']) if (payload[k] !== undefined && payload[k] !== '') payload[k] = Number(payload[k]);
    if (def.path === 'coupons') {
      payload.active = Boolean(payload.active);
      payload.offer = payload.description?.trim() || 'Coupon discount';
    }
    if (!payload.unitCount) payload.unitCount = 1;
    try {
      if (editingProperty) await api(`/landlord/properties/${editingProperty}`, { method: 'PUT', body: payload });
      else await api(create.endpoint, { body: payload });
      if (def.path === 'property-profile') api('/auth/me').then(setUser).catch(() => undefined);
      if (def.path === 'blogs') localStorage.removeItem(BLOG_DRAFT_KEY);
      setDialog(false); setNotice(def.path === 'blogs' ? publishBlog ? 'Blog published and locked.' : 'Blog draft saved.' : `${editingProperty ? 'Property details' : create.title.replace(/^(Add|Create|Record)\s+/, '')} saved successfully.`); setEditingProperty(null);
      setForm({ type: 'PG', unitCount: 1, rent: '', audience: 'All tenants', publish: false });
      load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const q = search.trim().toLowerCase();
  const shown = useMemo(() => rows?.filter((r) => (!q || JSON.stringify(Object.values(r)).toLowerCase().includes(q)) && (def.path !== 'expenses' || ((!expenseFrom || String(r.date).slice(0,10) >= expenseFrom) && (!expenseTo || String(r.date).slice(0,10) <= expenseTo))) && (def.endpoint !== '/tenant/payments' || historyMonth === 'all' || r.month === historyMonth) && (def.endpoint !== '/owner/coupons' || couponLockFilter === 'all' || (couponLockFilter === 'unlocked' ? Boolean(r.active) : !r.active))), [rows, q, def.path, def.endpoint, expenseFrom, expenseTo, historyMonth, couponLockFilter]);
  const historyMonths = def.endpoint === '/tenant/payments' ? [...new Set((rows ?? []).map((row) => String(row.month)).filter(Boolean))] : [];
  const availableCounts = def.path === 'available' && def.endpoint.startsWith('/landlord/') ? (rows ?? []).reduce((counts, row) => {
    const status = String(row.status ?? row.unit_status).toLowerCase();
    if (status === 'available') counts.available++;
    else if (status === 'occupied' || status === 'notice') counts.occupied++;
    else if (status === 'booked' || status === 'request pending') counts.booked++;
    else counts.unavailable++;
    return counts;
  }, { available: 0, occupied: 0, booked: 0, unavailable: 0 }) : null;
  const pending = rows?.filter((r) => /pending|awaiting|overdue|open/i.test(String(r.status ?? r.onboarding ?? ''))).length ?? 0;
  const action = def.path === 'discover'
    ? { label: 'Save home', method: 'POST' as const, url: (r: any) => `/tenant/saved/${r.id}` }
    : def.action;
  const cardPages = ['available'];
  const emptyTitle = def.path === 'property-profile' ? 'Add your first property'
    : def.path === 'discover' ? 'No live homes with available rooms yet'
    : def.path === 'bookings' ? 'No booking requests yet'
    : `No ${def.title.toLowerCase()} records yet`;

  const field = (key: string) => {
    const common = 'input mt-1';
    const label = key === 'discountValue' ? `Value (${form.discountType === 'percentage' ? '%' : '₹'})` : key === 'active' && def.path === 'coupons' ? 'Unlock for landlords' : LABELS[key] ?? key;
    if (key.startsWith('section')) return <div key={key} className="sm:col-span-2 border-b border-slate-200 pb-1 pt-3 text-xs font-extrabold uppercase tracking-wider text-brand">{label}</div>;
    if (key === 'role') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} value={form[key] ?? 'tenant'} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="tenant">Tenant</option><option value="landlord">Landlord</option></select></label>;
    if (key === 'discountType') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} value={form[key] ?? 'percentage'} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="percentage">Percentage (%)</option><option value="fixed">Fixed Amount (₹)</option></select></label>;
    if (key === 'active') return <label key={key} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm font-semibold">{label}<input type="checkbox" checked={form.active ?? false} onChange={(e) => setForm({ ...form, active: e.target.checked })} /></label>;
    if (key === 'code' && def.path === 'coupons') return <label key={key} className="block text-sm font-semibold sm:col-span-2">{label} *<div className="mt-1 flex gap-2"><input className={`${common} mt-0 flex-1 uppercase`} required minLength={3} maxLength={32} value={form.code ?? ''} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} placeholder="e.g. UBRHVG4S" /><button type="button" className="btn-soft shrink-0" onClick={() => { const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const generated = Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(''); setForm({ ...form, code: generated }); }}>Generate</button></div></label>;
    if (key === 'type') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>{TYPES.map((v) => <option key={v}>{v}</option>)}</select></label>;
    if (key === 'propertyId') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} required value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="">Choose a property</option>{propertyOptions.map((p) => <option key={p.id} value={p.id}>{p.listing} · {p.city}</option>)}</select></label>;
    if (key === 'unitId') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} required value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="">Choose a room</option>{propertyOptions.map((room) => <option key={room.id} value={room.id}>{room.listing} · {room.city}</option>)}</select></label>;
    if (key === 'landlordId') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} required value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="">Choose a landlord</option>{propertyOptions.map((landlord) => <option key={landlord.id} value={landlord.id}>{landlord.landlord} · {landlord.email}</option>)}</select></label>;
    if (key === 'tenantId') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} required value={form[key] ?? ''} onChange={(e) => setForm({ ...form, tenantId: e.target.value, uploadedBillId: '' })}><option value="">Choose a tenant</option>{propertyOptions.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name} · {tenant.property} / {tenant.room}</option>)}</select></label>;
    if (key === 'uploadedBillId') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="">No upload linked</option>{billUploads.filter((upload) => !form.tenantId || propertyOptions.find((t) => t.id === form.tenantId)?.name === upload.tenant).map((upload) => <option key={upload.id} value={upload.id}>{upload.tenant} · {upload.bill_type} · {new Date(upload.uploaded).toLocaleDateString('en-IN')}</option>)}</select></label>;
    if (key === 'images') return <fieldset key={key} className="sm:col-span-2"><legend className="text-sm font-semibold">Property photos (up to 4)</legend><input className={common} type="file" accept="image/*" multiple onChange={async (event) => {
      const files = Array.from(event.target.files ?? []);
      if (!files.length) return;
      setError('');
      if ((form.images ?? []).length + files.length > 4) { setError('Upload up to 4 property photos.'); event.target.value = ''; return; }
      try {
        const images = [...(form.images ?? []), ...await Promise.all(files.map(encodePropertyImage))];
        if (images.reduce((total: number, image: string) => total + image.length, 0) + (form.logoData ?? '').length + (form.foodMenuData ?? '').length > 850_000) throw new Error('Photos, logo and food menu exceed the combined upload limit. Choose smaller files.');
        setForm({ ...form, images });
      } catch (e: any) { setError(e.message); }
      event.target.value = '';
    }} />
      {!!form.images?.length && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{form.images.map((image: string, index: number) => <div key={`${index}-${image.slice(-16)}`} className="relative"><img src={image} alt={`Property photo ${index + 1}`} className="h-28 w-full rounded-xl object-cover" /><button type="button" aria-label={`Remove photo ${index + 1}`} className="absolute right-1 top-1 rounded-full bg-white px-2 py-1 text-xs font-bold text-red-700 shadow" onClick={() => setForm({ ...form, images: form.images.filter((_: string, i: number) => i !== index) })}>×</button></div>)}</div>}
    </fieldset>;
    if (key === 'logo') return <fieldset key={key} className="sm:col-span-2"><legend className="text-sm font-semibold">Property logo</legend><input className={common} type="file" accept="image/png,image/jpeg,image/webp" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; setError(''); try { const logoData = await encodePropertyImage(file); if (logoData.length > 220_000) throw new Error('Choose a smaller logo image (under 160 KB).'); if (logoData.length + (form.images ?? []).reduce((sum: number, image: string) => sum + image.length, 0) + (form.foodMenuData ?? '').length > 850_000) throw new Error('Logo, menu and photos exceed the combined upload limit. Choose a smaller file.'); setForm({ ...form, logoData }); } catch (e: any) { setError(e.message); } event.target.value = ''; }} />{form.logoData && <div className="mt-2 flex items-center gap-3"><img src={form.logoData} alt="Property logo preview" className="h-16 w-16 rounded-xl border border-slate-200 object-contain p-1" /><button type="button" className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => setForm({ ...form, logoData: '' })}>Remove logo</button></div>}</fieldset>;
    if (key === 'foodMenu') return <fieldset key={key} className="sm:col-span-2"><legend className="text-sm font-semibold">Food menu (PDF or image)</legend><input className={common} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; setError(''); try { const foodMenuData = await encodePropertyUpload(file); if (foodMenuData.length + (form.images ?? []).reduce((sum: number, image: string) => sum + image.length, 0) + (form.logoData ?? '').length > 850_000) throw new Error('Menu, logo and photos exceed the combined upload limit. Choose smaller files.'); setForm({ ...form, foodMenuData, foodMenuName: file.name }); } catch (e: any) { setError(e.message); } event.target.value = ''; }} />{form.foodMenuData && <div className="mt-2 flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm"><span className="truncate">{form.foodMenuName || 'Uploaded food menu'}</span><button type="button" className="btn-soft !px-3 !py-1.5 !text-xs" onClick={() => setForm({ ...form, foodMenuData: '', foodMenuName: '' })}>Remove</button></div>}</fieldset>;
    if (key === 'publish') return <label key={key} className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={!!form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} />Publish immediately</label>;
    if (key === 'priority') return <label key={key} className="block text-sm font-semibold">{label}<select className={common} value={form[key] ?? 'low'} onChange={(e) => setForm({ ...form, [key]: e.target.value })}><option value="high">High</option><option value="low">Low</option></select></label>;
    if (key === 'amenities') return <fieldset key={key} className="sm:col-span-2"><legend className="mb-2 text-sm font-semibold">{label}</legend><div className="flex flex-wrap gap-x-4 gap-y-2">{['WiFi', 'AC', 'Meals', 'Parking', 'Laundry', 'CCTV', 'Power backup'].map((amenity) => <label key={amenity} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={(form.amenities ?? []).includes(amenity)} onChange={(e) => setForm({ ...form, amenities: e.target.checked ? [...(form.amenities ?? []), amenity] : (form.amenities ?? []).filter((item: string) => item !== amenity) })} />{amenity}</label>)}</div></fieldset>;
    if (key === 'facilities') return <fieldset key={key} className="sm:col-span-2"><legend className="mb-2 text-sm font-semibold">Facility details (select all that apply)</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{['Attached bathroom', 'Common kitchen', 'Dining area', 'Housekeeping', 'Security / CCTV', 'Lift', 'Laundry', 'Parking', 'Power backup', 'Study area', 'Gym', 'Garden / terrace'].map((facility) => <label key={facility} className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 text-xs font-medium"><input type="checkbox" checked={(form.facilities ?? []).includes(facility)} onChange={(e) => setForm({ ...form, facilities: e.target.checked ? [...(form.facilities ?? []), facility] : (form.facilities ?? []).filter((item: string) => item !== facility) })} />{facility}</label>)}</div></fieldset>;
    if (key === 'body' || key === 'description') return <label key={key} className="block text-sm font-semibold sm:col-span-2">{label}<textarea className={`${common} min-h-24`} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>;
    const type = ['unitCount', 'rent', 'yearsOld', 'amount', 'gstPct', 'discountValue', 'usageLimit', 'perUserLimit', 'minimumPurchaseAmount', 'previous', 'current', 'rate'].includes(key) ? 'number'
      : ['date', 'due', 'moveIn', 'expiresOn'].includes(key) ? 'date'
      : ['gateOpen', 'gateClose'].includes(key) ? 'time'
      : key === 'email' ? 'email' : key === 'phone' ? 'tel' : key === 'password' ? 'password' : 'text';
    const name = key === 'moveIn' ? 'moveIn' : key;
    return <label key={key} className="block text-sm font-semibold">{label}{['code', 'discountValue'].includes(key) ? ' *' : ''}<input className={common} type={type} min={type === 'number' ? ['gstPct', 'usageLimit', 'minimumPurchaseAmount', 'yearsOld'].includes(key) ? 0 : 1 : undefined} max={key === 'yearsOld' ? 150 : ['discountValue', 'gstPct'].includes(key) && form.discountType === 'percentage' ? 100 : undefined} pattern={key === 'pincode' ? '\\d{6}' : undefined} maxLength={key === 'pincode' ? 6 : undefined} placeholder={key === 'minimumPurchaseAmount' ? '0 = no minimum' : key === 'usageLimit' ? '0 = unlimited' : key === 'pincode' ? '6 digit pincode' : undefined} required={!['body', 'city', 'recipientGstin', 'email', 'phone', 'description', 'expiresOn', 'socialLink', 'gateOpen', 'gateClose'].includes(key)} value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} /></label>;
  };

  const openCreateDialog = () => {
    setError(''); setEditingProperty(null);
    const defaults: Record<string, any> = { type: 'PG', unitCount: 1, rent: '', amenities: [], discountType: 'percentage', usageLimit: 0, perUserLimit: 1, minimumPurchaseAmount: 0, active: false, code: '', description: '', expiresOn: '', images: [] };
    if (def.path === 'property-profile') Object.assign(defaults, { email: user?.email ?? '', phone: user?.phone ?? '', yearsOld: 0, facilities: [], amenities: [], images: [], logoData: '', foodMenuData: '', foodMenuName: '', pincode: '', socialLink: '', gateOpen: '06:00', gateClose: '22:00' });
    if (def.path === 'invoices') Object.assign(defaults, { gstPct: 18, serviceDescription: 'Landlord subscription service' });
    if (def.path === 'electricity') Object.assign(defaults, { rate: 8 });
    if (def.path === 'blogs') {
      try { Object.assign(defaults, JSON.parse(localStorage.getItem(BLOG_DRAFT_KEY) ?? '{}')); } catch { /* Ignore a damaged local draft. */ }
      defaults.author ||= 'Team';
    }
    setForm(defaults); setDialog(true);
  };

  const editOptions: Record<string, string[]> = {
    verification: ['pending', 'verified'], onboarding: ['pending', 'approved', 'rejected'],
    type: def.path === 'pending-changes' ? ['Property', 'Listing'] : TYPES,
    live: ['true', 'false'], discount_type: ['percentage', 'fixed'],
    locked: ['true', 'false'],
    plan: ['Silver', 'Gold', 'Platinum'], active: ['true', 'false'], auto_pay: ['true', 'false'],
    promotion_type: ['percentage', 'fixed'],
    status: def.path === 'notices' ? ['draft', 'scheduled', 'sent']
      : def.path === 'users' || def.path === 'landlords' ? ['active', 'inactive']
      : def.path === 'payments' ? ['paid', 'overdue', 'upcoming', 'pending', 'failed', 'awaiting_approval']
      : def.path === 'invoices' ? ['pending', 'paid']
      : def.path === 'blogs' ? ['draft', 'published']
      : def.path === 'chats' ? ['open', 'closed'] : [],
  };

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title={def.title} subtitle={def.subtitle} />
        {create && (def.path === 'property-profile' || def.path === 'electricity' || def.path === 'expenses' || def.endpoint === '/tenant/issues' || def.path === 'notices' && def.endpoint.startsWith('/landlord/') || def.path === 'bills' || def.endpoint.startsWith('/owner/')) && <button className="btn-primary" onClick={openCreateDialog}>＋ {create.title}</button>}
        {def.path === 'reviews' && def.endpoint.startsWith('/landlord/') && <button className="btn-primary" onClick={() => { setReviewForm({ target: '', rating: '5', comment: '' }); setReviewDialog(true); }}>＋ Review a tenant</button>}
      </div>
      {availableCounts && <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Available rooms</p><p className="mt-1 text-2xl font-extrabold text-emerald-950">{availableCounts.available}</p></div><div className="rounded-2xl border border-red-100 bg-red-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-red-800">Occupied rooms</p><p className="mt-1 text-2xl font-extrabold text-red-950">{availableCounts.occupied}</p></div><div className="rounded-2xl border border-blue-100 bg-blue-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-blue-800">Booked / requests</p><p className="mt-1 text-2xl font-extrabold text-blue-950">{availableCounts.booked}</p></div><div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Other unavailable</p><p className="mt-1 text-2xl font-extrabold">{availableCounts.unavailable}</p></div></div>}
      {def.steps && <ol className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{def.steps.map((s, i) => <li key={s.title} className="card !p-4"><span className="mb-2 grid h-7 w-7 place-items-center rounded-full bg-brand text-sm font-bold text-white">{i + 1}</span><p className="font-bold">{s.title}</p><p className="text-xs text-ink-soft">{s.text}</p></li>)}</ol>}
      {def.endpoint.startsWith('/staff/') && <p className="mb-4 rounded-xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-800">🔒 Unlock a supported record to edit it. Staff cannot add or delete records.</p>}
      {error && <div className="mb-4"><ErrorNote message={error} /></div>}
      {notice && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800" role="status">{notice}</p>}
      {def.path === 'coupons' && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">New coupons are locked by default. Use Unlock when a coupon is ready for landlords, and Lock to disable it again.</p>}
      {def.endpoint === '/owner/coupons' && <section className="card mb-4 flex flex-wrap items-end gap-3"><label className="min-w-48 text-sm font-semibold">Filter coupons<select className="input mt-1" value={couponLockFilter} onChange={(e) => setCouponLockFilter(e.target.value as 'all' | 'locked' | 'unlocked')}><option value="all">All coupons</option><option value="locked">Locked</option><option value="unlocked">Unlocked</option></select></label><p className="pb-2 text-sm text-ink-soft">Only unlocked coupons can be applied by landlords.</p></section>}

      {def.path === 'expenses' && <section className="card mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><label className="text-sm font-semibold">Start date<input className="input mt-1" type="date" value={expenseFrom} onChange={(e) => setExpenseFrom(e.target.value)} /></label><label className="text-sm font-semibold">End date<input className="input mt-1" type="date" value={expenseTo} onChange={(e) => setExpenseTo(e.target.value)} /></label><button type="button" className="btn-soft" onClick={() => { setExpenseFrom(''); setExpenseTo(''); }}>Clear dates</button></section>}
      {def.endpoint === '/tenant/payments' && <section className="card mb-4 flex flex-wrap items-end gap-3"><label className="min-w-48 text-sm font-semibold">View payment history by month<select className="input mt-1" value={historyMonth} onChange={(e) => setHistoryMonth(e.target.value)}><option value="all">All months</option>{historyMonths.map((month) => <option key={month} value={month}>{month}</option>)}</select></label><p className="pb-2 text-sm text-ink-soft">{historyMonth === 'all' ? 'Showing all monthly bills and payments.' : `Showing records for ${historyMonth}.`}</p></section>}
      {def.path === 'bills' && billUploads.length > 0 && <section className="card mb-4"><h2 className="mb-3 text-lg font-extrabold">Tenant uploaded utility bills</h2><DataTable columns={[{key:'bill_type',label:'Bill'},{key:'tenant',label:'Tenant'},{key:'property',label:'Property'},{key:'uploaded',label:'Uploaded',type:'date'},{key:'file',label:'File',type:'file'}]} rows={billUploads} /></section>}

      {def.path === 'payments' && def.endpoint.startsWith('/landlord/') && wallet && <div className="mb-4 grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Wallet · collected</p><p className="mt-1 text-2xl font-extrabold text-emerald-950">{inr(wallet.collected)}</p><p className="mt-1 text-xs text-emerald-800">{wallet.paid_count} completed payments</p></div><div className="rounded-2xl border border-amber-100 bg-amber-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Awaiting approval</p><p className="mt-1 text-2xl font-extrabold text-amber-950">{inr(wallet.awaiting_approval)}</p><p className="mt-1 text-xs text-amber-800">Not included in collected funds</p></div><div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Wallet note</p><p className="mt-2 text-sm text-ink-soft">Collected shows completed tenant payments recorded in Renttrust.</p></div></div>}
      {def.path === 'payments' && def.endpoint.startsWith('/landlord/') && <form onSubmit={saveLateFeePolicy} className="card mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><div><h2 className="mb-1 font-bold">Payment delay fine</h2><p className="text-xs text-ink-soft">A one-time fine is added to overdue payment records after the grace period.</p></div><label className="text-sm font-semibold">Fine amount (₹)<input className="input mt-1" type="number" min="0" max="100000" step="1" value={lateFeePolicy.lateFee} onChange={(e) => setLateFeePolicy({ ...lateFeePolicy, lateFee: Number(e.target.value) })} /></label><label className="text-sm font-semibold">Grace period (days)<input className="input mt-1" type="number" min="0" max="90" step="1" value={lateFeePolicy.graceDays} onChange={(e) => setLateFeePolicy({ ...lateFeePolicy, graceDays: Number(e.target.value) })} /></label><button className="btn-primary sm:col-span-3 sm:justify-self-end" disabled={savingLateFee}>{savingLateFee ? 'Saving…' : 'Save fine policy'}</button></form>}

      <section className={def.path === 'available' ? 'space-y-5' : 'card !p-3'}>
        {!shown ? (error ? null : <Loading />) : shown.length === 0 ? <div className="py-10 text-center"><p className="font-bold">{rows?.length ? 'No matching records' : emptyTitle}</p><p className="mx-auto mt-1 max-w-lg text-sm text-ink-soft">{rows?.length ? 'Try changing the search text.' : def.path === 'property-profile' ? 'Create a property to build your portfolio, add rooms, and start receiving bookings.' : def.path === 'discover' ? 'Listings appear here when a landlord publishes a property with an available room.' : 'This page is ready. New records will appear here as soon as they are created.'}</p>{def.path === 'property-profile' && <Link className="btn-soft mt-4" to="/landlord/packages">View listing packages</Link>}</div>
          : def.path === 'available' ? <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[1100px] divide-y divide-slate-200 text-left text-sm"><thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-ink-soft"><tr><th className="px-4 py-3">Property</th><th className="px-4 py-3">Floor</th><th className="px-4 py-3">Room number</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Monthly rent</th><th className="px-4 py-3">Beds</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Booking / tenancy</th><th className="px-4 py-3">Availability</th></tr></thead><tbody className="divide-y divide-slate-100">{shown.map((r) => { const info = roomInfo(String(r.room ?? r.unit ?? 'Room'), r); const effectiveStatus = String(r.status ?? r.unit_status); const bookingLocked = !!r.booking_status; const activeTenancy = !!r.tenancy_status; return <tr key={r.id} className="align-middle"><td className="px-4 py-3 font-medium">{r.property || '—'}</td><td className="px-4 py-3 text-ink-soft">{info.floor}</td><td className="px-4 py-3 font-bold">{info.room}</td><td className="px-4 py-3 text-ink-soft">{info.type}</td><td className="whitespace-nowrap px-4 py-3 font-semibold">{inr(r.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span></td><td className="px-4 py-3"><div className="flex flex-wrap gap-1">{info.bedStatuses.map((bedStatus: string, index: number) => <span key={`${bedStatus}-${index}`} className={`rounded-full px-2 py-1 text-[10px] font-bold capitalize ${bedStatus === 'available' ? 'bg-emerald-100 text-emerald-800' : bedStatus === 'booked' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}>{bedStatus}</span>)}</div></td><td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize">{effectiveStatus}</span></td><td className="px-4 py-3 text-xs text-ink-soft">{r.booking_status ? <span className="block font-semibold text-amber-800">Booking · {r.booking_status}</span> : null}{r.tenancy_status ? <span className="block font-semibold text-blue-800">Tenancy · {r.tenancy_status}</span> : null}{r.booking_guest ? <span className="block">{r.booking_guest}</span> : null}{!r.booking_status && !r.tenancy_status && !r.booking_guest ? '—' : null}</td><td className="px-4 py-3">{def.endpoint.startsWith('/landlord/') && <><label className="sr-only" htmlFor={`availability-${r.id}`}>Room availability for {info.room}</label><select id={`availability-${r.id}`} className="input !mt-0 min-w-36 !py-2 !text-xs" value={bookingLocked ? 'locked' : activeTenancy ? (r.tenancy_status === 'notice' ? 'notice' : 'occupied') : r.unit_status} disabled={bookingLocked || busy === r.id} onChange={(e) => setRoomAvailability(r, e.target.value)}>{bookingLocked && <option value="locked">{effectiveStatus} by booking</option>}{activeTenancy ? <><option value="occupied">Occupied</option><option value="notice">Notice period</option></> : <><option value="available">Available</option><option value="occupied">Occupied</option><option value="notice">Notice period</option><option value="blocked">Blocked</option></>}</select>{bookingLocked && <p className="mt-1 max-w-40 text-[10px] text-amber-800">Locked by active booking.</p>}{activeTenancy && <p className="mt-1 max-w-40 text-[10px] text-amber-800">Active tenancy: occupied or notice only.</p>}</>}</td></tr>; })}</tbody></table></div>
          : cardPages.includes(def.path) ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((r) => {
            if (def.path === 'discover') return <article key={r.id} className="card">{r.images?.[0] ? <img src={r.images[0]} alt={r.property} className="mb-3 h-32 w-full rounded-2xl object-cover" /> : <div className="mb-3 flex h-32 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-100 to-emerald-50 text-5xl">{r.type === 'Apartment' ? '🏢' : r.type === 'Hostel' ? '🏨' : '🏠'}</div>}<div className="flex items-start justify-between gap-2"><div><h2 className="font-extrabold">{r.property}</h2><p className="text-sm text-ink-soft">{r.type} · {r.city}</p></div><span className="text-sm font-bold text-gold-700">{r.rating ? `${r.rating} ★` : 'New'}</span></div><div className="mt-4 flex items-center justify-between"><div><p className="font-extrabold">{inr(r.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span>{r.promotion && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">{r.promotion}</span>}</p>{r.promotion && <p className="text-xs text-ink-soft line-through">{inr(r.original_rent)} / month</p>}<p className="text-xs text-ink-soft">{r.available_units} rooms available</p></div><button className="btn-primary !px-3 !py-2" onClick={() => act(r)} disabled={busy === r.id}>♡ Save</button></div></article>;
            if (def.path === 'saved') return <article key={r.id} className="card">{r.images?.[0] ? <img src={r.images[0]} alt={`${r.property} property`} className="mb-3 h-40 w-full rounded-2xl object-cover" /> : <div className="mb-3 flex h-40 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-100 to-emerald-50 text-5xl" aria-label="No property photo available">{r.type === 'Apartment' ? '🏢' : r.type === 'Hostel' ? '🏨' : '🏠'}</div>}<span className="text-2xl" aria-hidden="true">♥</span><h2 className="mt-2 font-extrabold">{r.property}</h2><p className="text-sm text-ink-soft">{r.type} · {r.city}</p><p className="mt-3 font-extrabold">{inr(r.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span></p></article>;
            if (def.path === 'property-profile') return <article key={r.id} className="card">{r.images?.[0] ? <img src={r.images[0]} alt={r.listing} className="mb-4 h-40 w-full rounded-2xl object-cover" /> : <div className="mb-4 flex h-24 items-center justify-center rounded-2xl bg-brand-100 text-4xl">{r.type === 'Apartment' ? '🏢' : r.type === 'Hostel' ? '🏨' : '🏠'}</div>}<div className="mb-3 flex items-center justify-between"><span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand">{r.type}</span><span className="text-xs text-ink-soft">{r.images?.length ?? 0} photos</span></div><div className="flex items-center gap-3">{r.logo_data && <img src={r.logo_data} alt="Property logo" className="h-12 w-12 rounded-xl border border-slate-100 object-contain p-1" />}<div><h2 className="text-lg font-extrabold">{r.listing}</h2><p className="text-sm text-ink-soft">{r.city}{r.pincode ? ` · ${r.pincode}` : ''}</p></div></div><p className="mt-2 text-xs text-ink-soft">{r.units} units · {inr(r.base_rent ?? 0)} from{r.years_old != null ? ` · ${r.years_old} years` : ''}</p><p className="mt-1 min-h-5 text-xs text-ink-soft">{(r.amenities ?? []).join(' · ')}{r.facilities?.length ? ` · ${r.facilities.join(' · ')}` : ''}</p><p className="mt-1 text-xs text-ink-soft">Gate: {r.gate_open || '—'} – {r.gate_close || '—'} {r.food_menu_name ? `· Menu: ${r.food_menu_name}` : ''}</p><button className="btn-soft mt-2 !px-3 !py-1.5 !text-xs" onClick={() => { setEditingProperty(r.id); setForm({ ...form, name: r.listing, type: r.type, city: r.city, address: r.address ?? '', pincode: r.pincode ?? '', yearsOld: r.years_old ?? 0, unitCount: r.units, rent: r.base_rent ?? '', amenities: r.amenities ?? [], facilities: r.facilities ?? [], description: r.description ?? '', email: r.email ?? '', phone: r.phone ?? '', socialLink: r.social_link ?? '', gateOpen: r.gate_open?.slice(0, 5) ?? '', gateClose: r.gate_close?.slice(0, 5) ?? '', logoData: r.logo_data ?? '', images: r.images ?? [], foodMenuData: r.food_menu_data ?? '', foodMenuName: r.food_menu_name ?? '' }); setDialog(true); }}>Edit Property</button>{r.food_menu_data && <a className="ml-2 inline-flex rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold" href={r.food_menu_data} download={r.food_menu_name || 'food-menu'}>Download menu</a>}</article>;
            if (def.path === 'portfolio') return <article key={r.id} className="card"><div className="mb-3 flex items-center justify-between"><span className="text-2xl">{r.type === 'Apartment' ? '🏢' : '🏠'}</span><span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand">{r.units} units</span></div><h2 className="font-extrabold">{r.property}</h2><p className="text-sm text-ink-soft">{r.type}</p><div className="mt-4"><div className="mb-1 flex justify-between text-xs"><span>Occupancy</span><strong>{r.occupancy}%</strong></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-brand" style={{ width: `${Math.min(Number(r.occupancy), 100)}%` }} /></div></div><div className="mt-4 flex justify-between border-t border-slate-100 pt-3 text-sm"><span className="text-ink-soft">Monthly rent</span><strong>{inr(r.revenue)}</strong></div></article>;
            if (def.path === 'bookings') return <article key={r.id} className="card"><div className="flex items-start justify-between"><span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100">📅</span><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold">{r.status}</span></div><h2 className="mt-3 font-extrabold">{r.guest}</h2><p className="text-sm text-ink-soft">{r.property} · Move-in {r.move_in ? new Date(r.move_in).toLocaleDateString() : '—'}</p><p className="mt-3 text-lg font-extrabold">{inr(r.amount)}</p>{action && (!action.when || action.when(r)) && <button className="btn-primary mt-3 w-full" onClick={() => act(r)} disabled={busy === r.id}>{busy === r.id ? 'Saving…' : action.label}</button>}</article>;
            if (def.path === 'check-ins') return <article key={r.id} className="card"><div className="mb-3 flex items-center justify-between"><span className="text-2xl">🔑</span><span className="text-xs font-semibold text-ink-soft">{r.check_in ? new Date(r.check_in).toLocaleDateString() : 'Date not set'}</span></div><h2 className="font-extrabold">{r.tenant}</h2><p className="text-sm text-ink-soft">{r.room}</p><div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-brand-100 px-3 py-1 text-xs font-bold">KYC · {r.kyc}</span><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold">Agreement · {r.agreement}</span></div></article>;
            if (def.path === 'rooms') return <article key={r.id} className="card"><span className="text-2xl">🛏</span><h2 className="mt-3 font-extrabold">{r.room}</h2><p className="text-sm text-ink-soft">{r.property}</p><p className="mt-3 text-xl font-extrabold">{inr(r.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span></p><div className="mt-3 flex justify-between border-t border-slate-100 pt-3 text-xs"><span>Agreement: {r.agreement}</span><span>Move-in: {r.move_in ? new Date(r.move_in).toLocaleDateString() : '—'}</span></div></article>;
            return <article key={r.id} className="card"><span className="text-2xl">♥</span><h2 className="mt-3 font-extrabold">{r.property}</h2><p className="text-sm text-ink-soft">{r.type} · {r.city}</p><p className="mt-3 font-extrabold">{inr(r.rent)}<span className="text-xs font-normal text-ink-soft"> / month</span></p></article>;
          })}</div>
          : <DataTable columns={def.columns} rows={shown} action={action} secondaryAction={def.endpoint.startsWith('/owner/') ? def.secondaryAction : undefined} busyId={busy} onAction={act}
              onEdit={def.path === 'payments' && def.endpoint.startsWith('/landlord/') ? editPaymentFine : def.path === 'expenses' ? (row) => { setExpenseEdit(row); setExpenseDraft({ propertyId: row.property_id, category: row.category, amount: String(row.amount), date: String(row.date).slice(0,10) }); } : def.path === 'property-profile' ? editProperty : !def.readOnly && (def.path === 'notices' && def.endpoint.startsWith('/landlord/') || def.endpoint.startsWith('/owner/') || def.endpoint.startsWith('/staff/')) ? beginRecordEdit : undefined}
              editWhen={def.path === 'payments' && def.endpoint.startsWith('/landlord/') ? (row) => !['paid','failed','awaiting_approval'].includes(row.status) : undefined}
              editLabel={def.path === 'payments' && def.endpoint.startsWith('/landlord/') ? 'Edit fine' : undefined}
              onDelete={def.readOnly ? undefined : def.path === 'notices' && def.endpoint.startsWith('/landlord/') || def.endpoint.startsWith('/owner/') ? deleteRecord : def.path === 'payments' && def.endpoint.startsWith('/landlord/') ? removePayment : undefined}
              onLockToggle={def.path === 'coupons' && def.endpoint === '/owner/coupons' ? toggleCouponLock : undefined}
              onDownload={def.path === 'invoices' ? downloadInvoice : undefined}
              onDetails={def.endpoint.startsWith('/owner/') || def.endpoint.startsWith('/staff/') || ['issues','checkouts','payment-approvals'].includes(def.path) ? setSelectedRecord : def.path === 'tenants' ? setSelectedTenant : def.path === 'saved' ? setSelectedSaved : undefined}
              detailsLabel={def.path === 'users' || def.path === 'landlords' ? 'Review documents' : ['issues','checkouts','payment-approvals'].includes(def.path) || def.endpoint.startsWith('/owner/') || def.endpoint.startsWith('/staff/') || def.path === 'saved' ? 'View' : undefined} lockedActions={def.endpoint.startsWith('/staff/')} unlockedIds={unlockedRows} onUnlock={def.endpoint.startsWith('/staff/') ? unlockStaffRecord : undefined} />}
      </section>

      {def.path === 'property-profile' && <section className="card mt-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Packages & Services</h2><p className="text-sm text-ink-soft">Available plans and property services for your account.</p></div><Link to="/landlord/packages" className="btn-soft">Manage packages</Link></div><div className="grid gap-3 sm:grid-cols-3">{availablePackages.map((plan) => <article key={plan.name} className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><h3 className="font-extrabold">{plan.name}</h3><p className="mt-1 text-xl font-extrabold">{inr(plan.price)}<span className="text-xs font-normal text-ink-soft"> / month</span></p><ul className="mt-2 space-y-1 text-xs text-ink-soft">{plan.features.map((feature: string) => <li key={feature}>✓ {feature}</li>)}</ul></article>)}</div><div className="mt-4 flex flex-wrap gap-2">{['Property listing promotion', 'Rent tracking', 'Tenant verification', 'GST invoices', 'Priority support'].map((service) => <span key={service} className="rounded-full bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand">{service}</span>)}</div></section>}

      {editingRecord && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditingRecord(null); }}>
        <form onSubmit={saveRecordEdit} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="edit-record-title">
          <div className="flex items-start justify-between gap-4"><div><h2 id="edit-record-title" className="text-xl font-extrabold">Edit {def.title}</h2><p className="text-sm text-ink-soft">Update the record details below.</p></div><button type="button" className="btn-soft !px-3" onClick={() => setEditingRecord(null)} aria-label="Close">✕</button></div>
          <div className="grid gap-3 sm:grid-cols-2">{(def.endpoint.startsWith('/staff/') ? STAFF_EDIT_FIELDS[def.path] ?? [] : ADMIN_EDIT_FIELDS[def.path] ?? []).map((key) => {
            const label = key === 'active' && def.path === 'coupons' ? 'Unlock for landlords' : def.columns.find((column) => column.key === key)?.label ?? LABELS[key] ?? humanize(key);
            const options = editOptions[key] ?? [];
            const type = ['amount', 'this_month', 'last_month', 'base_rent', 'promotion_value', 'discount_value', 'minimum_purchase_amount', 'usage_limit', 'per_user_limit', 'years_old'].includes(key) ? 'number' : ['date', 'expires', 'published', 'renews_on', 'promotion_expires_on'].includes(key) ? 'date' : ['gate_open', 'gate_close'].includes(key) ? 'time' : key.endsWith('email') ? 'email' : key.endsWith('phone') ? 'tel' : 'text';
            const value = type === 'date' ? String(recordDraft[key] ?? '').slice(0, 10) : recordDraft[key] ?? '';
            if (key === 'unit_rents') return <fieldset key={key} className="space-y-2 sm:col-span-2"><legend className="text-sm font-semibold">Room rent options (monthly)</legend>{recordDraft.unit_rents?.length ? recordDraft.unit_rents.map((unit: any, index: number) => <label key={unit.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm"><span>{unit.label}</span><span className="flex items-center gap-2"><span>₹</span><input className="input !mt-0 w-36" type="number" min="1" required value={unit.rent} onChange={(e) => setRecordDraft({ ...recordDraft, unit_rents: recordDraft.unit_rents.map((item: any, i: number) => i === index ? { ...item, rent: e.target.value } : item) })} /></span></label>) : <p className="text-xs text-ink-soft">No room rents are attached to this property.</p>}</fieldset>;
            if (options.length) return <label key={key} className="block text-sm font-semibold">{label}<select className="input mt-1" value={value} onChange={(e) => setRecordDraft({ ...recordDraft, [key]: e.target.value })}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>;
            if (['request', 'reason', 'last_message', 'body'].includes(key)) return <label key={key} className="block text-sm font-semibold sm:col-span-2">{label}<textarea className="input mt-1 min-h-20" disabled={def.path === 'blogs' && editingRecord.locked && key !== 'locked'} value={value} onChange={(e) => setRecordDraft({ ...recordDraft, [key]: e.target.value })} /></label>;
            return <label key={key} className="block text-sm font-semibold">{label}<input className="input mt-1" type={type} min={type === 'number' ? 0 : undefined} max={key === 'years_old' ? 150 : undefined} maxLength={key === 'pincode' ? 6 : key.endsWith('phone') ? 10 : undefined} pattern={key === 'pincode' ? '\\d{6}' : key.endsWith('phone') ? '\\d{10}' : undefined} disabled={def.path === 'blogs' && editingRecord.locked && key !== 'locked'} required={!['published', 'amenities', 'facilities', 'description', 'address', 'base_rent', 'social_link', 'gate_open', 'gate_close'].includes(key)} value={value} onChange={(e) => setRecordDraft({ ...recordDraft, [key]: e.target.value })} /></label>;
          })}</div>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2"><button type="button" className="btn-soft" onClick={() => setEditingRecord(null)}>Cancel</button><button className="btn-primary" disabled={busy === editingRecord.id}>{busy === editingRecord.id ? 'Saving…' : 'Save changes'}</button></div>
        </form>
      </div>}

      {selectedRecord && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedRecord(null); }}>
        <section className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="admin-record-title">
          <div className="mb-3 flex items-start justify-between gap-4"><h2 id="admin-record-title" className="text-xl font-extrabold">{def.title} details</h2><button type="button" className="btn-soft !px-3" onClick={() => setSelectedRecord(null)} aria-label="Close">✕</button></div>
          <dl className="divide-y divide-slate-100 text-sm">{Object.entries(selectedRecord).filter(([key]) => key !== 'id' && key !== 'units' && !['images','logo_data','food_menu_data','tenant_documents','profile_documents','uploaded_files','documents'].includes(key)).map(([key, value]) => <div key={key} className="flex items-start justify-between gap-4 py-2.5"><dt className="text-ink-soft">{def.columns.find((column) => column.key === key)?.label ?? LABELS[key] ?? humanize(key)}</dt><dd className="max-w-[65%] whitespace-pre-wrap break-words text-right font-semibold">{detailValue(key, value)}</dd></div>)}</dl>
          {(def.path === 'users' || def.path === 'landlords') && <section className="mt-5">
            <h3 className="mb-2 font-bold">Uploaded documents</h3>
            <UploadedDocuments documents={[
              ...(Array.isArray(selectedRecord.tenant_documents) ? selectedRecord.tenant_documents : []),
              ...(Array.isArray(selectedRecord.profile_documents) ? selectedRecord.profile_documents : []),
              ...(Array.isArray(selectedRecord.uploaded_files) ? selectedRecord.uploaded_files : []),
            ]} />
          </section>}
          {def.path === 'landlord-properties' && <section className="mt-4 space-y-3">{selectedRecord.logo_data && <div><h3 className="mb-2 text-sm font-bold">Property logo</h3><img src={selectedRecord.logo_data} alt="Property logo" className="h-20 w-20 rounded-xl border border-slate-200 object-contain p-2" /></div>}{selectedRecord.images?.length > 0 && <div><h3 className="mb-2 text-sm font-bold">Property photos</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{selectedRecord.images.map((image: string, index: number) => <img key={index} src={image} alt={`Property image ${index + 1}`} className="h-24 w-full rounded-xl object-cover" />)}</div></div>}{selectedRecord.food_menu_data && <a className="btn-soft inline-flex" href={selectedRecord.food_menu_data} download={selectedRecord.food_menu_name || 'food-menu'}>Download {selectedRecord.food_menu_name || 'food menu'}</a>}</section>}
          {def.path === 'landlord-properties' && <section className="mt-5"><h3 className="mb-2 font-bold">Rooms and availability</h3>{Array.isArray(selectedRecord.units) && selectedRecord.units.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead><tr className="border-b text-ink-soft"><th className="p-2">Room number</th><th className="p-2">Rent / month</th><th className="p-2">Availability</th><th className="p-2">Reason</th><th className="p-2">Booking status</th><th className="p-2">Guest / move-in</th></tr></thead><tbody>{selectedRecord.units.map((unit: any) => <tr key={unit.id} className="border-b border-slate-100"><td className="p-2 font-semibold">{unit.label}{unit.floor ? ` · Floor ${unit.floor}` : ''}</td><td className="p-2">{inr(unit.rent)}</td><td className="p-2">{unit.availability_status ?? unit.status}</td><td className="p-2">{unit.unavailable_reason ?? '—'}</td><td className="p-2">{unit.booking_status ?? '—'}</td><td className="p-2">{unit.booking_guest ? `${unit.booking_guest} · ${unit.booking_move_in ? new Date(unit.booking_move_in).toLocaleDateString('en-IN') : 'Date not set'}` : '—'}</td></tr>)}</tbody></table></div> : <p className="text-sm text-ink-soft">No room records are attached to this property.</p>}</section>}
          <button className="btn-soft mt-4 w-full" onClick={() => setSelectedRecord(null)}>Close</button>
        </section>
      </div>}

      {expenseEdit && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setExpenseEdit(null); }}><form onSubmit={saveExpense} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-6 shadow-2xl"><h2 className="text-xl font-extrabold">Edit expense</h2><label className="block text-sm font-semibold">Property<select className="input mt-1" required value={expenseDraft.propertyId} onChange={(e)=>setExpenseDraft({...expenseDraft,propertyId:e.target.value})}>{propertyOptions.map((p)=><option key={p.id} value={p.id}>{p.listing} · {p.city}</option>)}</select></label><label className="block text-sm font-semibold">Category<input className="input mt-1" required value={expenseDraft.category} onChange={(e)=>setExpenseDraft({...expenseDraft,category:e.target.value})}/></label><label className="block text-sm font-semibold">Amount (₹)<input className="input mt-1" type="number" min="1" required value={expenseDraft.amount} onChange={(e)=>setExpenseDraft({...expenseDraft,amount:e.target.value})}/></label><label className="block text-sm font-semibold">Date<input className="input mt-1" type="date" required value={expenseDraft.date} onChange={(e)=>setExpenseDraft({...expenseDraft,date:e.target.value})}/></label>{error&&<ErrorNote message={error}/>}<div className="flex justify-end gap-2"><button type="button" className="btn-soft" onClick={()=>setExpenseEdit(null)}>Cancel</button><button className="btn-primary" disabled={busy===expenseEdit.id}>{busy===expenseEdit.id?'Saving…':'Save changes'}</button></div></form></div>}

      {finePayment && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setFinePayment(null); }}>
        <section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="payment-fine-title">
          <h2 id="payment-fine-title" className="text-xl font-extrabold">Edit payment delay fine</h2>
          <p className="mt-1 text-sm text-ink-soft">{finePayment.tenant} · {finePayment.for}</p>
          {finePayment.late_fee_override !== null && finePayment.late_fee_override !== undefined
            ? <p className="mt-3 text-xs text-ink-soft">Manual fine set {finePayment.late_fee_date ? new Date(finePayment.late_fee_date).toLocaleDateString('en-IN') : ''}</p>
            : <p className="mt-3 text-xs text-ink-soft">Automatic fine start date: {finePayment.late_fee_date ? new Date(finePayment.late_fee_date).toLocaleDateString('en-IN') : 'Not started yet'}</p>}
          <form className="mt-4 space-y-4" onSubmit={(e) => savePaymentFine(e)}>
            <label className="block text-sm font-semibold">Fine amount (₹)<input className="input mt-1" type="number" min="0" max="100000" step="1" required value={fineAmount} onChange={(e) => setFineAmount(e.target.value)} /></label>
            {error && <ErrorNote message={error} />}
            <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn-soft" onClick={() => setFinePayment(null)}>Cancel</button>{finePayment.late_fee_override !== null && finePayment.late_fee_override !== undefined && <button type="button" className="btn-soft" disabled={busy===finePayment.id} onClick={(e) => savePaymentFine(e as any, null)}>Use automatic policy</button>}<button className="btn-primary" disabled={busy===finePayment.id}>{busy===finePayment.id?'Saving…':'Save fine'}</button></div>
          </form>
        </section>
      </div>}

      {selectedSaved && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedSaved(null); }}><section className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="saved-property-title">{selectedSaved.images?.[0] ? <img src={selectedSaved.images[0]} alt={`${selectedSaved.property} property`} className="mb-4 h-52 w-full rounded-2xl object-cover" /> : <div className="mb-4 grid h-40 place-items-center rounded-2xl bg-brand-100 text-5xl">{selectedSaved.type === 'Apartment' ? '🏢' : selectedSaved.type === 'Hostel' ? '🏨' : '🏠'}</div>}<h2 id="saved-property-title" className="text-xl font-extrabold">{selectedSaved.property}</h2><dl className="mt-3 divide-y divide-slate-100 text-sm">{[['Type', selectedSaved.type], ['City', selectedSaved.city], ['Rent', inr(selectedSaved.rent)]].map(([label, value]) => <div key={label} className="flex justify-between py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl><button className="btn-soft mt-4 w-full" onClick={() => setSelectedSaved(null)}>Close</button></section></div>}

      {selectedTenant && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedTenant(null); }}>
        <section className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="tenant-detail-title">
          <h2 id="tenant-detail-title" className="mb-3 text-xl font-extrabold">{selectedTenant.name}</h2>
          <dl className="divide-y divide-slate-100 text-sm">{[
            ['Phone', selectedTenant.phone], ['Email', selectedTenant.email], ['Property', selectedTenant.property], ['Room', selectedTenant.room],
            ['Rent', inr(selectedTenant.rent)], ['Joined', selectedTenant.joined ? new Date(selectedTenant.joined).toLocaleDateString('en-GB') : '—'],
            ['Agreement', selectedTenant.agreement], ['KYC', selectedTenant.kyc], ['Trust score', selectedTenant.trust], ['Status', selectedTenant.status], ['Recent payments', selectedTenant.recent_payments],
          ].map(([label, value]) => <div key={label} className="flex items-start justify-between gap-4 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="text-right font-semibold">{value || '—'}</dd></div>)}</dl>
          <button className="btn-soft mt-4 w-full" onClick={() => setSelectedTenant(null)}>Close</button>
        </section>
      </div>}

      {reviewDialog && def.path === 'reviews' && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setReviewDialog(false); }}>
        <form onSubmit={submitReview} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="review-tenant-title">
          <div className="flex items-start justify-between gap-4"><div><h2 id="review-tenant-title" className="text-xl font-extrabold">Review a tenant</h2><p className="text-sm text-ink-soft">Share feedback about a tenant who stayed at your property.</p></div><button type="button" className="btn-soft !px-3" onClick={() => setReviewDialog(false)} aria-label="Close">✕</button></div>
          {reviewOptions.length ? <label className="block text-sm font-semibold">Tenant and property<select className="input mt-1" required value={reviewForm.target} onChange={(e) => setReviewForm({ ...reviewForm, target: e.target.value })}><option value="">Choose tenant</option>{reviewOptions.map((option) => <option key={`${option.tenant_id}:${option.property_id}`} value={`${option.tenant_id}:${option.property_id}`}>{option.tenant} · {option.property}</option>)}</select></label> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No tenant stays are available to review yet.</p>}
          <label className="block text-sm font-semibold">Rating<select className="input mt-1" required value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })}><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label>
          <label className="block text-sm font-semibold">Comment (optional)<textarea className="input mt-1 min-h-24" maxLength={1000} value={reviewForm.comment} onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })} placeholder="Write feedback about the tenant" /></label>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2"><button type="button" className="btn-soft" onClick={() => setReviewDialog(false)}>Cancel</button><button className="btn-primary" disabled={busy === 'review-form' || !reviewOptions.length}>{busy === 'review-form' ? 'Submitting…' : 'Submit review'}</button></div>
        </form>
      </div>}

      {dialog && create && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setDialog(false); }}>
        <form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">
          <div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-extrabold">{editingProperty ? 'Edit property' : create.title}</h2><p className="text-sm text-ink-soft">Enter the details below; saved items appear in this page.</p></div><button type="button" className="btn-soft !px-3" onClick={() => { setDialog(false); setEditingProperty(null); }} aria-label="Close">✕</button></div>
          <div className="grid gap-3 sm:grid-cols-2">{create.fields.map((key) => field(key))}</div>
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2"><button type="button" className="btn-soft" onClick={() => setDialog(false)}>Cancel</button>{def.path === 'blogs' ? <><button className="btn-soft" name="blogAction" value="draft" disabled={busy === 'form'}>{busy === 'form' ? 'Saving…' : 'Save Draft'}</button><button className="btn-primary" name="blogAction" value="publish" disabled={busy === 'form'}>{busy === 'form' ? 'Saving…' : 'Publish & Lock'}</button></> : <button className="btn-primary" disabled={busy === 'form'}>{busy === 'form' ? 'Creating…' : def.path === 'coupons' ? 'Create Coupon' : 'Save details'}</button>}</div>
        </form>
      </div>}
    </>
  );
}
