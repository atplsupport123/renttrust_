import { Router } from 'express';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';

const r = Router();
r.use(requireAuth, requireRole('staff'));

const list = (path: string, sql: string) =>
  r.get(path, wrap(async (_req, res) => res.json(await query(sql))));

r.get('/dashboard', wrap(async (_req, res) => {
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
  res.json({ pendingApprovals: pending.n, queue });
}));

list('/users', `SELECT u.id, u.full_name AS name, u.email, u.created_at AS joined, u.verification, u.status,
  (SELECT COUNT(*)::int FROM tenant_documents td WHERE td.tenant_id=u.id)
    + (SELECT COUNT(*)::int FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')) AS documents,
  COALESCE((SELECT json_agg(json_build_object('id',td.id,'name',td.name,'document_type',td.document_type,'mime_type',td.mime_type,'url',td.data_url,'created_at',td.created_at) ORDER BY td.created_at DESC) FROM tenant_documents td WHERE td.tenant_id=u.id),'[]'::json) AS tenant_documents,
  COALESCE((SELECT json_agg(json_build_object('id',up.id,'name',up.original_name,'document_type',up.purpose,'mime_type',up.mime_type,'url','/api/uploads/' || up.id,'created_at',up.created_at) ORDER BY up.created_at DESC) FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')),'[]'::json) AS uploaded_files
  FROM users u WHERE u.role <> 'owner' ORDER BY u.created_at DESC LIMIT 200`);

list('/landlords', `
  SELECT u.id, u.full_name AS landlord, COUNT(DISTINCT p.id)::int AS properties, COALESCE(s.plan,'None') AS plan, u.onboarding,
         (SELECT COUNT(*)::int FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')) AS documents,
         COALESCE((SELECT json_agg(json_build_object('id',up.id,'name',up.original_name,'document_type',up.purpose,'mime_type',up.mime_type,'url','/api/uploads/' || up.id,'created_at',up.created_at) ORDER BY up.created_at DESC) FROM uploads up WHERE up.owner_id=u.id AND up.purpose IN ('document','kyc-document','kyc-selfie')),'[]'::json) AS uploaded_files
    FROM users u LEFT JOIN properties p ON p.landlord_id=u.id LEFT JOIN subscriptions s ON s.landlord_id=u.id
   WHERE u.role='landlord' GROUP BY u.id, s.plan ORDER BY u.created_at DESC`);

r.post('/landlords/:id/approve', wrap(async (req, res) => {
  const [row] = await query(`UPDATE users SET onboarding='approved' WHERE id=$1 AND role='landlord' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Landlord not found.' });
}));

list('/pending-changes', `
  SELECT pc.id, pc.request, u.full_name AS by_name, pc.type, pc.created_at AS submitted
    FROM pending_changes pc JOIN users u ON u.id=pc.requested_by WHERE pc.status='pending' ORDER BY pc.created_at DESC`);

r.post('/pending-changes/:id/approve', wrap(async (req, res) => {
  const [row] = await query(`UPDATE pending_changes SET status='approved' WHERE id=$1 AND status='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Pending change not found.' });
}));

list('/portfolio', `
  SELECT p.id, p.name AS property, p.type, COUNT(u.id)::int AS units,
         COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE u.status='occupied')/NULLIF(COUNT(u.id),0)),0)::int AS occupancy
    FROM properties p LEFT JOIN units u ON u.property_id=p.id GROUP BY p.id ORDER BY p.name`);

list('/payments', `SELECT id, txn_id, gateway, amount, to_char(created_at,'HH24:MI') AS time, status FROM payments WHERE txn_id IS NOT NULL ORDER BY created_at DESC LIMIT 100`);

list('/refunds', `
  SELECT rf.id, rf.ref_no AS request, u.full_name AS "user", rf.amount, rf.reason
    FROM refunds rf JOIN users u ON u.id=rf.user_id WHERE rf.status='pending' ORDER BY rf.ref_no`);

r.post('/refunds/:id/approve', wrap(async (req, res) => {
  const [row] = await query(`UPDATE refunds SET status='approved' WHERE id=$1 AND status='pending' RETURNING id`, [req.params.id]);
  row ? res.json({ ok: true }) : res.status(404).json({ error: 'Refund not found.' });
}));

list('/coupons', `SELECT id, code, offer, description, is_active AS active, discount_type, discount_value,
  minimum_purchase_amount, used, usage_limit, per_user_limit, expires_on AS expires,
  CASE WHEN NOT is_active THEN 'inactive' WHEN expires_on < CURRENT_DATE THEN 'expired' WHEN usage_limit > 0 AND used >= usage_limit THEN 'used up' ELSE 'active' END AS status
  FROM coupons ORDER BY expires_on DESC NULLS LAST`);
list('/invoices', `SELECT i.id, i.invoice_no AS invoice, u.full_name AS landlord, i.amount, i.gst_pct, i.issued_on AS date, i.status FROM invoices i JOIN users u ON u.id=i.landlord_id ORDER BY i.issued_on DESC`);
list('/blogs', `SELECT id, title, author, body, published_on AS published, status, locked FROM blogs ORDER BY COALESCE(published_on, CURRENT_DATE) DESC`);
list('/chats', `SELECT sc.id, u.full_name AS "user", sc.last_message, sc.updated_at AS time, sc.status FROM support_chats sc JOIN users u ON u.id=sc.user_id ORDER BY sc.updated_at DESC`);

