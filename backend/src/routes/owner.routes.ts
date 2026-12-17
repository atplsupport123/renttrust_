import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { createCipheriv, createHmac, randomBytes, randomInt } from 'crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';
import { config, paymentEncryptionKey } from '../config';
import { getThirdPartySetting } from '../services/thirdPartySettings';
import { runRentReminders } from '../services/reminders';
import { sendWatiTemplate, watiWebhookUrl } from '../services/wati';

const r = Router();
r.use(requireAuth, requireRole('owner'));

const list = (path: string, sql: string) =>
  r.get(path, wrap(async (_req, res) => res.json(await query(sql))));

const encryptPaymentSecret = (value: string) => {
  const key = paymentEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
};

const publicPaymentSettings = (row: any) => ({
  enabled: !!row?.enabled, mode: row?.mode ?? 'test', title: row?.title ?? 'Razorpay',
  hasApiKey: !!row?.api_key_encrypted, hasApiSecret: !!row?.api_secret_encrypted,
  logoDataUrl: row?.logo_data_url ?? '', updatedAt: row?.updated_at ?? null,
});

const thirdPartyProviders: Record<string, { fields: string[]; secrets: string[]; required: string[] }> = {
  'google-login': { fields: ['clientId', 'callbackUri'], secrets: ['clientSecret'], required: ['clientId','callbackUri','clientSecret'] },
  'facebook-login': { fields: ['clientId', 'callbackUri'], secrets: ['clientSecret'], required: ['clientId','callbackUri','clientSecret'] },
  'apple-login': { fields: ['clientId', 'teamId', 'keyId', 'callbackUri'], secrets: ['privateKey'], required: ['clientId','teamId','keyId','callbackUri','privateKey'] },
  smtp: { fields: ['mailerName','host','port','username','fromEmail','encryption'], secrets: ['password'], required: ['mailerName','host','port','fromEmail','password'] },
  '2factor': { fields: [], secrets: ['apiKey'], required: ['apiKey'] },
  'google-maps': { fields: [], secrets: ['clientKey','serverKey'], required: ['clientKey','serverKey'] },
  wati: { fields: ['apiEndpoint','channelNumber','otpTemplate','otpParamName','broadcastName','welcomeTemplate','orderConfirmationTemplate','paymentSuccessTemplate','orderShippedTemplate','outForDeliveryTemplate','orderDeliveredTemplate','orderCancelledTemplate','passwordResetTemplate','reminderTemplate','dueTodayTemplate','overdueTemplate'], secrets: ['accessToken'], required: ['apiEndpoint','channelNumber','otpTemplate','accessToken'] },
};

const publicThirdPartySetting = (row: any, provider: string) => {
  const spec = thirdPartyProviders[provider];
  const rawConfig = typeof row.config === 'string' ? JSON.parse(row.config) : row.config ?? {};
  const rawSecrets = typeof row.secret_data === 'string' ? JSON.parse(row.secret_data) : row.secret_data ?? {};
  return { enabled: !!row.enabled, config: rawConfig, configured: Object.fromEntries(spec.secrets.map((key) => [key, !!rawSecrets[key]])), updatedAt: row.updated_at };
};

r.get('/third-party/settings', wrap(async (_req, res) => {
  const rows = await query('SELECT provider,enabled,config,secret_data,updated_at FROM third_party_settings');
  const settings: Record<string, any> = {};
  for (const provider of Object.keys(thirdPartyProviders)) settings[provider] = { enabled: false, config: {}, configured: {}, updatedAt: null };
  for (const row of rows) if (thirdPartyProviders[row.provider]) settings[row.provider] = publicThirdPartySetting(row, row.provider);
  res.json(settings);
}));

r.get('/third-party/wati/webhook-url', wrap(async (_req, res) => {
  const key = createHmac('sha256', config.jwtSecret).update('wati-webhook').digest('hex');
  res.json({ url: watiWebhookUrl(config.publicApiUrl, key) });
}));

r.post('/third-party/wati/test-otp', wrap(async (req, res) => {
  const { phone } = z.object({ phone: z.string().trim().min(10).max(20) }).parse(req.body);
  const setting = await getThirdPartySetting('wati');
  if (!setting?.enabled) return res.status(400).json({ error: 'Enable and save WATI settings before testing OTP delivery.' });
  const code = String(randomInt(100000, 1000000));
  await sendWatiTemplate(phone, String(setting.config.otpTemplate ?? ''), [{ name: String(setting.config.otpParamName || '1'), value: code }], 'Renttrust OTP Test');
  res.json({ ok: true });
}));

r.put('/third-party/:provider', wrap(async (req, res) => {
  const provider = req.params.provider;
  const spec = thirdPartyProviders[provider];
  if (!spec) return res.status(404).json({ error: 'Unknown third-party integration.' });
  const body = z.object({ enabled: z.boolean().optional(), config: z.record(z.unknown()).optional().default({}), secrets: z.record(z.string().max(10000)).optional().default({}), reset: z.boolean().optional().default(false) }).parse(req.body);
  if (body.reset) {
    await query('DELETE FROM third_party_settings WHERE provider=$1', [provider]);
    return res.json({ enabled: false, config: {}, configured: {}, updatedAt: null });
  }
  const configValues: Record<string, string | number> = {};
  for (const key of spec.fields) {
    const value = body.config[key];
    if (value !== undefined) configValues[key] = key === 'port' ? z.coerce.number().int().min(1).max(65535).parse(value) : String(value).trim();
  }
  const invalidFields = Object.keys(body.config).filter((key) => !spec.fields.includes(key));
  const invalidSecrets = Object.keys(body.secrets).filter((key) => !spec.secrets.includes(key));
  if (invalidFields.length || invalidSecrets.length) return res.status(400).json({ error: 'Unsupported integration fields were provided.' });
  if (provider.endsWith('-login') && configValues.callbackUri && z.string().url().safeParse(configValues.callbackUri).success === false) return res.status(400).json({ error: 'Enter a valid callback URL.' });
  if (provider === 'smtp' && configValues.fromEmail && z.string().email().safeParse(configValues.fromEmail).success === false) return res.status(400).json({ error: 'Enter a valid sender email address.' });
  if (provider === 'smtp' && configValues.encryption !== undefined && !['TLS','SSL','None'].includes(String(configValues.encryption))) return res.status(400).json({ error: 'Choose TLS, SSL, or no encryption.' });
  if (provider === 'wati' && configValues.apiEndpoint) {
    const endpoint = z.string().url().safeParse(configValues.apiEndpoint);
    if (!endpoint.success || !String(configValues.apiEndpoint).startsWith('https://')) return res.status(400).json({ error: 'Enter a valid HTTPS WATI API endpoint.' });
  }
  const [existing] = await query('SELECT enabled,config,secret_data FROM third_party_settings WHERE provider=$1', [provider]);
  const oldConfig = typeof existing?.config === 'string' ? JSON.parse(existing.config) : existing?.config ?? {};
  const oldSecrets = typeof existing?.secret_data === 'string' ? JSON.parse(existing.secret_data) : existing?.secret_data ?? {};
  const mergedConfig = { ...oldConfig, ...configValues };
  const mergedSecrets = { ...oldSecrets };
  for (const [key,value] of Object.entries(body.secrets)) if (value.trim()) mergedSecrets[key] = encryptPaymentSecret(value.trim());
  const enabled = body.enabled ?? existing?.enabled ?? false;
  if (enabled) for (const key of spec.required) {
    const exists = spec.secrets.includes(key) ? !!mergedSecrets[key] : String(mergedConfig[key] ?? '').trim().length > 0;
    if (!exists) return res.status(400).json({ error: `Complete the ${key} field before enabling this integration.` });
  }
  const [saved] = await query(
    `INSERT INTO third_party_settings (provider,enabled,config,secret_data,updated_at) VALUES ($1,$2,$3,$4,now())
     ON CONFLICT (provider) DO UPDATE SET enabled=EXCLUDED.enabled,config=EXCLUDED.config,secret_data=EXCLUDED.secret_data,updated_at=now()
     RETURNING enabled,config,secret_data,updated_at`, [provider,enabled,JSON.stringify(mergedConfig),JSON.stringify(mergedSecrets)]);
  res.json(publicThirdPartySetting(saved, provider));
}));

