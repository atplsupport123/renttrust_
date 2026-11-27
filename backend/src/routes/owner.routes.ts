import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';

const r = Router();
r.use(requireAuth, requireRole('owner'));

const list = (path: string, sql: string) =>
  r.get(path, wrap(async (_req, res) => res.json(await query(sql))));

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
    `(SELECT pc.id, 'pending-changes' AS kind, pc.request AS title, u.full_name AS by_name, pc.created_at
        FROM pending_changes pc JOIN users u ON u.id=pc.requested_by WHERE pc.status='pending')
     UNION ALL
     (SELECT rf.id, 'refunds', 'Refund ' || rf.ref_no, u.full_name, now() FROM refunds rf JOIN users u ON u.id=rf.user_id WHERE rf.status='pending')
     ORDER BY created_at DESC LIMIT 5`);
  res.json({
    totalUsers: u.total, usersGrowth: u.total ? Number(((u.new_users / u.total) * 100).toFixed(1)) : 0,
    landlords: u.landlords, newLandlords: u.new_landlords,
    revenue: chart.at(-1)?.value ?? 0, revenueGrowth:
      chart.length > 1 && chart.at(-2)!.value ? Math.round(((chart.at(-1)!.value - chart.at(-2)!.value) / chart.at(-2)!.value) * 100) : 0,
    pendingApprovals: pending.n, chart, queue,
  });
}));

list('/users', `SELECT id, full_name AS name, email, created_at AS joined, verification, status FROM users WHERE role <> 'owner' ORDER BY created_at DESC LIMIT 200`);

list('/landlords', `
  SELECT u.id, u.full_name AS landlord, COUNT(p.id)::int AS properties, COALESCE(s.plan,'None') AS plan, u.onboarding
    FROM users u LEFT JOIN properties p ON p.landlord_id=u.id LEFT JOIN subscriptions s ON s.landlord_id=u.id
   WHERE u.role='landlord' GROUP BY u.id, s.plan ORDER BY u.created_at DESC`);

r.post('/landlords/:id/approve', wrap(async (req, res) => {
  await query(`UPDATE users SET onboarding='approved' WHERE id=$1 AND role='landlord'`, [req.params.id]);
  res.json({ ok: true });
}));

list('/pending-changes', `
  SELECT pc.id, pc.request, u.full_name AS by_name, pc.type, pc.created_at AS submitted
    FROM pending_changes pc JOIN users u ON u.id=pc.requested_by WHERE pc.status='pending' ORDER BY pc.created_at DESC`);

r.post('/pending-changes/:id/approve', wrap(async (req, res) => {
  await query(`UPDATE pending_changes SET status='approved' WHERE id=$1`, [req.params.id]);
  res.json({ ok: true });
}));

list('/portfolio', `
  SELECT p.id, p.name AS property, p.type, COUNT(u.id)::int AS units,
         COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE u.status='occupied')/NULLIF(COUNT(u.id),0)),0)::int AS occupancy,
         COALESCE(SUM(u.rent) FILTER (WHERE u.status='occupied'),0)::int AS revenue
    FROM properties p LEFT JOIN units u ON u.property_id=p.id GROUP BY p.id ORDER BY p.name`);

list('/revenue', `
  SELECT source,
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
  await query(`UPDATE refunds SET status='approved' WHERE id=$1`, [req.params.id]);
  res.json({ ok: true });
}));

list('/coupons', `SELECT id, code, offer, used, expires_on AS expires,
                         CASE WHEN expires_on < CURRENT_DATE THEN 'expired' ELSE 'active' END AS status FROM coupons ORDER BY expires_on DESC`);

r.post('/coupons', wrap(async (req, res) => {
  const d = z.object({ code: z.string().min(3), offer: z.string().min(3), expiresOn: z.string() }).parse(req.body);
  const [c] = await query('INSERT INTO coupons (code, offer, expires_on) VALUES (upper($1),$2,$3) RETURNING *', [d.code, d.offer, d.expiresOn]);
  res.status(201).json(c);
}));

list('/invoices', `
  SELECT i.id, i.invoice_no AS invoice, u.full_name AS landlord, i.amount, i.gst_pct, i.issued_on AS date, i.status
    FROM invoices i JOIN users u ON u.id=i.landlord_id ORDER BY i.issued_on DESC`);

list('/blogs', `SELECT id, title, author, published_on AS published, status FROM blogs ORDER BY COALESCE(published_on, CURRENT_DATE) DESC`);

r.post('/blogs', wrap(async (req, res) => {
  const d = z.object({ title: z.string().min(3), body: z.string().optional(), publish: z.boolean().default(false) }).parse(req.body);
  const [b] = await query(
    `INSERT INTO blogs (title, body, status, published_on) VALUES ($1,$2,$3,$4) RETURNING *`,
    [d.title, d.body ?? null, d.publish ? 'published' : 'draft', d.publish ? new Date() : null]);
  res.status(201).json(b);
}));

list('/chats', `
  SELECT sc.id, u.full_name AS "user", sc.last_message, sc.updated_at AS time, sc.status
    FROM support_chats sc JOIN users u ON u.id=sc.user_id ORDER BY sc.updated_at DESC`);

export default r;
