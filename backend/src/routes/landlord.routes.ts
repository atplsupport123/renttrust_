import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';

const r = Router();
r.use(requireAuth, requireRole('landlord'));

/** Registers a GET endpoint whose SQL takes the landlord id as $1. */
const list = (path: string, sql: string) =>
  r.get(path, wrap(async (req, res) => res.json(await query(sql, [req.user!.id]))));

r.get('/dashboard', wrap(async (req, res) => {
  const id = req.user!.id;
  const [occ] = await query(
    `SELECT COALESCE(ROUND(100.0 * COUNT(*) FILTER (WHERE u.status='occupied') / NULLIF(COUNT(*),0)),0)::int AS occupancy
       FROM units u JOIN properties p ON p.id = u.property_id WHERE p.landlord_id = $1`, [id]);
  const [rev] = await query(
    `SELECT COALESCE(SUM(amount),0)::int AS revenue FROM payments
      WHERE landlord_id=$1 AND status='paid' AND date_trunc('month',paid_on)=date_trunc('month',CURRENT_DATE)`, [id]);
  const [pending] = await query(
    `SELECT (SELECT COUNT(*) FROM payments WHERE landlord_id=$1 AND status='awaiting_approval')::int
          + (SELECT COUNT(*) FROM bookings WHERE landlord_id=$1 AND status='pending')::int AS pending`, [id]);
  const [issues] = await query(
    `SELECT COUNT(*)::int AS open, COUNT(*) FILTER (WHERE priority='high')::int AS high
       FROM issues WHERE landlord_id=$1 AND status <> 'resolved'`, [id]);
  const chart = await query(
    `SELECT to_char(m,'Mon') AS label, COALESCE(SUM(p.amount),0)::int AS value
       FROM generate_series(date_trunc('month',CURRENT_DATE) - interval '5 months', date_trunc('month',CURRENT_DATE), interval '1 month') m
       LEFT JOIN payments p ON p.landlord_id=$1 AND p.status='paid' AND date_trunc('month',p.paid_on)=m
      GROUP BY m ORDER BY m`, [id]);
  const recent = await query(
    `SELECT COALESCE(u.full_name, p.guest_name) AS name, p.amount, p.status
       FROM payments p LEFT JOIN users u ON u.id = p.tenant_id
      WHERE p.landlord_id=$1 ORDER BY p.created_at DESC LIMIT 5`, [id]);
  const [sub] = await query('SELECT plan, renews_on, active, auto_pay FROM subscriptions WHERE landlord_id=$1', [id]);
  const [live] = await query('SELECT COALESCE(bool_or(is_live), false) AS live FROM properties WHERE landlord_id=$1', [id]);
  res.json({
    occupancy: occ.occupancy, revenue: rev.revenue, pendingApprovals: pending.pending,
    openIssues: issues.open, highPriority: issues.high, chart, recent, subscription: sub ?? null, live: live.live,
  });
}));

// Live On / Live Off. Listings can only go live while a subscription is active.
r.patch('/live', wrap(async (req, res) => {
  const { live } = z.object({ live: z.boolean() }).parse(req.body);
  const [sub] = await query('SELECT active FROM subscriptions WHERE landlord_id=$1', [req.user!.id]);
  if (live && !sub?.active) return res.status(402).json({ error: 'Choose a package to take your listings live.' });
  await query('UPDATE properties SET is_live=$2 WHERE landlord_id=$1', [req.user!.id, live]);
  res.json({ live });
}));

list('/portfolio', `
  SELECT p.id, p.name AS property, p.type, COUNT(u.id)::int AS units,
         COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE u.status='occupied')/NULLIF(COUNT(u.id),0)),0)::int AS occupancy,
         COALESCE(SUM(u.rent) FILTER (WHERE u.status='occupied'),0)::int AS revenue
    FROM properties p LEFT JOIN units u ON u.property_id = p.id
   WHERE p.landlord_id = $1 GROUP BY p.id ORDER BY p.name`);

list('/property-profile', `
  SELECT id, name AS listing, city, type, CASE WHEN is_live THEN 'live on' ELSE 'live off' END AS live, rating
    FROM properties WHERE landlord_id=$1 ORDER BY name`);