r.post('/third-party/mail/test', wrap(async (req, res) => {
  const { to } = z.object({ to: z.string().email() }).parse(req.body);
  const settings = await getThirdPartySetting('smtp');
  if (!settings?.enabled) return res.status(400).json({ error: 'Save and enable SMTP mail settings before sending a test email.' });
  const { config: mail, secrets } = settings;
  const transport = nodemailer.createTransport({ host: mail.host, port: Number(mail.port), secure: mail.encryption === 'SSL', requireTLS: mail.encryption === 'TLS', auth: mail.username ? { user: mail.username, pass: secrets.password } : undefined });
  await transport.sendMail({ from: `\"${String(mail.mailerName).replace(/[\"<>]/g,'')}\" <${mail.fromEmail}>`, to, subject: 'Renttrust SMTP test email', text: 'This test confirms that SMTP mail settings are working.' });
  res.json({ ok: true });
}));

const BUSINESS_DEFAULTS = {
  general: {
    companyName: 'Renttrust', phone: '+91 98765 43210', email: 'hello@renttrust.in', country: 'India', timezone: 'Asia/Kolkata', language: 'English', companyAddress: 'SCO 12, Sector 67, Mohali, Punjab 160062, India',
    latitude: '', longitude: '', maintenanceMode: false, currency: 'INR', currencyPosition: 'left', forgotPasswordVerification: 'email',
    emailVerification: true, otpVerification: false, pagination: 10, copyrightText: '© Renttrust. All rights reserved.', decimalDigits: 2,
    appStoreEnabled: false, appStoreUrl: '', playStoreEnabled: false, playStoreUrl: '', primaryColor: '#0f766e', backgroundColor: '#e0f0ec', secondaryColor: '#143c32',
    headerLogo: '', footerLogo: '', favicon: '', loadingGif: '', appLogo: '',
  },
  paymentOptions: { cashOnDelivery: false, digitalPayment: true, offlinePayment: true },
  invoice: { termsUrl: '', businessIdentityType: 'GSTIN', businessIdentityNumber: '', supplierState: '', supplierStateCode: '', invoiceLogo: '' },
};

r.get('/business-settings', wrap(async (_req, res) => {
  const [row] = await query(`INSERT INTO business_settings (id) VALUES ('default') ON CONFLICT (id) DO UPDATE SET id=EXCLUDED.id
    RETURNING general,payment_options,invoice,updated_at`);
  res.json({
    general: { ...BUSINESS_DEFAULTS.general, ...(typeof row.general === 'string' ? JSON.parse(row.general) : row.general ?? {}) },
    paymentOptions: { ...BUSINESS_DEFAULTS.paymentOptions, ...(typeof row.payment_options === 'string' ? JSON.parse(row.payment_options) : row.payment_options ?? {}) },
    invoice: { ...BUSINESS_DEFAULTS.invoice, ...(typeof row.invoice === 'string' ? JSON.parse(row.invoice) : row.invoice ?? {}) },
    updatedAt: row.updated_at,
  });
}));