const STAFF_EDITABLE: Record<string, { table: string; fields: Record<string, string>; where?: string }> = {
  users: { table: 'users', fields: { name: 'full_name', email: 'email', phone: 'phone', city: 'city', verification: 'verification', status: 'status' }, where: "role IN ('tenant','landlord')" },
  landlords: { table: 'users', fields: { landlord: 'full_name', email: 'email', phone: 'phone', city: 'city', onboarding: 'onboarding', status: 'status' }, where: "role='landlord'" },
  'pending-changes': { table: 'pending_changes', fields: { request: 'request', type: 'type' }, where: "status='pending'" },
  portfolio: { table: 'properties', fields: { property: 'name', type: 'type' } },
  payments: { table: 'payments', fields: { gateway: 'gateway', amount: 'amount', status: 'status' } },
  refunds: { table: 'refunds', fields: { amount: 'amount', reason: 'reason' }, where: "status='pending'" },
  coupons: { table: 'coupons', fields: { code: 'code', offer: 'offer', description: 'description', discount_type: 'discount_type', discount_value: 'discount_value', minimum_purchase_amount: 'minimum_purchase_amount', usage_limit: 'usage_limit', per_user_limit: 'per_user_limit', expires: 'expires_on' } },
  invoices: { table: 'invoices', fields: { invoice: 'invoice_no', amount: 'amount', date: 'issued_on', status: 'status' } },
  blogs: { table: 'blogs', fields: { title: 'title', author: 'author', body: 'body' } },
  chats: { table: 'support_chats', fields: { last_message: 'last_message', status: 'status' } },
};

r.post('/:resource/:id/unlock', wrap(async (req, res) => {
  const { resource, id } = req.params;
  const spec = STAFF_EDITABLE[resource];
  if (!spec) return res.status(404).json({ error: 'This record type cannot be unlocked for staff editing.' });
  const where = spec.where ? ` AND ${spec.where}` : '';
  const [record] = await query(`SELECT id FROM ${spec.table} WHERE id=$1${where}`, [id]);
  if (!record) return res.status(404).json({ error: 'Record not found or is not editable by staff.' });
  if (resource === 'blogs') await query('UPDATE blogs SET locked=false WHERE id=$1', [id]);
  const [unlock] = await query(
    `INSERT INTO staff_edit_unlocks (staff_id,resource,record_id,expires_at,consumed_at)
     VALUES ($1,$2,$3,now()+interval '15 minutes',NULL)
     ON CONFLICT (staff_id,resource,record_id) DO UPDATE SET expires_at=EXCLUDED.expires_at,consumed_at=NULL,created_at=now()
     RETURNING expires_at`, [req.user!.id,resource,id]);
  res.json({ unlocked: true, expiresAt: unlock.expires_at });
}));

r.patch('/:resource/:id', wrap(async (req, res) => {
  const { resource, id } = req.params;
  const spec = STAFF_EDITABLE[resource];
  if (!spec) return res.status(404).json({ error: 'This record type cannot be edited by staff.' });
  const input = z.record(z.unknown()).parse(req.body);
  const updates = Object.entries(input).filter(([key]) => spec.fields[key]);
  if (!updates.length) return res.status(400).json({ error: 'No supported fields were provided.' });
  if (resource === 'coupons' && input.expires === '') input.expires = null;
  if (updates.some(([key]) => ['amount','discount_value','usage_limit','per_user_limit','minimum_purchase_amount'].includes(key) && z.coerce.number().int().min(0).safeParse(input[key]).success === false)) {
    return res.status(400).json({ error: 'Enter valid whole-number values.' });
  }
  if (resource === 'coupons' && input.usage_limit !== undefined) {
    const [coupon] = await query('SELECT used FROM coupons WHERE id=$1',[id]);
    if (!coupon || (Number(input.usage_limit) > 0 && Number(input.usage_limit) < Number(coupon.used))) return res.status(400).json({ error: 'Usage limit cannot be lower than coupons already used.' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const unlock = await client.query(
      `SELECT id FROM staff_edit_unlocks WHERE staff_id=$1 AND resource=$2 AND record_id=$3
       AND consumed_at IS NULL AND expires_at>now() FOR UPDATE`, [req.user!.id,resource,id]);
    if (!unlock.rowCount) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Unlock this record before editing it.' }); }
    const values = updates.map(([key,value]) => key === 'code' ? String(value).toUpperCase() : value);
    const setters = updates.map(([key],index) => `${spec.fields[key]}=$${index+1}`);
    if (resource === 'blogs') setters.push('locked=true');
    const where = spec.where ? ` AND ${spec.where}` : '';
    const updated = await client.query(`UPDATE ${spec.table} SET ${setters.join(',')} WHERE id=$${values.length+1}${where} RETURNING id`, [...values,id]);
    if (!updated.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Record could not be edited.' }); }
    await client.query('UPDATE staff_edit_unlocks SET consumed_at=now() WHERE id=$1',[unlock.rows[0].id]);
    await client.query('COMMIT');
    res.json({ ok: true, locked: resource === 'blogs' });
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}));

export default r;
