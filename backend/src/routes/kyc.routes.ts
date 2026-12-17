import { Router } from 'express';
import { createHmac } from 'crypto';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { config } from '../config';
import { requireAuth, requireRole, wrap } from '../middleware/auth';
import { ownedUpload } from '../services/uploads';
import { hmacHex, safeEqualHex } from '../services/razorpay';

/**
 * KYC for tenants and landlords.
 *  - The user uploads ID images with POST /api/uploads?purpose=kyc-document (and kyc-selfie),
 *    then submits POST /api/kyc with the upload ids.
 *  - Admin or staff approve/reject at /api/kyc/requests/:id/approve|reject, or an external
 *    KYC provider reports the result to POST /api/kyc/webhook (HMAC-signed).
 *  - Approval sets users.verification='verified', which feeds the trust score.
 * Full ID numbers are never stored: only the last 4 characters and a keyed hash.
 */
const r = Router();

// Admin defines the checklist; portal users submit one file per requested item.
r.get('/requirements', requireAuth, wrap(async (req, res) => {
  if (!['tenant','landlord','staff'].includes(req.user!.role)) return res.status(403).json({ error: 'Not available for this role.' });
  res.json(await query(
    `SELECT q.id,q.role,q.name,q.description,q.required,
            s.id AS submission_id,s.status,s.rejection_reason,s.created_at AS submitted,
            CASE WHEN s.upload_id IS NULL THEN NULL ELSE '/api/uploads/' || s.upload_id END AS file_url
       FROM kyc_document_requirements q
       LEFT JOIN LATERAL (SELECT * FROM kyc_document_submissions x WHERE x.requirement_id=q.id AND x.user_id=$1 ORDER BY x.created_at DESC LIMIT 1) s ON true
      WHERE q.role=$2 AND q.active=true ORDER BY q.created_at`, [req.user!.id, req.user!.role]));
}));

r.post('/documents', requireAuth, requireRole('tenant','landlord','staff'), wrap(async (req, res) => {
  const d = z.object({ requirementId: z.string().uuid(), uploadId: z.string().uuid() }).parse(req.body);
  const [requirement] = await query('SELECT id FROM kyc_document_requirements WHERE id=$1 AND role=$2 AND active=true', [d.requirementId, req.user!.role]);
  if (!requirement) return res.status(404).json({ error: 'This document is not currently requested.' });
  if (!(await ownedUpload(d.uploadId, req.user!.id, ['kyc-document']))) return res.status(400).json({ error: 'Upload the document again.' });
  await query(`INSERT INTO kyc_document_submissions (requirement_id,user_id,upload_id) VALUES ($1,$2,$3)`, [d.requirementId, req.user!.id, d.uploadId]);
  res.status(201).json({ ok: true });
}));

r.get('/document-requests', requireAuth, requireRole('owner'), wrap(async (_req, res) => {
  res.json(await query(`SELECT q.*, (SELECT COUNT(*)::int FROM kyc_document_submissions s WHERE s.requirement_id=q.id) AS submissions FROM kyc_document_requirements q ORDER BY q.role,q.created_at`));
}));
r.post('/document-requests', requireAuth, requireRole('owner'), wrap(async (req, res) => {
  const d = z.object({ role: z.enum(['tenant','landlord','staff']), name: z.string().trim().min(2).max(100), description: z.string().trim().max(300).default(''), required: z.boolean().default(true) }).parse(req.body);
  const [existing] = await query('SELECT id FROM kyc_document_requirements WHERE role=$1 AND name=$2 ORDER BY created_at LIMIT 1', [d.role,d.name]);
  const [row] = existing
    ? await query(`UPDATE kyc_document_requirements SET description=$2,required=$3,active=true WHERE id=$1 RETURNING *`, [existing.id,d.description,d.required])
    : await query(`INSERT INTO kyc_document_requirements(role,name,description,required) VALUES($1,$2,$3,$4) RETURNING *`, [d.role,d.name,d.description,d.required]);
  res.status(201).json(row);
}));
r.delete('/document-requests/:id', requireAuth, requireRole('owner'), wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  await query('UPDATE kyc_document_requirements SET active=false WHERE id=$1', [id]);
  res.json({ ok: true });
}));
r.get('/document-submissions', requireAuth, requireRole('owner'), wrap(async (req, res) => {
  const status = z.enum(['pending','approved','rejected','all']).default('pending').parse(req.query.status ?? 'pending');
  res.json(await query(`SELECT s.id,s.status,s.rejection_reason,s.created_at AS submitted,u.full_name AS user,u.email,u.role,q.name AS document_name,q.description,'/api/uploads/'||s.upload_id AS file_url FROM kyc_document_submissions s JOIN users u ON u.id=s.user_id JOIN kyc_document_requirements q ON q.id=s.requirement_id WHERE ($1='all' OR s.status=$1) ORDER BY s.created_at DESC LIMIT 300`, [status]));
}));
r.post('/document-submissions/:id/:decision', requireAuth, requireRole('owner'), wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const decision = z.enum(['approve','reject']).parse(req.params.decision);
  const reason = decision === 'reject' ? z.object({ reason: z.string().trim().min(3).max(300) }).parse(req.body).reason : null;
  const [row] = await query(`UPDATE kyc_document_submissions SET status=$2,rejection_reason=$3,reviewed_by=$4,reviewed_at=now() WHERE id=$1 AND status='pending' RETURNING id`, [id,decision === 'approve' ? 'approved' : 'rejected',reason,req.user!.id]);
  if (!row) return res.status(404).json({error:'Submission not found or already reviewed.'});
  if (decision === 'approve') {
    await query(`UPDATE users u SET verification='verified'
      WHERE u.id=(SELECT user_id FROM kyc_document_submissions WHERE id=$1)
        AND EXISTS (SELECT 1 FROM kyc_document_requirements q WHERE q.role=u.role AND q.active=true AND q.required=true)
        AND NOT EXISTS (
          SELECT 1 FROM kyc_document_requirements q WHERE q.role=u.role AND q.active=true AND q.required=true
            AND NOT EXISTS (SELECT 1 FROM kyc_document_submissions s WHERE s.requirement_id=q.id AND s.user_id=u.id AND s.status='approved')
        )`, [id]);
  }
  res.json({ok:true});
}));