r.put('/business-settings/:section', wrap(async (req, res) => {
  const section = req.params.section;
  const columnBySection: Record<string,string> = { general: 'general', 'payment-options': 'payment_options', invoice: 'invoice' };
  const column = columnBySection[section];
  if (!column) return res.status(404).json({ error: 'Unknown business settings section.' });
  const input = z.record(z.unknown()).parse(req.body);
  const allowed: Record<string,string[]> = {
    general: Object.keys(BUSINESS_DEFAULTS.general),
    'payment-options': Object.keys(BUSINESS_DEFAULTS.paymentOptions),
    invoice: Object.keys(BUSINESS_DEFAULTS.invoice),
  };
  const unknown = Object.keys(input).filter((key) => !allowed[section].includes(key));
  if (unknown.length) return res.status(400).json({ error: 'Unsupported business settings fields were provided.' });
  const clean: Record<string, any> = { ...input };
  if (section === 'general') {
    for (const key of ['maintenanceMode','emailVerification','otpVerification','appStoreEnabled','playStoreEnabled']) if (key in clean && typeof clean[key] !== 'boolean') return res.status(400).json({ error: `${key} must be enabled or disabled.` });
    for (const key of ['companyName','phone','country','timezone','language','companyAddress','copyrightText','appStoreUrl','playStoreUrl']) if (key in clean) clean[key] = z.string().max(500).parse(clean[key]);
    if ('email' in clean && z.string().email().safeParse(clean.email).success === false) return res.status(400).json({ error: 'Enter a valid business email.' });
    if ('currency' in clean && clean.currency !== 'INR') return res.status(400).json({ error: 'Renttrust currently supports Indian Rupees (INR).'});
    if ('currencyPosition' in clean && !['left','right'].includes(String(clean.currencyPosition))) return res.status(400).json({ error: 'Currency position must be left or right.' });
    if ('forgotPasswordVerification' in clean && !['email','phone'].includes(String(clean.forgotPasswordVerification))) return res.status(400).json({ error: 'Choose email or phone verification.' });
    if ('pagination' in clean) clean.pagination = z.coerce.number().int().min(1).max(200).parse(clean.pagination);
    if ('decimalDigits' in clean) clean.decimalDigits = z.coerce.number().int().min(0).max(4).parse(clean.decimalDigits);
    if ('latitude' in clean && clean.latitude !== '') { clean.latitude = z.coerce.number().min(-90).max(90).parse(clean.latitude); }
    if ('longitude' in clean && clean.longitude !== '') { clean.longitude = z.coerce.number().min(-180).max(180).parse(clean.longitude); }
    for (const key of ['primaryColor','backgroundColor','secondaryColor']) if (key in clean && !/^#[0-9a-fA-F]{6}$/.test(String(clean[key]))) return res.status(400).json({ error: `${key} must be a six-digit hex color.` });
    for (const key of ['headerLogo','footerLogo','favicon','loadingGif','appLogo']) if (key in clean && clean[key] !== '' && !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(String(clean[key]))) return res.status(400).json({ error: `Choose a supported image for ${key}.` });
    const images = ['headerLogo','footerLogo','favicon','loadingGif','appLogo'].reduce((total,key) => total + String(clean[key] ?? '').length, 0);
    if (images > 750_000) return res.status(413).json({ error: 'Brand images exceed the combined upload limit.' });
    for (const key of ['appStoreUrl','playStoreUrl']) if (clean[key] && z.string().url().safeParse(clean[key]).success === false) return res.status(400).json({ error: `Enter a valid ${key === 'appStoreUrl' ? 'App Store' : 'Google Play'} URL.` });
  }
  if (section === 'payment-options') for (const key of allowed[section]) if (key in clean && typeof clean[key] !== 'boolean') return res.status(400).json({ error: 'Payment options must be enabled or disabled.' });
  if (section === 'invoice') {
    for (const key of ['termsUrl','businessIdentityNumber','supplierState','supplierStateCode']) if (key in clean) clean[key] = z.string().trim().max(500).parse(clean[key]);
    if ('termsUrl' in clean && clean.termsUrl && z.string().url().safeParse(clean.termsUrl).success === false) return res.status(400).json({ error: 'Terms and conditions must be a valid URL.' });
    if ('businessIdentityType' in clean && !['GSTIN','BIN','MUSAK'].includes(String(clean.businessIdentityType))) return res.status(400).json({ error: 'Choose a supported business identity type.' });
    if ('businessIdentityType' in clean && clean.businessIdentityType === 'GSTIN' && clean.businessIdentityNumber && !/^[0-9A-Z]{15}$/i.test(String(clean.businessIdentityNumber))) return res.status(400).json({ error: 'GSTIN must contain 15 letters or digits.' });
    if ('supplierStateCode' in clean && clean.supplierStateCode && !/^\d{2}$/.test(String(clean.supplierStateCode))) return res.status(400).json({ error: 'Supplier state code must contain two digits.' });
    if ('invoiceLogo' in clean && clean.invoiceLogo !== '' && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(clean.invoiceLogo))) return res.status(400).json({ error: 'Choose a PNG, JPG or WebP invoice logo.' });
    if (String(clean.invoiceLogo ?? '').length > 300_000) return res.status(413).json({ error: 'Invoice logo must be 220 KB or smaller.' });
  }
  const [row] = await query(
    `INSERT INTO business_settings (id,${column}) VALUES ('default',$1)
     ON CONFLICT (id) DO UPDATE SET ${column}=COALESCE(business_settings.${column},'{}'::jsonb) || EXCLUDED.${column},updated_at=now()
     RETURNING general,payment_options,invoice,updated_at`, [JSON.stringify(clean)]);
  res.json({ section, updatedAt: row.updated_at });
}));

r.post('/reminders/run', wrap(async (_req, res) => res.json(await runRentReminders())));

list('/reminders', `
  SELECT r.id, u.full_name AS tenant, p.for_label, p.amount, r.kind, r.status, r.error, r.sent_at
    FROM payment_reminders r JOIN payments p ON p.id=r.payment_id LEFT JOIN users u ON u.id=p.tenant_id
   ORDER BY r.sent_at DESC LIMIT 200`);

r.get('/payment-gateway/razorpay', wrap(async (_req, res) => {
  const [settings] = await query('SELECT enabled, mode, title, api_key_encrypted, api_secret_encrypted, logo_data_url, updated_at FROM payment_gateway_settings WHERE id=$1', ['razorpay']);
  res.json(publicPaymentSettings(settings));
}));

r.put('/payment-gateway/razorpay', wrap(async (req, res) => {
  const d = z.object({
    enabled: z.boolean(), mode: z.enum(['test', 'live']), title: z.string().trim().min(2).max(80),
    apiKey: z.string().max(200).optional().default(''), apiSecret: z.string().max(300).optional().default(''),
    logoDataUrl: z.string().max(750_000).optional().default(''), removeLogo: z.boolean().optional().default(false),
  }).parse(req.body);
  if (d.logoDataUrl && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.logoDataUrl)) return res.status(400).json({ error: 'Choose a PNG, JPG or WebP logo image.' });
  const [existing] = await query('SELECT api_key_encrypted, api_secret_encrypted, logo_data_url FROM payment_gateway_settings WHERE id=$1', ['razorpay']);
  let apiKeyEncrypted = existing?.api_key_encrypted ?? null;
  let apiSecretEncrypted = existing?.api_secret_encrypted ?? null;
  try {
    if (d.apiKey) apiKeyEncrypted = encryptPaymentSecret(d.apiKey);
    if (d.apiSecret) apiSecretEncrypted = encryptPaymentSecret(d.apiSecret);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
  if (d.enabled && (!apiKeyEncrypted || !apiSecretEncrypted)) return res.status(400).json({ error: 'Enter both the Razorpay API key and API secret before enabling the gateway.' });
  const logoDataUrl = d.removeLogo ? null : d.logoDataUrl || existing?.logo_data_url || null;
  const [saved] = await query(
    `INSERT INTO payment_gateway_settings (id,enabled,mode,title,api_key_encrypted,api_secret_encrypted,logo_data_url,updated_at)
     VALUES ('razorpay',$1,$2,$3,$4,$5,$6,now())
     ON CONFLICT (id) DO UPDATE SET enabled=EXCLUDED.enabled,mode=EXCLUDED.mode,title=EXCLUDED.title,
       api_key_encrypted=EXCLUDED.api_key_encrypted,api_secret_encrypted=EXCLUDED.api_secret_encrypted,
       logo_data_url=EXCLUDED.logo_data_url,updated_at=now()
     RETURNING enabled,mode,title,api_key_encrypted,api_secret_encrypted,logo_data_url,updated_at`,
    [d.enabled, d.mode, d.title, apiKeyEncrypted, apiSecretEncrypted, logoDataUrl]);
  res.json(publicPaymentSettings(saved));
}));

