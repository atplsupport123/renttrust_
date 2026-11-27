import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';

const r = Router();
r.use(requireAuth, requireRole('tenant'));

const list = (path: string, sql: string) =>
  r.get(path, wrap(async (req, res) => res.json(await query(sql, [req.user!.id]))));

r.get('/dashboard', wrap(async (req, res) => {
  const id = req.user!.id;
  const [stay] = await query(
    `SELECT un.label AS room, p.name AS property, p.city, t.rent, t.auto_pay, t.id AS tenancy_id
       FROM tenancies t JOIN units un ON un.id=t.unit_id JOIN properties p ON p.id=t.property_id
      WHERE t.tenant_id=$1 AND t.status<>'ended' ORDER BY t.move_in DESC LIMIT 1`, [id]);
  const [user] = await query('SELECT trust_score FROM users WHERE id=$1', [id]);
  const history = await query(
    `SELECT status FROM payments WHERE tenant_id=$1 AND status IN ('paid','overdue') ORDER BY created_at DESC`, [id]);
  let streakMonths = 0;
  for (const h of history) { if (h.status !== 'paid') break; streakMonths++; }
  const [dues] = await query(`SELECT COALESCE(SUM(amount),0)::int AS dues FROM payments WHERE tenant_id=$1 AND status='overdue'`, [id]);
  const [open] = await query(`SELECT COUNT(*)::int AS n, MIN(title) AS title FROM issues WHERE tenant_id=$1 AND status<>'resolved'`, [id]);
  const timeline = await query(
    `SELECT for_label AS label, paid_on, mode, status FROM payments WHERE tenant_id=$1 ORDER BY created_at DESC LIMIT 3`, [id]);
  res.json({
    stay: stay ?? null, trustScore: user.trust_score, streakMonths,
    dues: dues.dues, openRequests: open.n, openRequestTitle: open.title, timeline,
  });
}));

r.patch('/auto-pay', wrap(async (req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  await query(`UPDATE tenancies SET auto_pay=$2 WHERE tenant_id=$1 AND status<>'ended'`, [req.user!.id, enabled]);
  res.json({ enabled });
}));

list('/rooms', `
  SELECT t.id, un.label AS room, p.name AS property, t.rent, t.agreement, t.move_in
    FROM tenancies t JOIN units un ON un.id=t.unit_id JOIN properties p ON p.id=t.property_id
   WHERE t.tenant_id=$1 ORDER BY t.move_in DESC`);

list('/saved', `
  SELECT p.id, p.name AS property, p.type, p.city, COALESCE(p.base_rent,0) AS rent
    FROM saved_properties s JOIN properties p ON p.id=s.property_id WHERE s.tenant_id=$1`);

r.post('/saved/:propertyId', wrap(async (req, res) => {
  await query('INSERT INTO saved_properties (tenant_id, property_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user!.id, req.params.propertyId]);
  res.status(201).json({ saved: true });
}));

list('/payments', `
  SELECT id, to_char(COALESCE(paid_on, created_at),'Mon YYYY') AS month, amount, mode, receipt_no AS receipt, status
    FROM payments WHERE tenant_id=$1 AND status IN ('paid','awaiting_approval') ORDER BY created_at DESC`);

// Tenant uploads a payment screenshot; landlord approves it in Payment approvals.
r.post('/payments', wrap(async (req, res) => {
  const d = z.object({ amount: z.number().int().positive(), mode: z.string(), screenshot: z.string().optional(), forLabel: z.string() }).parse(req.body);
  const [t] = await query(`SELECT id, landlord_id FROM tenancies WHERE tenant_id=$1 AND status<>'ended' LIMIT 1`, [req.user!.id]);
  if (!t) return res.status(400).json({ error: 'You do not have an active room yet.' });
  const [p] = await query(
    `INSERT INTO payments (tenancy_id, tenant_id, landlord_id, for_label, amount, mode, screenshot, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'awaiting_approval') RETURNING id`,
    [t.id, req.user!.id, t.landlord_id, d.forLabel, d.amount, d.mode, d.screenshot ?? null]);
  res.status(201).json(p);
}));

r.get('/trust-score', wrap(async (req, res) => {
  const id = req.user!.id;
  const [u] = await query('SELECT trust_score FROM users WHERE id=$1', [id]);
  const [pay] = await query(
    `SELECT COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE status='paid')/NULLIF(COUNT(*),0)),100)::int AS v
       FROM payments WHERE tenant_id=$1 AND status IN ('paid','overdue')`, [id]);
  const [kyc] = await query(`SELECT CASE WHEN verification='verified' THEN 100 ELSE 40 END AS v FROM users WHERE id=$1`, [id]);
  const [stay] = await query(
    `SELECT LEAST(100, COALESCE(EXTRACT(MONTH FROM age(CURRENT_DATE, MIN(move_in)))::int,0)*10 + 40) AS v FROM tenancies WHERE tenant_id=$1`, [id]);
  const [rev] = await query(`SELECT COALESCE(ROUND(AVG(rating)*20),0)::int AS v FROM reviews WHERE tenant_id=$1`, [id]);
  const score = u.trust_score;
  res.json({
    score, badge: score >= 85 ? 'Gold' : score >= 70 ? 'Silver' : 'Bronze',
    label: score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : 'Building',
    factors: [
      { name: 'Payment reliability', value: pay.v }, { name: 'Verification (KYC)', value: kyc.v },
      { name: 'Stay duration', value: stay.v }, { name: 'Landlord reviews', value: rev.v },
    ],
  });
}));

export default r;
