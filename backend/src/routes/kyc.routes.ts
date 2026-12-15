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