r.get('/dashboard', wrap(async (_req, res) => {
  const [u] = await query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE role='landlord')::int AS landlords,
            COUNT(*) FILTER (WHERE role='landlord' AND created_at >= date_trunc('month',CURRENT_DATE))::int AS new_landlords,
            COUNT(*) FILTER (WHERE created_at >= date_trunc('month',CURRENT_DATE))::int AS new_users
       FROM users WHERE role <> 'owner'`);
  const chart = await query(
    `SELECT to_char(m,'Mon') AS label, COALESCE(SUM(pr.amount),0)::int AS value
       FROM generate_series(date_trunc('month',CURRENT_DATE) - interval '5 months', date_trunc('month',CURRENT_DATE), interval '1 month') m
       LEFT JOIN platform_revenue pr ON pr.month = m GROUP BY m ORDER BY m`);
  const [pending] = await query(
    `SELECT (SELECT COUNT(*) FROM pending_changes WHERE status='pending')::int
          + (SELECT COUNT(*) FROM refunds WHERE status='pending')::int
          + (SELECT COUNT(*) FROM users WHERE role='landlord' AND onboarding='pending')::int AS n`);
  const queue = await query(
    `(SELECT pc.id, 'pending-changes' AS kind, pc.request AS title, u.full_name AS by_name, pc.created_at,
             json_build_object('Type', pc.type, 'Request', pc.request, 'Submitted by', u.full_name, 'Submitted', pc.created_at) AS details
        FROM pending_changes pc JOIN users u ON u.id=pc.requested_by WHERE pc.status='pending')
     UNION ALL
     (SELECT rf.id, 'refunds', 'Refund ' || rf.ref_no, u.full_name, now(),
             json_build_object('Request', rf.ref_no, 'User', u.full_name, 'Amount', rf.amount, 'Reason', rf.reason) AS details
        FROM refunds rf JOIN users u ON u.id=rf.user_id WHERE rf.status='pending')
     UNION ALL
     (SELECT u.id, 'landlords', 'Landlord onboarding', u.full_name, u.created_at,
             json_build_object('Landlord', u.full_name, 'Email', u.email, 'Phone', u.phone, 'City', u.city,
                               'Onboarding status', u.onboarding, 'Registered', u.created_at) AS details
        FROM users u WHERE u.role='landlord' AND u.onboarding='pending')
     ORDER BY created_at DESC LIMIT 5`);
  res.json({
    totalUsers: u.total, usersGrowth: u.total ? Number(((u.new_users / u.total) * 100).toFixed(1)) : 0,
    landlords: u.landlords, newLandlords: u.new_landlords,
    revenue: chart.at(-1)?.value ?? 0, revenueGrowth:
      chart.length > 1 && chart.at(-2)!.value ? Math.round(((chart.at(-1)!.value - chart.at(-2)!.value) / chart.at(-2)!.value) * 100) : 0,
    pendingApprovals: pending.n, chart, queue,
  });
}));

r.get('/website-analytics', wrap(async (_req, res) => {
  const [totals] = await query(`
    SELECT COUNT(*)::int AS total_views,
           COUNT(DISTINCT visitor_hash)::int AS unique_browsers,
           COUNT(*) FILTER (WHERE visited_at >= CURRENT_DATE)::int AS today_views,
           COUNT(DISTINCT visitor_hash) FILTER (WHERE visited_at >= CURRENT_DATE)::int AS today_browsers
      FROM website_visits`);
  const chart = await query(`
    SELECT to_char(days.day::date,'Dy') AS label, days.day::date AS date,
           COUNT(v.id)::int AS views,
           COUNT(DISTINCT v.visitor_hash)::int AS visitors
      FROM generate_series(CURRENT_DATE - interval '6 days', CURRENT_DATE, interval '1 day') AS days(day)
      LEFT JOIN website_visits v ON v.visited_at >= days.day AND v.visited_at < days.day + interval '1 day'
     GROUP BY days.day ORDER BY days.day`);
  const pages = await query(`
    SELECT page_path, COUNT(*)::int AS views
      FROM website_visits
     WHERE visited_at >= CURRENT_DATE - interval '30 days'
     GROUP BY page_path ORDER BY views DESC, page_path LIMIT 5`);
  res.json({ totalViews: totals.total_views, uniqueBrowsers: totals.unique_browsers,
    todayViews: totals.today_views, todayBrowsers: totals.today_browsers, chart, pages });
}));

list('/users', `SELECT u.id, u.full_name AS name, u.email, u.phone, u.role, u.city, u.property_type,
                      u.created_at AS joined, u.email_verified, u.phone_verified, u.verification, u.status, u.onboarding,
                      (SELECT COUNT(*)::int FROM tenant_documents td WHERE td.tenant_id=u.id)
                        + (SELECT COUNT(*)::int FROM profile_documents pd WHERE pd.user_id=u.id)
                        + (SELECT COUNT(*)::int FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')) AS documents,
                      COALESCE((SELECT json_agg(json_build_object(
                        'id',td.id,'name',td.name,'document_type',td.document_type,'mime_type',td.mime_type,
                        'url',td.data_url,'created_at',td.created_at,'uploaded_by_role','tenant') ORDER BY td.created_at DESC)
                        FROM tenant_documents td WHERE td.tenant_id=u.id),'[]'::json) AS tenant_documents,
                      COALESCE((SELECT json_agg(json_build_object(
                        'id',pd.id,'name',pd.name,'document_type',pd.document_type,'mime_type',pd.mime_type,
                        'url',pd.data_url,'created_at',pd.created_at,'uploaded_by_role',u.role) ORDER BY pd.created_at DESC)
                        FROM profile_documents pd WHERE pd.user_id=u.id),'[]'::json) AS profile_documents,
                      COALESCE((SELECT json_agg(json_build_object(
                        'id',up.id,'name',up.original_name,'document_type',up.purpose,'mime_type',up.mime_type,
                        'url','/api/uploads/' || up.id,'created_at',up.created_at,'uploaded_by_role',u.role) ORDER BY up.created_at DESC)
                        FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')),'[]'::json) AS uploaded_files
                 FROM users u WHERE u.role <> 'owner' AND u.status='active' ORDER BY u.created_at DESC LIMIT 200`);

r.post('/users', wrap(async (req, res) => {
  const d = z.object({
    fullName: z.string().trim().min(2),
    email: z.string().trim().email(),
    phone: z.string().regex(/^\d{10}$/),
    role: z.enum(['tenant', 'landlord']),
    password: z.string().min(8),
    city: z.string().trim().optional(),
  }).parse(req.body);
  const [existing] = await query('SELECT id FROM users WHERE email=lower($1) OR phone=$2 LIMIT 1', [d.email, d.phone]);
  if (existing) return res.status(409).json({ error: 'That email or phone number is already registered.' });
  const passwordHash = await bcrypt.hash(d.password, 10);
  const [user] = await query(
    `INSERT INTO users (role, full_name, email, phone, email_verified, phone_verified, password_hash, city, onboarding)
     VALUES ($1, $2, lower($3), $4, true, true, $5, NULLIF($6,''), 'approved')
     RETURNING id, full_name AS name, email, phone, role, city, property_type, created_at AS joined,
               email_verified, phone_verified, verification, status, onboarding`,
    [d.role, d.fullName, d.email, d.phone, passwordHash, d.city ?? '']);
  res.status(201).json(user);
}));

list('/landlords', `
  SELECT u.id, u.full_name AS landlord, u.email, u.phone, u.city, u.created_at AS joined,
         u.status, COUNT(DISTINCT p.id)::int AS properties, COALESCE(s.plan,'None') AS plan, u.onboarding,
         (SELECT COUNT(*)::int FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie'))
           + (SELECT COUNT(*)::int FROM profile_documents pd WHERE pd.user_id=u.id) AS documents,
         COALESCE((SELECT json_agg(json_build_object(
           'id',up.id,'name',up.original_name,'document_type',up.purpose,'mime_type',up.mime_type,
           'url','/api/uploads/' || up.id,'created_at',up.created_at,'uploaded_by_role',u.role) ORDER BY up.created_at DESC)
           FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')),'[]'::json) AS uploaded_files,
         COALESCE((SELECT json_agg(json_build_object(
           'id',pd.id,'name',pd.name,'document_type',pd.document_type,'mime_type',pd.mime_type,
           'url',pd.data_url,'created_at',pd.created_at,'uploaded_by_role',u.role) ORDER BY pd.created_at DESC)
           FROM profile_documents pd WHERE pd.user_id=u.id),'[]'::json) AS profile_documents
    FROM users u LEFT JOIN properties p ON p.landlord_id=u.id LEFT JOIN subscriptions s ON s.landlord_id=u.id
   WHERE u.role='landlord' AND u.status='active' GROUP BY u.id, s.plan ORDER BY u.created_at DESC`);

list('/subscriptions', `
  SELECT s.id, u.full_name AS landlord, u.email, u.phone, s.plan, s.renews_on,
         s.auto_pay, s.active
    FROM subscriptions s JOIN users u ON u.id=s.landlord_id
   WHERE u.role='landlord' ORDER BY s.renews_on DESC, u.full_name`);

list('/landlord-properties', `
  SELECT p.id, p.name, p.type, p.city, p.address, p.pincode, p.years_old,
         COALESCE(p.contact_email,u.email) AS contact_email, COALESCE(p.contact_phone,u.phone) AS contact_phone, p.social_link, p.gate_open, p.gate_close,
         p.food_menu_data, p.food_menu_name, p.logo_data, p.images, p.facilities, p.amenities, p.description,
         p.base_rent, p.promotion_type, p.promotion_value, p.promotion_expires_on,
         p.rating, p.is_live AS live,
         CASE WHEN p.is_live THEN 'Live' ELSE 'Draft' END AS status,
         p.created_at, u.full_name AS landlord, u.email AS landlord_email, u.phone AS landlord_phone, u.city AS landlord_city,
         COUNT(un.id)::int AS unit_count,
         COALESCE(json_agg(json_build_object(
           'id', un.id, 'label', un.label, 'rent', un.rent, 'status', un.status,
           'availability_status', CASE WHEN un.status='occupied' THEN 'Occupied' WHEN un.status='blocked' THEN 'Blocked' WHEN un.status='notice' THEN 'Notice period' WHEN b.status='pending' THEN 'Request pending' WHEN b.status='approved' THEN 'Booked' ELSE un.status END,
           'unavailable_reason', CASE WHEN un.status='occupied' THEN 'Occupied by tenant' WHEN un.status='blocked' THEN 'Blocked by landlord' WHEN un.status='notice' THEN 'Tenant has given notice' WHEN b.status='pending' THEN 'Booking request pending' WHEN b.status='approved' THEN 'Booking approved' ELSE 'Available for booking' END,
           'booking_status', b.status, 'booking_guest', b.guest_name, 'booking_move_in', b.move_in,
           'floor', un.floor, 'room_type', un.room_type, 'bed_statuses', un.bed_statuses
         ) ORDER BY un.label) FILTER (WHERE un.id IS NOT NULL), '[]'::json) AS units
    FROM properties p JOIN users u ON u.id=p.landlord_id
    LEFT JOIN units un ON un.property_id=p.id
    LEFT JOIN LATERAL (SELECT status, guest_name, move_in FROM bookings WHERE unit_id=un.id AND status IN ('pending','approved') ORDER BY move_in LIMIT 1) b ON true
   WHERE u.role='landlord'
   GROUP BY p.id, u.id ORDER BY p.created_at DESC`);

r.post('/landlords/:id/approve', wrap(async (req, res) => {
  const [row] = await query(`UPDATE users SET onboarding='approved' WHERE id=$1 AND role='landlord' AND onboarding='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending landlord not found.' });
}));

r.post('/landlords/:id/cancel', wrap(async (req, res) => {
  const [row] = await query(`UPDATE users SET onboarding='rejected' WHERE id=$1 AND role='landlord' AND onboarding='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending landlord not found.' });
}));

list('/pending-changes', `
  SELECT pc.id, pc.request, u.full_name AS by_name, u.email AS by_email, u.phone AS by_phone, pc.type, pc.created_at AS submitted
    FROM pending_changes pc JOIN users u ON u.id=pc.requested_by WHERE pc.status='pending' ORDER BY pc.created_at DESC`);

r.post('/pending-changes/:id/approve', wrap(async (req, res) => {
  const [row] = await query(`UPDATE pending_changes SET status='approved' WHERE id=$1 AND status='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending change not found.' });
}));

r.post('/pending-changes/:id/cancel', wrap(async (req, res) => {
  const [row] = await query(`UPDATE pending_changes SET status='rejected' WHERE id=$1 AND status='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending change not found.' });
}));

list('/portfolio', `
  SELECT p.id, p.name AS property, p.type, COUNT(u.id)::int AS units,
         COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE u.status='occupied')/NULLIF(COUNT(u.id),0)),0)::int AS occupancy,
         COALESCE(SUM(u.rent) FILTER (WHERE u.status='occupied'),0)::int AS revenue
    FROM properties p LEFT JOIN units u ON u.property_id=p.id GROUP BY p.id ORDER BY p.name`);

list('/revenue', `
  SELECT source AS id, source,
         COALESCE(SUM(amount) FILTER (WHERE month = date_trunc('month',CURRENT_DATE)),0)::int AS this_month,
         COALESCE(SUM(amount) FILTER (WHERE month = date_trunc('month',CURRENT_DATE) - interval '1 month'),0)::int AS last_month,
         COALESCE(ROUND(100.0*(SUM(amount) FILTER (WHERE month = date_trunc('month',CURRENT_DATE))
           - SUM(amount) FILTER (WHERE month = date_trunc('month',CURRENT_DATE) - interval '1 month'))
           / NULLIF(SUM(amount) FILTER (WHERE month = date_trunc('month',CURRENT_DATE) - interval '1 month'),0)),0)::int AS growth
    FROM platform_revenue GROUP BY source ORDER BY source`);

list('/payments', `SELECT id, txn_id, gateway, amount, to_char(created_at,'HH24:MI') AS time, status FROM payments WHERE txn_id IS NOT NULL ORDER BY created_at DESC LIMIT 100`);

list('/refunds', `
  SELECT rf.id, rf.ref_no AS request, u.full_name AS "user", rf.amount, rf.reason
    FROM refunds rf JOIN users u ON u.id=rf.user_id WHERE rf.status='pending' ORDER BY rf.ref_no`);

r.post('/refunds/:id/approve', wrap(async (req, res) => {
  const [row] = await query(`UPDATE refunds SET status='approved' WHERE id=$1 AND status='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending refund not found.' });
}));

