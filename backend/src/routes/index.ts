import { Router } from 'express';
import { query } from '../db/pool';
import { wrap } from '../middleware/auth';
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
api.get('/health', (_req, res) => res.json({ ok: true }));
api.get('/business-settings/public', wrap(async (_req, res) => {
  const [row] = await query("SELECT general->>'maintenanceMode' AS maintenance_mode FROM business_settings WHERE id='default'");
  res.json({ maintenanceMode: row?.maintenance_mode === 'true' });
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
