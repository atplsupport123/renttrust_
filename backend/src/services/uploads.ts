import fs from 'fs/promises';
import path from 'path';
import { createHash, randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { query } from '../db/pool';
import { config } from '../config';
import { AuthUser } from '../middleware/auth';

export const UPLOAD_PURPOSES = ['payment-screenshot', 'kyc-document', 'kyc-selfie', 'document', 'property-image'] as const;
export type UploadPurpose = typeof UPLOAD_PURPOSES[number];

const ALLOWED: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
};

const uploadRoot = () => path.resolve(config.uploadDir);

/** Detect the real file type from its first bytes; never trust the client's Content-Type alone. */
export function sniffMime(buf: Buffer): string | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

export class UploadError extends Error {
  status = 400;
}

export async function saveUpload(ownerId: string, purpose: UploadPurpose, originalName: string, data: Buffer) {
  if (!data.length) throw new UploadError('The file is empty.');
  if (data.length > config.uploadMaxBytes) throw new UploadError(`Files must be ${Math.round(config.uploadMaxBytes / 1024 / 1024)} MB or smaller.`);
  const mime = sniffMime(data);
  if (!mime || !ALLOWED[mime]) throw new UploadError('Upload a PDF, JPG, PNG or WebP file.');
  if (purpose !== 'document' && purpose !== 'kyc-document' && mime === 'application/pdf') throw new UploadError('This upload must be an image.');

  const id = randomUUID();
  const now = new Date();
  const storageKey = path.posix.join(String(now.getUTCFullYear()), String(now.getUTCMonth() + 1).padStart(2, '0'), `${id}.${ALLOWED[mime]}`);
  const fullPath = path.join(uploadRoot(), storageKey);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, data, { flag: 'wx' });
  const sha256 = createHash('sha256').update(data).digest('hex');
  const safeName = originalName.replace(/[^\w.\- ]+/g, '_').slice(0, 160) || `file.${ALLOWED[mime]}`;
  try {
    const [row] = await query(
      `INSERT INTO uploads (id,owner_id,purpose,original_name,mime_type,size_bytes,storage_key,sha256)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,purpose,original_name,mime_type,size_bytes,created_at`,
      [id, ownerId, purpose, safeName, mime, data.length, storageKey, sha256]);
    return { ...row, url: `/api/uploads/${id}` };
  } catch (error) {
    await fs.unlink(fullPath).catch(() => undefined);
    throw error;
  }
}

/** Upload row if it exists and belongs to the user, with the expected purpose. */
export async function ownedUpload(uploadId: string, ownerId: string, purposes: UploadPurpose[]) {
  const [row] = await query('SELECT * FROM uploads WHERE id=$1 AND owner_id=$2 AND purpose = ANY($3)', [uploadId, ownerId, purposes]);
  return row ?? null;
}

/**
 * Who may read a file: its uploader, admins and staff, and a landlord who has
 * (or had) the uploader as a tenant or booking guest.
 */
export async function canReadUpload(upload: any, user: AuthUser) {
  if (upload.owner_id === user.id || user.role === 'owner') return true;
  if (user.role === 'staff') return upload.purpose !== 'document';
  if (user.role !== 'landlord') return false;
  const [tenant] = await query('SELECT role FROM users WHERE id=$1', [upload.owner_id]);
  if (tenant?.role !== 'tenant') return false;
  if (upload.purpose === 'kyc-document' || upload.purpose === 'kyc-selfie') return false;
  const [link] = await query(
    `SELECT 1 FROM tenancies WHERE landlord_id=$1 AND tenant_id=$2
     UNION ALL SELECT 1 FROM payments WHERE landlord_id=$1 AND tenant_id=$2 LIMIT 1`, [user.id, upload.owner_id]);
  return !!link;
}

export async function readUploadFile(upload: any) {
  const fullPath = path.join(uploadRoot(), upload.storage_key);
  if (!fullPath.startsWith(uploadRoot() + path.sep)) throw new Error('Invalid storage path.');
  return fs.readFile(fullPath);
}

/** Short-lived link usable from <img src> where an Authorization header cannot be sent. */
export function signUploadLink(uploadId: string, user: AuthUser) {
  const sig = jwt.sign({ u: uploadId, id: user.id, role: user.role, k: 'upload' }, config.jwtSecret, { expiresIn: '10m' });
  return `/api/uploads/${uploadId}?sig=${encodeURIComponent(sig)}`;
}

export function verifyUploadLink(uploadId: string, sig: string): AuthUser | null {
  try {
    const p = jwt.verify(sig, config.jwtSecret) as any;
    return p.k === 'upload' && p.u === uploadId ? { id: p.id, role: p.role } : null;
  } catch {
    return null;
  }
}