r.post('/refunds/:id/cancel', wrap(async (req, res) => {
  const [row] = await query(`UPDATE refunds SET status='rejected' WHERE id=$1 AND status='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending refund not found.' });
}));

list('/issues', `SELECT i.id,i.title AS issue,i.description,tenant.full_name AS tenant,landlord.full_name AS landlord,i.priority,i.created_at AS raised,i.status,i.resolution_note,i.estimated_resolution_days FROM issues i JOIN users tenant ON tenant.id=i.tenant_id JOIN users landlord ON landlord.id=i.landlord_id ORDER BY i.created_at DESC`);

list('/coupons', `SELECT id, code, offer, description, is_active AS active, discount_type, discount_value,
                         minimum_purchase_amount, used, usage_limit, per_user_limit, expires_on AS expires,
                         CASE WHEN NOT is_active THEN 'locked' WHEN expires_on < CURRENT_DATE THEN 'expired' WHEN usage_limit > 0 AND used >= usage_limit THEN 'used up' ELSE 'unlocked' END AS status
                    FROM coupons ORDER BY expires_on DESC NULLS LAST`);

r.post('/coupons', wrap(async (req, res) => {
  const d = z.object({
    code: z.string().trim().min(3).max(32), description: z.string().trim().max(240).optional().default(''), offer: z.string().trim().optional(),
    discountType: z.enum(['percentage', 'fixed']), discountValue: z.number().int().min(1),
    minimumPurchaseAmount: z.number().int().min(0).default(0), usageLimit: z.number().int().min(0).default(0), perUserLimit: z.number().int().min(0).default(1),
    expiresOn: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal('')]).optional().default(''),
  }).refine((value) => value.discountType !== 'percentage' || value.discountValue <= 100, { message: 'Percentage discount cannot exceed 100%.', path: ['discountValue'] }).parse(req.body);
  const [existingCoupon] = await query('SELECT id FROM coupons WHERE code=upper($1)', [d.code]);
  if (existingCoupon) return res.status(409).json({ error: 'That coupon code already exists.' });
  const [c] = await query(
    `INSERT INTO coupons (code, offer, description, is_active, discount_type, discount_value, minimum_purchase_amount, usage_limit, per_user_limit, expires_on)
     VALUES (upper($1),$2,$3,false,$4,$5,$6,$7,$8,NULLIF($9,'')::date) RETURNING *`,
    [d.code, d.offer?.trim() || d.description || 'Coupon discount', d.description, d.discountType, d.discountValue, d.minimumPurchaseAmount, d.usageLimit, d.perUserLimit, d.expiresOn]);
  res.status(201).json(c);
}));

list('/invoices', `
  SELECT i.id, i.invoice_no AS invoice, u.full_name AS landlord, u.email, u.phone, i.amount, i.gst_pct,
         i.issued_on AS date, i.status, i.supplier_name, i.supplier_address, i.supplier_gstin,
         i.supplier_state, i.supplier_state_code, i.recipient_address, i.recipient_gstin,
         bs.invoice->>'invoiceLogo' AS invoice_logo, bs.invoice->>'termsUrl' AS terms_url,
         i.recipient_state, i.recipient_state_code, i.service_description, i.sac_code
    FROM invoices i JOIN users u ON u.id=i.landlord_id LEFT JOIN business_settings bs ON bs.id='default' ORDER BY i.issued_on DESC`);

r.post('/invoices', wrap(async (req, res) => {
  const d = z.object({
    landlordId: z.string().uuid(), amount: z.number().int().positive(), gstPct: z.number().int().min(0).max(100),
    recipientAddress: z.string().trim().min(5), recipientGstin: z.string().trim().optional().default(''),
    recipientState: z.string().trim().min(2), recipientStateCode: z.string().regex(/^\d{2}$/),
    serviceDescription: z.string().trim().min(3), sacCode: z.string().trim().min(1),
  }).parse(req.body);
  const [businessRow] = await query("SELECT general,invoice FROM business_settings WHERE id='default'");
  const general = typeof businessRow?.general === 'string' ? JSON.parse(businessRow.general) : businessRow?.general ?? {};
  const invoiceSettings = typeof businessRow?.invoice === 'string' ? JSON.parse(businessRow.invoice) : businessRow?.invoice ?? {};
  const supplierName = general.companyName || config.gstSupplierName;
  const supplierAddress = general.companyAddress || config.gstSupplierAddress;
  const supplierGstin = invoiceSettings.businessIdentityType === 'GSTIN' && invoiceSettings.businessIdentityNumber ? invoiceSettings.businessIdentityNumber : config.gstSupplierGstin;
  const supplierState = invoiceSettings.supplierState || config.gstSupplierState;
  const supplierStateCode = invoiceSettings.supplierStateCode || config.gstSupplierStateCode;
  if (!supplierName || !supplierAddress || !supplierGstin || !supplierState || !/^\d{2}$/.test(supplierStateCode)) {
    return res.status(400).json({ error: 'Configure the supplier name, address, GSTIN, state and state code in the backend GST settings before generating invoices.' });
  }
  if (!/^[0-9A-Z]{15}$/.test(supplierGstin.toUpperCase()) || !supplierGstin.toUpperCase().startsWith(supplierStateCode)) return res.status(400).json({ error: 'Check the configured supplier GSTIN and state code before generating invoices.' });
  if (d.recipientGstin && !/^[0-9A-Z]{15}$/.test(d.recipientGstin.toUpperCase())) return res.status(400).json({ error: 'Recipient GSTIN must contain 15 letters or digits.' });
  if (d.recipientGstin && !d.recipientGstin.toUpperCase().startsWith(d.recipientStateCode)) return res.status(400).json({ error: 'The recipient GSTIN prefix must match the place of supply state code.' });
  const [invoiceNo] = await query(`SELECT 'RT-' || to_char(CURRENT_DATE,'YYYY') || '-' || lpad(nextval('invoice_serial_seq')::text,6,'0') AS value`);
  const [invoice] = await query(
    `INSERT INTO invoices (invoice_no,landlord_id,amount,gst_pct,issued_on,status,supplier_name,supplier_address,supplier_gstin,supplier_state,supplier_state_code,recipient_address,recipient_gstin,recipient_state,recipient_state_code,service_description,sac_code)
     SELECT $1,u.id,$3,$4,CURRENT_DATE,'pending',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15
       FROM users u WHERE u.id=$2 AND u.role='landlord'
     RETURNING id, invoice_no AS invoice`,
    [invoiceNo.value, d.landlordId, d.amount, d.gstPct, supplierName, supplierAddress, supplierGstin.toUpperCase(),
      supplierState, supplierStateCode, d.recipientAddress, d.recipientGstin.toUpperCase(), d.recipientState,
      d.recipientStateCode, d.serviceDescription, d.sacCode]);
  if (!invoice) return res.status(404).json({ error: 'Landlord not found.' });
  res.status(201).json(invoice);
}));

list('/blogs', `SELECT id, title, author, body, published_on AS published, status, locked FROM blogs ORDER BY COALESCE(published_on, CURRENT_DATE) DESC`);

r.post('/blogs', wrap(async (req, res) => {
  const d = z.object({ title: z.string().min(3), author: z.string().trim().min(2).default('Team'), body: z.string().optional(), publish: z.boolean().default(false) }).parse(req.body);
  const [b] = await query(
    `INSERT INTO blogs (title, author, body, status, published_on, locked) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [d.title, d.author, d.body ?? null, d.publish ? 'published' : 'draft', d.publish ? new Date() : null, d.publish]);
  res.status(201).json(b);
}));

