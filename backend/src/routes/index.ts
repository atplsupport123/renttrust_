import { Router } from 'express';
import { query } from '../db/pool';
import { wrap } from '../middleware/auth';
import { createHmac, timingSafeEqual } from 'crypto';
import { config } from '../config';
import auth from './auth.routes';
import landlord from './landlord.routes';
import tenant from './tenant.routes';
import owner from './owner.routes';
import staff from './staff.routes';
import messages from './messages.routes';
import oauth from './oauth.routes';
import uploads from './uploads.routes';
import payments from './payments.routes';
import kyc from './kyc.routes';

const api = Router();
api.post('/webhooks/wati', wrap(async (req, res) => {
  const expected = createHmac('sha256', config.jwtSecret).update('wati-webhook').digest();
  const supplied = Buffer.from(String(req.query.key ?? ''), 'hex');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(401).json({ error: 'Invalid WATI webhook key.' });
  const payload = req.body && typeof req.body === 'object' ? req.body : {};
  const eventType = String(payload.eventType ?? payload.event_type ?? payload.event ?? payload.type ?? 'unknown').slice(0,120);
  const eventRef = String(payload.id ?? payload.messageId ?? payload.message_id ?? '').slice(0,160) || null;
  await query('INSERT INTO wati_webhook_events(event_type,event_ref,payload) VALUES($1,$2,$3::jsonb)', [eventType,eventRef,JSON.stringify(payload)]);
  res.json({ ok: true });
}));
api.get('/health', (_req, res) => res.json({ ok: true }));
api.post('/public/visits', wrap(async (req, res) => {
  const visitorId = String(req.body?.visitorId ?? '');
  const pagePath = String(req.body?.pagePath ?? '');
  const allowedPages = new Set(['/', '/services', '/about', '/properties/detail', '/login/tenant', '/register/tenant', '/forgot-password/tenant']);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId) || !allowedPages.has(pagePath)) {
    return res.status(400).json({ error: 'Invalid website visit.' });
  }
  const visitorHash = createHmac('sha256', config.jwtSecret).update(visitorId).digest('hex');
  await query('INSERT INTO website_visits (visitor_hash,page_path) VALUES ($1,$2)', [visitorHash, pagePath]);
  res.status(204).end();
}));
api.get('/public/properties', wrap(async (_req, res) => {
  const properties = await query(`
    SELECT p.id, p.name, p.type, p.city, p.description, p.images[1] AS image, p.base_rent,
           p.rating,
           (COUNT(u.id))::int AS unit_count,
           (COUNT(u.id) FILTER (WHERE u.status='available'))::int AS available_units
      FROM properties p
      JOIN users owner ON owner.id=p.landlord_id
      LEFT JOIN units u ON u.property_id=p.id
     WHERE p.is_live=true AND owner.status='active' AND owner.onboarding='approved'
     GROUP BY p.id
    HAVING COUNT(u.id) FILTER (WHERE u.status='available') > 0
     ORDER BY p.created_at DESC
     LIMIT 12`);
  res.json(properties);
}));
api.get('/public/properties/:id', wrap(async (req, res) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {
    return res.status(404).json({ error: 'Property not found.' });
  }
  const [property] = await query(`
    SELECT p.id, p.name, p.type, p.city, p.description, p.images, p.base_rent,
           p.rating, p.years_old, p.amenities, p.facilities, p.gate_open, p.gate_close,
           (COUNT(u.id) FILTER (WHERE u.status='available'))::int AS available_units,
           COALESCE(MIN(u.rent) FILTER (WHERE u.status='available'), p.base_rent) AS base_rent,
           COALESCE(json_agg(json_build_object('type',COALESCE(u.room_type,'Room'),'rent',u.rent)
             ORDER BY u.rent) FILTER (WHERE u.id IS NOT NULL AND u.status='available'), '[]'::json) AS available_rooms
      FROM properties p
      JOIN users owner ON owner.id=p.landlord_id
      LEFT JOIN units u ON u.property_id=p.id
     WHERE p.id=$1 AND p.is_live=true AND owner.status='active' AND owner.onboarding='approved'
     GROUP BY p.id
    HAVING COUNT(u.id) FILTER (WHERE u.status='available') > 0`, [req.params.id]);
  if (!property) return res.status(404).json({ error: 'This property is no longer available.' });
  res.json(property);
}));
api.get('/business-settings/public', wrap(async (_req, res) => {
  const [row] = await query("SELECT general FROM business_settings WHERE id='default'");
  const raw = typeof row?.general === 'string' ? JSON.parse(row.general) : row?.general ?? {};
  const keys = ['companyName','copyrightText','primaryColor','backgroundColor','secondaryColor','headerLogo','footerLogo','favicon','loadingGif','appLogo'];
  const branding = Object.fromEntries(keys.map((key) => [key, raw[key] ?? null]));
  const contact = {
    companyName: String(raw.companyName || 'Renttrust'),
    email: String(raw.email || 'hello@renttrust.in'),
    phone: String(raw.phone || '+91 98765 43210'),
    address: String(raw.companyAddress || 'SCO 12, Sector 67, Mohali, Punjab 160062, India'),
  };
  res.json({ maintenanceMode: raw.maintenanceMode === true || raw.maintenanceMode === 'true', branding, contact });
}));
api.get('/overview', wrap(async (_req, res) => {
  const [totals] = await query(
    `SELECT COUNT(*) FILTER (WHERE is_live)::int AS live_properties,
            (SELECT COUNT(*)::int FROM units u JOIN properties p ON p.id=u.property_id WHERE p.is_live AND u.status='available') AS available_rooms
       FROM properties`);
  const chart = await query(
    `SELECT to_char(m,'Mon') AS label, COUNT(p.id)::int AS value
       FROM generate_series(date_trunc('month',CURRENT_DATE) - interval '5 months', date_trunc('month',CURRENT_DATE), interval '1 month') m
       LEFT JOIN properties p ON date_trunc('month',p.created_at)=m AND p.is_live
      GROUP BY m ORDER BY m`);
  res.json({ ...totals, chart });
}));
api.use('/auth', oauth);
api.use('/auth', auth);
api.use('/landlord', landlord);
api.use('/tenant', tenant);
api.use('/owner', owner);
api.use('/staff', staff);
api.use('/messages', messages);
api.use('/uploads', uploads);
api.use('/payments', payments);
api.use('/kyc', kyc);
export default api;