list('/bookings', `
  SELECT b.id, b.guest_name AS guest, p.name AS property, b.move_in, b.amount, b.status
    FROM bookings b JOIN properties p ON p.id=b.property_id WHERE b.landlord_id=$1 ORDER BY b.move_in`);

r.patch('/bookings/:id/approve', wrap(async (req, res) => {
  const [b] = await query(`UPDATE bookings SET status='approved' WHERE id=$1 AND landlord_id=$2 RETURNING id`, [req.params.id, req.user!.id]);
  b ? res.json(b) : res.status(404).json({ error: 'Booking not found.' });
}));

list('/check-ins', `
  SELECT t.id, u.full_name AS tenant, un.label AS room, t.move_in AS check_in, t.kyc_status AS kyc, t.agreement
    FROM tenancies t JOIN users u ON u.id=t.tenant_id JOIN units un ON un.id=t.unit_id
   WHERE t.landlord_id=$1 AND t.move_in >= CURRENT_DATE - 30 ORDER BY t.move_in`);

list('/available', `
  SELECT un.id, p.name AS property, p.type, un.label AS unit, un.rent, 'available' AS status
    FROM units un JOIN properties p ON p.id=un.property_id
   WHERE p.landlord_id=$1 AND un.status='available' ORDER BY p.name`);

list('/tenants', `
  SELECT t.id, u.full_name AS name, p.name AS property, t.rent, u.trust_score AS trust, t.status
    FROM tenancies t JOIN users u ON u.id=t.tenant_id JOIN properties p ON p.id=t.property_id
   WHERE t.landlord_id=$1 AND t.status <> 'ended' ORDER BY u.full_name`);

list('/issues', `
  SELECT i.id, i.title AS issue, u.full_name AS tenant, i.priority, i.created_at AS raised, i.status
    FROM issues i JOIN users u ON u.id=i.tenant_id WHERE i.landlord_id=$1 ORDER BY i.created_at DESC`);

r.patch('/issues/:id', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['open', 'pending', 'resolved']) }).parse(req.body);
  const [i] = await query('UPDATE issues SET status=$1 WHERE id=$2 AND landlord_id=$3 RETURNING id,status', [status, req.params.id, req.user!.id]);
  i ? res.json(i) : res.status(404).json({ error: 'Issue not found.' });
}));

list('/notices', `SELECT id, title AS notice, audience, notice_date AS date, status FROM notices WHERE landlord_id=$1 ORDER BY notice_date DESC`);

r.post('/notices', wrap(async (req, res) => {
  const d = z.object({
    title: z.string().min(3), audience: z.string().default('All tenants'),
    status: z.enum(['draft', 'scheduled', 'sent']).default('draft'), date: z.string().optional(),
  }).parse(req.body);
  const [n] = await query(
    `INSERT INTO notices (landlord_id,title,audience,status,notice_date) VALUES ($1,$2,$3,$4,COALESCE($5::date,CURRENT_DATE)) RETURNING *`,
    [req.user!.id, d.title, d.audience, d.status, d.date ?? null]);
  res.status(201).json(n);
}));

list('/checkouts', `
  SELECT t.id, u.full_name AS tenant, un.label AS room, t.notice_given, t.checkout_date AS checkout, 'pending' AS status
    FROM tenancies t JOIN users u ON u.id=t.tenant_id JOIN units un ON un.id=t.unit_id
   WHERE t.landlord_id=$1 AND t.checkout_date IS NOT NULL ORDER BY t.checkout_date`);

list('/payments', `
  SELECT p.id, COALESCE(u.full_name, p.guest_name) AS tenant, p.for_label AS "for", p.amount, p.paid_on AS date, p.status
    FROM payments p LEFT JOIN users u ON u.id=p.tenant_id
   WHERE p.landlord_id=$1 AND p.status IN ('paid','overdue') ORDER BY p.created_at DESC`);

list('/payment-approvals', `
  SELECT p.id, COALESCE(u.full_name, p.guest_name) AS tenant, p.amount, p.mode, p.screenshot
    FROM payments p LEFT JOIN users u ON u.id=p.tenant_id
   WHERE p.landlord_id=$1 AND p.status='awaiting_approval' ORDER BY p.created_at`);