list('/chats', `
  SELECT sc.id, u.full_name AS "user", sc.last_message, sc.updated_at AS time, sc.status
    FROM support_chats sc JOIN users u ON u.id=sc.user_id ORDER BY sc.updated_at DESC`);

r.patch('/coupons/:id/access', wrap(async (req, res) => {
  const { action } = z.object({ action: z.enum(['lock', 'unlock']) }).parse(req.body);
  const [coupon] = await query(
    'UPDATE coupons SET is_active=$1 WHERE id=$2 RETURNING id,code,is_active AS active',
    [action === 'unlock', req.params.id],
  );
  if (!coupon) return res.status(404).json({ error: 'Coupon not found.' });
  res.json(coupon);
}));

const EDITABLE_FIELDS: Record<string, { table: string; fields: Record<string, string>; where?: string }> = {
  users: { table: 'users', fields: { name: 'full_name', email: 'email', phone: 'phone', city: 'city', verification: 'verification', status: 'status' }, where: "role IN ('tenant','landlord')" },
  landlords: { table: 'users', fields: { landlord: 'full_name', email: 'email', phone: 'phone', city: 'city', onboarding: 'onboarding', status: 'status' }, where: "role='landlord'" },
  'pending-changes': { table: 'pending_changes', fields: { request: 'request', type: 'type' }, where: "status='pending'" },
  portfolio: { table: 'properties', fields: { property: 'name', type: 'type' } },
  'landlord-properties': { table: 'properties', fields: { name: 'name', type: 'type', city: 'city', address: 'address', pincode: 'pincode', years_old: 'years_old', contact_email: 'contact_email', contact_phone: 'contact_phone', social_link: 'social_link', gate_open: 'gate_open', gate_close: 'gate_close', facilities: 'facilities', amenities: 'amenities', description: 'description', base_rent: 'base_rent', promotion_type: 'promotion_type', promotion_value: 'promotion_value', promotion_expires_on: 'promotion_expires_on', live: 'is_live' } },
  payments: { table: 'payments', fields: { gateway: 'gateway', amount: 'amount', status: 'status' } },
  refunds: { table: 'refunds', fields: { amount: 'amount', reason: 'reason' }, where: "status='pending'" },
  coupons: { table: 'coupons', fields: { code: 'code', offer: 'offer', description: 'description', active: 'is_active', discount_type: 'discount_type', discount_value: 'discount_value', minimum_purchase_amount: 'minimum_purchase_amount', usage_limit: 'usage_limit', per_user_limit: 'per_user_limit', expires: 'expires_on' } },
  subscriptions: { table: 'subscriptions', fields: { plan: 'plan', renews_on: 'renews_on', auto_pay: 'auto_pay', active: 'active' } },
  invoices: { table: 'invoices', fields: { invoice: 'invoice_no', amount: 'amount', date: 'issued_on', status: 'status' } },
  blogs: { table: 'blogs', fields: { title: 'title', author: 'author', body: 'body', published: 'published_on', status: 'status', locked: 'locked' } },
  chats: { table: 'support_chats', fields: { last_message: 'last_message', status: 'status' } },
};

