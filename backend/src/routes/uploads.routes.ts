import express, { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../db/pool';
import { config } from '../config';
import { AuthUser, requireAuth, wrap } from '../middleware/auth';
import { canReadUpload, readUploadFile, saveUpload, signUploadLink, UPLOAD_PURPOSES, verifyUploadLink } from '../services/uploads';

const r = Router();

/**
 * Upload one file as the raw request body:
 *   POST /api/uploads?purpose=payment-screenshot&name=receipt.jpg
 *   Content-Type: image/jpeg   (any; the real type is detected from the bytes)
 * Returns { id, url, ... }. Pass the id to the endpoint that uses the file.
 */
r.post('/', requireAuth,
  express.raw({ type: () => true, limit: config.uploadMaxBytes + 1024 }),
  wrap(async (req, res) => {
    const q = z.object({
      purpose: z.enum(UPLOAD_PURPOSES),
      name: z.string().trim().max(200).optional().default('upload'),
    }).parse(req.query);
    if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Send the file as the request body.' });
    const saved = await saveUpload(req.user!.id, q.purpose, q.name, req.body);
    res.status(201).json(saved);
  }));

r.get('/mine', requireAuth, wrap(async (req, res) => {
  res.json(await query(
    `SELECT id,purpose,original_name,mime_type,size_bytes,created_at,'/api/uploads/' || id AS url
       FROM uploads WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 200`, [req.user!.id]));
}));

/** A 10-minute link for showing the file in an <img> or opening it in a new tab. */
r.get('/:id/link', requireAuth, wrap(async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  const [upload] = await query('SELECT * FROM uploads WHERE id=$1', [id]);
  if (!upload || !(await canReadUpload(upload, req.user!))) return res.status(404).json({ error: 'File not found.' });
  res.json({ url: signUploadLink(id, req.user!) });
}));

/** Download with either a Bearer token or a signed ?sig= link. */
r.get('/:id', wrap(async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ error: 'File not found.' });
  let user: AuthUser | null = null;
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try { user = jwt.verify(header.slice(7), config.jwtSecret) as AuthUser; } catch { /* fall through */ }
  } else if (typeof req.query.sig === 'string') {
    user = verifyUploadLink(id.data, req.query.sig);
  }
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  const [upload] = await query('SELECT * FROM uploads WHERE id=$1', [id.data]);
  if (!upload || !(await canReadUpload(upload, user))) return res.status(404).json({ error: 'File not found.' });
  const data = await readUploadFile(upload);
  res.setHeader('Content-Type', upload.mime_type);
  res.setHeader('Content-Length', String(data.length));
  res.setHeader('Cache-Control', 'private, max-age=600');
  res.setHeader('Content-Disposition', `inline; filename="${String(upload.original_name).replace(/"/g, '')}"`);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(data);
}));

export default r;
