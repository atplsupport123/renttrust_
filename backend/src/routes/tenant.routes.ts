import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, requireRole, wrap } from '../middleware/auth';
import { applyLatePaymentDeductions, awardRequiredDocumentPoints } from '../services/rewards';
import { ownedUpload } from '../services/uploads';

const r = Router();
r.use(requireAuth, requireRole('tenant'));

const list = (path: string, sql: string) =>
  r.get(path, wrap(async (req, res) => res.json(await query(sql, [req.user!.id]))));

r.get('/dashboard', wrap(async (req, res) => {
  const id = req.user!.id;
  await applyLatePaymentDeductions(id);
  const [stay] = await query(
    `SELECT un.label AS room, p.name AS property, p.city, t.rent, t.auto_pay, t.id AS tenancy_id
       FROM tenancies t JOIN units un ON un.id=t.unit_id JOIN properties p ON p.id=t.property_id
      WHERE t.tenant_id=$1 AND t.status<>'ended' ORDER BY t.move_in DESC LIMIT 1`, [id]);
  const [user] = await query('SELECT trust_score,reward_points FROM users WHERE id=$1', [id]);
  const history = await query(
    `SELECT status FROM payments WHERE tenant_id=$1 AND removed_at IS NULL AND status IN ('paid','overdue') ORDER BY created_at DESC`, [id]);
  let streakMonths = 0;
  for (const h of history) { if (h.status !== 'paid') break; streakMonths++; }
  const [dues] = await query(`SELECT COALESCE(SUM(p.amount + COALESCE(p.late_fee_override,CASE WHEN CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END)),0)::int AS dues FROM payments p LEFT JOIN landlord_payment_policies policy ON policy.landlord_id=p.landlord_id WHERE p.tenant_id=$1 AND p.removed_at IS NULL AND p.status='overdue'`, [id]);
  const [open] = await query(`SELECT COUNT(*)::int AS n, MIN(title) AS title FROM issues WHERE tenant_id=$1 AND status<>'resolved'`, [id]);
  const timeline = await query(
    `SELECT for_label AS label, amount, paid_on, mode, status FROM payments WHERE tenant_id=$1 AND removed_at IS NULL ORDER BY created_at DESC LIMIT 6`, [id]);
  res.json({
    stay: stay ?? null, trustScore: user.trust_score, rewardPoints: user.reward_points, streakMonths,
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

list('/documents', `
  SELECT id, name, document_type, mime_type, data_url, created_at
    FROM tenant_documents WHERE tenant_id=$1 ORDER BY created_at DESC`);

r.post('/documents', wrap(async (req, res) => {
  const d = z.object({
    name: z.string().trim().min(1).max(160),
    documentType: z.string().trim().min(2).max(60),
    mimeType: z.enum(['application/pdf','image/jpeg','image/png','image/webp']),
    dataUrl: z.string().max(700_000).regex(/^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+/=]+$/),
  }).parse(req.body);
  if (!d.dataUrl.startsWith(`data:${d.mimeType};base64,`)) return res.status(400).json({ error: 'The file type does not match the selected document.' });
  const [stay] = await query(`SELECT id FROM tenancies WHERE tenant_id=$1 AND status<>'ended' ORDER BY move_in DESC LIMIT 1`, [req.user!.id]);
  if (!stay) return res.status(400).json({ error: 'An active tenancy is required to upload tenant documents.' });
  const [doc] = await query(
    `INSERT INTO tenant_documents (tenancy_id,tenant_id,name,document_type,mime_type,data_url)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id,name,document_type,mime_type,created_at`,
    [stay.id,req.user!.id,d.name,d.documentType,d.mimeType,d.dataUrl]);
  await awardRequiredDocumentPoints(req.user!.id);
  res.status(201).json(doc);
}));

r.get('/available', wrap(async (_req, res) => res.json(await query(`
  SELECT un.id, un.label AS room, p.name AS property, p.type, p.city, un.rent, un.floor, un.room_type, un.bed_statuses,
         CASE WHEN b.id IS NOT NULL THEN 'booked' ELSE un.status END AS status
    FROM units un JOIN properties p ON p.id=un.property_id
    LEFT JOIN LATERAL (SELECT id FROM bookings WHERE unit_id=un.id AND status IN ('pending','approved') LIMIT 1) b ON true
   WHERE p.is_live=true ORDER BY p.name, un.label`))));

r.get('/properties', wrap(async (_req, res) => {
  const properties = await query(
    `SELECT p.id, p.name AS property, p.type, p.city, p.images,
            COALESCE(MIN(u.rent) FILTER (WHERE u.status='available'),p.base_rent,0)::int AS original_rent,
            CASE WHEN p.promotion_value > 0 AND (p.promotion_expires_on IS NULL OR p.promotion_expires_on >= CURRENT_DATE)
              THEN CASE WHEN p.promotion_type='percentage'
                THEN GREATEST(0, COALESCE(MIN(u.rent) FILTER (WHERE u.status='available'),p.base_rent,0) * (100-p.promotion_value) / 100)::int
                ELSE GREATEST(0, COALESCE(MIN(u.rent) FILTER (WHERE u.status='available'),p.base_rent,0) - p.promotion_value)::int END
              ELSE COALESCE(MIN(u.rent) FILTER (WHERE u.status='available'),p.base_rent,0)::int END AS rent,
            CASE WHEN p.promotion_value > 0 AND (p.promotion_expires_on IS NULL OR p.promotion_expires_on >= CURRENT_DATE)
              THEN CASE WHEN p.promotion_type='percentage' THEN p.promotion_value || '% off' ELSE '₹' || p.promotion_value || ' off' END ELSE NULL END AS promotion,
            COUNT(u.id) FILTER (WHERE u.status='available')::int AS available_units, p.rating
       FROM properties p LEFT JOIN units u ON u.property_id=p.id
      WHERE p.is_live=true GROUP BY p.id
     HAVING COUNT(u.id) FILTER (WHERE u.status='available') > 0 ORDER BY p.rating DESC NULLS LAST,p.name`);
  res.json(properties);
}));

list('/saved', `
  SELECT p.id, p.name AS property, p.type, p.city, p.images, COALESCE(p.base_rent,0) AS rent
    FROM saved_properties s JOIN properties p ON p.id=s.property_id WHERE s.tenant_id=$1`);

r.post('/saved/:propertyId', wrap(async (req, res) => {
  await query('INSERT INTO saved_properties (tenant_id, property_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user!.id, req.params.propertyId]);
  res.status(201).json({ saved: true });
}));

list('/payments', `
  SELECT p.id, to_char(COALESCE(p.paid_on, p.created_at),'Mon YYYY') AS month, p.amount, p.mode, p.receipt_no AS receipt, p.status, p.due_on,
         COALESCE(p.late_fee_override,CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS late_fee,
         p.amount + COALESCE(p.late_fee_override,CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS total_due
    FROM payments p LEFT JOIN landlord_payment_policies policy ON policy.landlord_id=p.landlord_id
   WHERE p.tenant_id=$1 AND p.removed_at IS NULL AND p.status IN ('paid','awaiting_approval','overdue') ORDER BY p.created_at DESC`);

// Unpaid dues the tenant can pay online (Razorpay) or by UPI + screenshot.
list('/dues', `
  SELECT p.id, p.for_label, p.amount, p.due_on, p.status,
         COALESCE(p.late_fee_override,CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS late_fee,
         p.amount + COALESCE(p.late_fee_override,CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0) THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS total_due
    FROM payments p LEFT JOIN landlord_payment_policies policy ON policy.landlord_id=p.landlord_id
   WHERE p.tenant_id=$1 AND p.removed_at IS NULL AND p.status IN ('overdue','upcoming','pending','failed')
   ORDER BY COALESCE(p.due_on,p.created_at::date)`);

list('/invoices', `
  SELECT id, receipt_no AS invoice,
         for_label AS details, amount, COALESCE(paid_on,created_at::date) AS date, status
    FROM payments WHERE tenant_id=$1 AND removed_at IS NULL AND status='paid' AND receipt_no IS NOT NULL ORDER BY created_at DESC`);

// Tenant uploads a payment screenshot; landlord approves it in Payment approvals.
r.post('/payments', wrap(async (req, res) => {
  const d = z.object({
    amount: z.number().int().positive(), mode: z.string(), forLabel: z.string(),
    screenshot: z.string().optional(),
    // Preferred: id from POST /api/uploads?purpose=payment-screenshot
    screenshotUploadId: z.string().uuid().optional(),
  }).parse(req.body);
  const [t] = await query(`SELECT id, landlord_id, move_in FROM tenancies WHERE tenant_id=$1 AND status<>'ended' ORDER BY move_in DESC LIMIT 1`, [req.user!.id]);
  if (!t) return res.status(400).json({ error: 'You do not have an active room yet.' });
  let screenshot = d.screenshot ?? null;
  if (d.screenshotUploadId) {
    const upload = await ownedUpload(d.screenshotUploadId, req.user!.id, ['payment-screenshot']);
    if (!upload) return res.status(400).json({ error: 'Upload the payment screenshot again.' });
    screenshot = `/api/uploads/${upload.id}`;
  }
  const [p] = await query(
    `INSERT INTO payments (tenancy_id,tenant_id,landlord_id,for_label,amount,mode,screenshot,status,due_on)
     SELECT $1,$2,$3,$4,$5,$6,$7,'awaiting_approval',
            date_trunc('month',CURRENT_DATE)::date + LEAST(EXTRACT(DAY FROM $8::date)::int,EXTRACT(DAY FROM (date_trunc('month',CURRENT_DATE)+interval '1 month - 1 day'))::int)-1
     RETURNING id`,
    [t.id, req.user!.id, t.landlord_id, d.forLabel, d.amount, d.mode, screenshot, t.move_in]);
  res.status(201).json(p);
}));

list('/issues', `SELECT id,title AS issue,description,priority,created_at AS raised,status,resolution_note,estimated_resolution_days FROM issues WHERE tenant_id=$1 ORDER BY created_at DESC`);
r.post('/issues', wrap(async (req,res) => {
  const d=z.object({title:z.string().trim().min(4).max(160),description:z.string().trim().max(2000).default(''),priority:z.enum(['low','high']).default('low')}).parse(req.body);
  const [stay]=await query(`SELECT landlord_id FROM tenancies WHERE tenant_id=$1 AND status<>'ended' ORDER BY move_in DESC LIMIT 1`,[req.user!.id]);
  if(!stay) return res.status(400).json({error:'An active tenancy is required to report an issue.'});
  const [issue]=await query(`INSERT INTO issues(landlord_id,tenant_id,title,description,priority) VALUES($1,$2,$3,$4,$5) RETURNING id,title AS issue,description,priority,created_at AS raised,status`,[stay.landlord_id,req.user!.id,d.title,d.description,d.priority]);
  res.status(201).json(issue);
}));
r.get('/notices',wrap(async(req,res)=>res.json(await query(`SELECT DISTINCT n.id,n.title AS notice,n.notice_date AS date,n.status FROM notices n JOIN tenancies t ON t.landlord_id=n.landlord_id JOIN properties p ON p.id=t.property_id WHERE t.tenant_id=$1 AND t.status<>'ended' AND n.status='sent' AND (n.audience='All tenants' OR n.audience='Tenant' OR lower(n.audience)=lower(p.type) OR n.audience ILIKE '%tenant%') ORDER BY n.notice_date DESC`,[req.user!.id]))));
list('/bills', `SELECT id,bill,amount,due_on AS due,status FROM bills WHERE tenant_id=$1 ORDER BY due_on DESC`);
list('/bill-uploads', `SELECT id,bill_type,'/api/uploads/'||upload_id AS file,created_at AS uploaded FROM tenant_bill_uploads WHERE tenant_id=$1 ORDER BY created_at DESC`);
r.post('/bill-uploads',wrap(async(req,res)=>{
  const d=z.object({billType:z.string().trim().min(2).max(50),uploadId:z.string().uuid()}).parse(req.body);
  const [stay]=await query(`SELECT id,landlord_id FROM tenancies WHERE tenant_id=$1 AND status<>'ended' ORDER BY move_in DESC LIMIT 1`,[req.user!.id]);
  if(!stay) return res.status(400).json({error:'An active tenancy is required to upload bills.'});
  if(!(await ownedUpload(d.uploadId,req.user!.id,['document']))) return res.status(400).json({error:'Upload the bill document again.'});
  const [saved]=await query(`INSERT INTO tenant_bill_uploads(tenant_id,landlord_id,tenancy_id,bill_type,upload_id) VALUES($1,$2,$3,$4,$5) RETURNING id,bill_type,upload_id,created_at AS uploaded`,[req.user!.id,stay.landlord_id,stay.id,d.billType,d.uploadId]);
  res.status(201).json(saved);
}));

r.get('/trust-score', wrap(async (req, res) => {
  const id = req.user!.id;
  const [u] = await query('SELECT trust_score FROM users WHERE id=$1', [id]);
  const [pay] = await query(
    `SELECT COALESCE(ROUND(100.0*COUNT(*) FILTER (WHERE status='paid')/NULLIF(COUNT(*),0)),100)::int AS v
       FROM payments WHERE tenant_id=$1 AND removed_at IS NULL AND status IN ('paid','overdue')`, [id]);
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