r.patch('/:resource/:id', wrap(async (req, res) => {
  const { resource, id } = req.params;
  const input = z.record(z.unknown()).parse(req.body);
  if (resource === 'coupons') {
    if (input.discount_type === 'percentage' && input.discount_value !== undefined && Number(input.discount_value) > 100) return res.status(400).json({ error: 'Percentage discount cannot exceed 100%.' });
    if (input.discount_value !== undefined && z.coerce.number().int().min(1).safeParse(input.discount_value).success === false) return res.status(400).json({ error: 'Discount value must be a positive whole number.' });
    if (input.usage_limit !== undefined && z.coerce.number().int().min(0).safeParse(input.usage_limit).success === false) return res.status(400).json({ error: 'Usage limit must be zero (unlimited) or a positive whole number.' });
    if (input.usage_limit !== undefined && Number(input.usage_limit) > 0) {
      const [coupon] = await query('SELECT used FROM coupons WHERE id=$1', [id]);
      if (!coupon) return res.status(404).json({ error: 'Coupon not found.' });
      if (Number(input.usage_limit) < Number(coupon.used)) return res.status(400).json({ error: 'Usage limit cannot be lower than coupons already used.' });
    }
  }
  if (resource === 'landlord-properties') {
    if (input.promotion_type !== undefined && !['percentage', 'fixed'].includes(String(input.promotion_type))) return res.status(400).json({ error: 'Promotion type must be percentage or fixed amount.' });
    if (input.promotion_value !== undefined && z.coerce.number().int().min(0).safeParse(input.promotion_value).success === false) return res.status(400).json({ error: 'Promotion value must be a non-negative whole number.' });
    if (input.promotion_type === 'percentage' && input.promotion_value !== undefined && Number(input.promotion_value) > 100) return res.status(400).json({ error: 'Percentage promotion cannot exceed 100%.' });
    if (input.base_rent !== undefined && z.coerce.number().int().positive().safeParse(input.base_rent).success === false) return res.status(400).json({ error: 'Monthly rent must be a positive whole number.' });
    if (input.years_old !== undefined && z.coerce.number().int().min(0).max(150).safeParse(input.years_old).success === false) return res.status(400).json({ error: 'Property age must be between 0 and 150 years.' });
    if (input.contact_email !== undefined && z.string().email().safeParse(input.contact_email).success === false) return res.status(400).json({ error: 'Enter a valid property contact email.' });
    if (input.contact_phone !== undefined && z.string().regex(/^\d{10}$/).safeParse(input.contact_phone).success === false) return res.status(400).json({ error: 'Enter a valid 10 digit contact number.' });
    if (input.social_link !== undefined && input.social_link !== '' && z.string().url().safeParse(input.social_link).success === false) return res.status(400).json({ error: 'Enter a valid social media URL.' });
    if (input.pincode !== undefined && input.pincode !== '' && z.string().regex(/^\d{6}$/).safeParse(input.pincode).success === false) return res.status(400).json({ error: 'Pincode must be 6 digits.' });
    for (const key of ['amenities','facilities']) if (input[key] !== undefined && !Array.isArray(input[key])) return res.status(400).json({ error: `${key} must be a list.` });
  }
  if (resource === 'revenue') {
    if (input.this_month !== undefined) await query(
      `INSERT INTO platform_revenue (source,month,amount) VALUES ($1,date_trunc('month',CURRENT_DATE)::date,$2)
       ON CONFLICT (source,month) DO UPDATE SET amount=EXCLUDED.amount`, [id, z.coerce.number().int().nonnegative().parse(input.this_month)]);
    if (input.last_month !== undefined) await query(
      `INSERT INTO platform_revenue (source,month,amount) VALUES ($1,(date_trunc('month',CURRENT_DATE)-interval '1 month')::date,$2)
       ON CONFLICT (source,month) DO UPDATE SET amount=EXCLUDED.amount`, [id, z.coerce.number().int().nonnegative().parse(input.last_month)]);
    return res.json({ ok: true });
  }
  const spec = EDITABLE_FIELDS[resource];
  if (!spec) return res.status(404).json({ error: 'This record type cannot be edited.' });
  if (resource === 'blogs') {
    const [post] = await query('SELECT locked FROM blogs WHERE id=$1', [id]);
    if (!post) return res.status(404).json({ error: 'Blog post not found.' });
    if (post.locked && (input.locked !== false || Object.keys(input).some((key) => key !== 'locked'))) {
      return res.status(409).json({ error: 'Unlock the blog post before editing it.' });
    }
  }
  const updates = Object.entries(input).filter(([key]) => spec.fields[key]);
  if (resource === 'coupons' && input.per_user_limit !== undefined && z.coerce.number().int().min(0).safeParse(input.per_user_limit).success === false) return res.status(400).json({ error: 'Per-user limit must be zero (unlimited) or a positive whole number.' });
  if (resource === 'coupons' && input.minimum_purchase_amount !== undefined && z.coerce.number().int().min(0).safeParse(input.minimum_purchase_amount).success === false) return res.status(400).json({ error: 'Minimum purchase amount must be a non-negative whole number.' });
  if (resource === 'coupons' && input.expires === null) input.expires = null;
  const values = updates.map(([key, value]) => key === 'code' ? String(value).toUpperCase() : value);
  const sets = updates.map(([key], index) => `${spec.fields[key]}=$${index + 1}`);
  const where = spec.where ? ` AND ${spec.where}` : '';
  if (resource === 'landlord-properties' && input.unit_rents !== undefined) {
    const unitRents = z.array(z.object({ id: z.string().uuid(), rent: z.coerce.number().int().positive() })).parse(input.unit_rents);
    if (new Set(unitRents.map((unit) => unit.id)).size !== unitRents.length) return res.status(400).json({ error: 'A room was included more than once.' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const property = await client.query('SELECT id FROM properties WHERE id=$1 FOR UPDATE', [id]);
      if (!property.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Property not found.' }); }
      if (updates.length) await client.query(`UPDATE properties SET ${sets.join(', ')} WHERE id=$${values.length + 1} RETURNING id`, [...values, id]);
      const ownUnits = await client.query('SELECT id FROM units WHERE property_id=$1 AND id=ANY($2::uuid[])', [id, unitRents.map((unit) => unit.id)]);
      if (ownUnits.rowCount !== unitRents.length) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'One or more rooms do not belong to this property.' }); }
      for (const unit of unitRents) await client.query('UPDATE units SET rent=$1 WHERE id=$2 AND property_id=$3', [unit.rent, unit.id, id]);
      await client.query('COMMIT');
      return res.json({ ok: true });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }
  if (!updates.length) return res.status(400).json({ error: 'No editable fields were provided.' });
  const rows = await query(`UPDATE ${spec.table} SET ${sets.join(', ')} WHERE id=$${values.length + 1}${where} RETURNING id`, [...values, id]);
  rows.length ? res.json({ ok: true }) : res.status(404).json({ error: 'Record not found or no longer editable.' });
}));