r.post('/payment-approvals/:id/approve', wrap(async (req, res) => {
  const [p] = await query(
    `UPDATE payments SET status='paid', paid_on=CURRENT_DATE,
            receipt_no='RC-' || lpad((floor(random()*9000)+1000)::int::text,4,'0')
      WHERE id=$1 AND landlord_id=$2 AND status='awaiting_approval' RETURNING id, receipt_no, tenancy_id`,
    [req.params.id, req.user!.id]);
  if (!p) return res.status(404).json({ error: 'Payment not found or already approved.' });
  if (p.tenancy_id) await query(`UPDATE tenancies SET status='active' WHERE id=$1 AND status='overdue'`, [p.tenancy_id]);
  res.json(p);
}));

list('/expenses', `
  SELECT e.id, e.category, p.name AS property, e.amount, e.spent_on AS date
    FROM expenses e JOIN properties p ON p.id=e.property_id WHERE e.landlord_id=$1 ORDER BY e.spent_on DESC`);

r.post('/expenses', wrap(async (req, res) => {
  const d = z.object({ propertyId: z.string().uuid(), category: z.string().min(2), amount: z.number().int().positive() }).parse(req.body);
  const [e] = await query(
    `INSERT INTO expenses (landlord_id,property_id,category,amount) VALUES ($1,$2,$3,$4) RETURNING *`,
    [req.user!.id, d.propertyId, d.category, d.amount]);
  res.status(201).json(e);
}));

list('/bills', `
  SELECT b.id, b.bill, p.name AS property, b.amount, b.due_on AS due, b.status
    FROM bills b JOIN properties p ON p.id=b.property_id WHERE b.landlord_id=$1 ORDER BY b.due_on`);

list('/electricity', `
  SELECT id, unit_label AS unit, previous, current, (current-previous) AS units, ((current-previous)*rate) AS amount
    FROM electricity_readings WHERE landlord_id=$1 ORDER BY read_on DESC`);

// Trust score lookup: any tenant on the platform, limited to non-sensitive fields.
r.get('/trust-check', wrap(async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const rows = await query(
    `SELECT u.id, u.full_name AS name, COALESCE(p.name,'Not currently renting') AS property,
            t.rent, u.trust_score AS trust, COALESCE(t.status,'active') AS status
       FROM users u
       LEFT JOIN LATERAL (SELECT * FROM tenancies WHERE tenant_id=u.id AND status<>'ended' ORDER BY move_in DESC LIMIT 1) t ON true
       LEFT JOIN properties p ON p.id=t.property_id
      WHERE u.role='tenant' AND ($1 = '' OR u.full_name ILIKE '%'||$1||'%' OR u.phone = $1 OR u.email ILIKE $1)
      ORDER BY u.full_name LIMIT 25`, [q]);
  res.json(rows);
}));

r.get('/packages', wrap(async (req, res) => {
  const [sub] = await query('SELECT plan, auto_pay, renews_on, active FROM subscriptions WHERE landlord_id=$1', [req.user!.id]);
  res.json({
    current: sub ?? null,
    plans: [
      { name: 'Silver', price: 2999, features: ['1 property', 'Rent tracking', 'Digital agreements'] },
      { name: 'Gold', price: 4999, features: ['5 properties', 'Auto payment reminders', 'Trust score reports', 'GST invoices'], popular: true },
      { name: 'Platinum', price: 9999, features: ['Unlimited properties', 'Top property listing', 'Priority support'] },
    ],
  });
}));

r.post('/packages', wrap(async (req, res) => {
  const d = z.object({ plan: z.enum(['Silver', 'Gold', 'Platinum']), autoPay: z.boolean().default(true) }).parse(req.body);
  const [s] = await query(
    `INSERT INTO subscriptions (landlord_id, plan, auto_pay, renews_on, active)
     VALUES ($1,$2,$3,CURRENT_DATE + 30,true)
     ON CONFLICT (landlord_id) DO UPDATE SET plan=$2, auto_pay=$3, renews_on=CURRENT_DATE + 30, active=true RETURNING *`,
    [req.user!.id, d.plan, d.autoPay]);
  res.json(s);
}));

list('/reviews', `
  SELECT rv.id, u.full_name AS tenant, p.name AS property, rv.rating, rv.comment
    FROM reviews rv JOIN users u ON u.id=rv.tenant_id JOIN properties p ON p.id=rv.property_id
   WHERE rv.landlord_id=$1 ORDER BY rv.id`);

export default r;