const DOC_FORMATS: Record<string, { re: RegExp; label: string }> = {
  aadhaar: { re: /^\d{12}$/, label: 'Aadhaar number must be 12 digits.' },
  pan: { re: /^[A-Z]{5}\d{4}[A-Z]$/, label: 'PAN must look like ABCDE1234F.' },
  passport: { re: /^[A-Z][0-9]{7}$/, label: 'Passport number must look like A1234567.' },
  driving_licence: { re: /^[A-Z]{2}[0-9A-Z]{11,14}$/, label: 'Enter a valid driving licence number.' },
  voter_id: { re: /^[A-Z]{3}\d{7}$/, label: 'Voter ID must look like ABC1234567.' },
};

const docHash = (type: string, number: string) => createHmac('sha256', config.jwtSecret).update(`${type}:${number}`).digest('hex');

const publicRequest = (k: any) => k && ({
  id: k.id, documentType: k.document_type, documentNumber: `XXXX${k.document_last4}`, fullName: k.full_name,
  status: k.status, rejectionReason: k.rejection_reason, submittedAt: k.created_at, reviewedAt: k.reviewed_at,
});

r.get('/me', requireAuth, requireRole('tenant', 'landlord'), wrap(async (req, res) => {
  const [u] = await query('SELECT verification FROM users WHERE id=$1', [req.user!.id]);
  const [latest] = await query('SELECT * FROM kyc_requests WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [req.user!.id]);
  res.json({ verification: u.verification, latest: publicRequest(latest) ?? null });
}));

r.post('/', requireAuth, requireRole('tenant', 'landlord'), wrap(async (req, res) => {
  const d = z.object({
    documentType: z.enum(['aadhaar', 'pan', 'passport', 'driving_licence', 'voter_id']),
    documentNumber: z.string().trim().min(4).max(20),
    fullName: z.string().trim().min(2).max(120),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    frontUploadId: z.string().uuid(),
    backUploadId: z.string().uuid().optional(),
    selfieUploadId: z.string().uuid().optional(),
  }).parse(req.body);
  const number = d.documentNumber.replace(/[\s-]/g, '').toUpperCase();
  const format = DOC_FORMATS[d.documentType];
  if (!format.re.test(number)) return res.status(400).json({ error: format.label });

  const [u] = await query('SELECT verification FROM users WHERE id=$1', [req.user!.id]);
  if (u.verification === 'verified') return res.status(409).json({ error: 'Your KYC is already verified.' });
  const [pending] = await query(`SELECT id FROM kyc_requests WHERE user_id=$1 AND status='pending'`, [req.user!.id]);
  if (pending) return res.status(409).json({ error: 'Your KYC is already under review.' });

  for (const [id, purposes] of [[d.frontUploadId, ['kyc-document']], [d.backUploadId, ['kyc-document']], [d.selfieUploadId, ['kyc-selfie']]] as const) {
    if (id && !(await ownedUpload(id, req.user!.id, [...purposes]))) return res.status(400).json({ error: 'One of the KYC files is missing. Upload it again.' });
  }

  const hash = docHash(d.documentType, number);
  const [reused] = await query(`SELECT 1 FROM kyc_requests WHERE document_hash=$1 AND user_id<>$2 AND status='approved'`, [hash, req.user!.id]);
  if (reused) return res.status(409).json({ error: 'This ID is already verified on another account. Contact support.' });

  const [row] = await query(
    `INSERT INTO kyc_requests (user_id,document_type,document_last4,document_hash,full_name,date_of_birth,front_upload_id,back_upload_id,selfie_upload_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.user!.id, d.documentType, number.slice(-4), hash, d.fullName, d.dateOfBirth ?? null, d.frontUploadId, d.backUploadId ?? null, d.selfieUploadId ?? null]);
  res.status(201).json(publicRequest(row));
}));

// ---- Review (admin + staff) -------------------------------------------------

r.get('/requests', requireAuth, requireRole('owner', 'staff'), wrap(async (req, res) => {
  const status = z.enum(['pending', 'approved', 'rejected', 'all']).default('pending').parse(req.query.status ?? 'pending');
  res.json(await query(
    `SELECT k.id, u.full_name AS user, u.role, u.email, k.document_type, 'XXXX' || k.document_last4 AS document_number,
            k.full_name AS name_on_document, k.date_of_birth, k.status, k.rejection_reason, k.created_at AS submitted,
            '/api/uploads/' || k.front_upload_id AS front_url,
            CASE WHEN k.back_upload_id IS NULL THEN NULL ELSE '/api/uploads/' || k.back_upload_id END AS back_url,
            CASE WHEN k.selfie_upload_id IS NULL THEN NULL ELSE '/api/uploads/' || k.selfie_upload_id END AS selfie_url
       FROM kyc_requests k JOIN users u ON u.id=k.user_id
      WHERE ($1='all' OR k.status=$1) ORDER BY k.created_at DESC LIMIT 200`, [status]));
}));

async function decide(id: string, approve: boolean, reviewerId: string | null, reason: string | null, provider?: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [k] } = await client.query(
      `UPDATE kyc_requests SET status=$2, rejection_reason=$3, reviewed_by=$4, reviewed_at=now(), provider=COALESCE($5,provider)
        WHERE id=$1 AND status='pending' RETURNING user_id`,
      [id, approve ? 'approved' : 'rejected', approve ? null : reason, reviewerId, provider ?? null]);
    if (!k) { await client.query('ROLLBACK'); return false; }
    if (approve) await client.query(`UPDATE users SET verification='verified', trust_score=LEAST(100, trust_score+5) WHERE id=$1 AND verification<>'verified'`, [k.user_id]);
    await client.query('COMMIT');
    return true;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

r.post('/requests/:id/approve', requireAuth, requireRole('owner', 'staff'), wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  (await decide(id, true, req.user!.id, null)) ? res.json({ ok: true }) : res.status(404).json({ error: 'KYC request not found or already reviewed.' });
}));

r.post('/requests/:id/reject', requireAuth, requireRole('owner', 'staff'), wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const { reason } = z.object({ reason: z.string().trim().min(3, 'Tell the user why, so they can fix it.').max(300) }).parse(req.body);
  (await decide(id, false, req.user!.id, reason)) ? res.json({ ok: true }) : res.status(404).json({ error: 'KYC request not found or already reviewed.' });
}));

/**
 * For an external KYC provider (Digio, IDfy, Signzy...). It must send
 * { requestId, status: "approved"|"rejected", reason?, provider?, providerRef? }
 * with header X-KYC-Signature = hex HMAC-SHA256 of the raw body using KYC_WEBHOOK_SECRET.
 */
r.post('/webhook', wrap(async (req, res) => {
  if (!config.kycWebhookSecret) return res.status(503).json({ error: 'KYC webhook is not configured.' });
  const raw: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const sig = String(req.headers['x-kyc-signature'] ?? '');
  if (!sig || !safeEqualHex(hmacHex(config.kycWebhookSecret, raw), sig)) return res.status(400).json({ error: 'Invalid signature.' });
  const parsed = z.object({
    requestId: z.string().uuid(), status: z.enum(['approved', 'rejected']), reason: z.string().max(300).optional(),
    provider: z.string().max(40).optional(), providerRef: z.string().max(120).optional(),
  }).safeParse((() => { try { return JSON.parse(raw.toString('utf8')); } catch { return null; } })());
  if (!parsed.success) return res.status(400).json({ error: 'Invalid payload.' });
  const d = parsed.data;
  if (d.providerRef) await query('UPDATE kyc_requests SET provider_ref=$2 WHERE id=$1', [d.requestId, d.providerRef]);
  const changed = await decide(d.requestId, d.status === 'approved', null, d.reason ?? 'Rejected by verification provider', d.provider ?? 'external');
  res.json({ ok: true, changed });
}));

export default r;