r.delete('/:resource/:id', wrap(async (req, res) => {
  const { resource, id } = req.params;
  let rows: any[];
  if (resource === 'users') rows = await query("UPDATE users SET status='inactive' WHERE id=$1 AND role IN ('tenant','landlord') RETURNING id", [id]);
  else if (resource === 'landlords') rows = await query("UPDATE users SET status='inactive' WHERE id=$1 AND role='landlord' RETURNING id", [id]);
  else if (resource === 'pending-changes') rows = await query("UPDATE pending_changes SET status='rejected' WHERE id=$1 AND status='pending' RETURNING id", [id]);
  else if (resource === 'refunds') rows = await query("UPDATE refunds SET status='rejected' WHERE id=$1 AND status='pending' RETURNING id", [id]);
  else if (resource === 'portfolio' || resource === 'landlord-properties') {
    try { rows = await query('DELETE FROM properties WHERE id=$1 RETURNING id', [id]); }
    catch (error: any) {
      if (error.code === '23503') return res.status(409).json({ error: 'This property is linked to bookings or tenancies and cannot be deleted.' });
      throw error;
    }
  } else if (resource === 'revenue') rows = await query('DELETE FROM platform_revenue WHERE source=$1 RETURNING id', [id]);
  else if (resource === 'payments') rows = await query('DELETE FROM payments WHERE id=$1 RETURNING id', [id]);
  else if (resource === 'coupons') rows = await query('DELETE FROM coupons WHERE id=$1 RETURNING id', [id]);
  else if (resource === 'subscriptions') rows = await query('UPDATE subscriptions SET active=false WHERE id=$1 RETURNING id', [id]);
  else if (resource === 'invoices') rows = await query('DELETE FROM invoices WHERE id=$1 RETURNING id', [id]);
  else if (resource === 'blogs') rows = await query('DELETE FROM blogs WHERE id=$1 RETURNING id', [id]);
  else if (resource === 'chats') rows = await query('DELETE FROM support_chats WHERE id=$1 RETURNING id', [id]);
  else return res.status(404).json({ error: 'This record type cannot be deleted.' });
  rows.length ? res.json({ ok: true }) : res.status(404).json({ error: 'Record not found.' });
}));

export default r;
