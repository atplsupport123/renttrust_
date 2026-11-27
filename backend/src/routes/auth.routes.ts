import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { config } from '../config';
import { requireAuth, signToken, wrap } from '../middleware/auth';

const r = Router();
const role = z.enum(['landlord', 'tenant', 'owner']);

const registerSchema = z
  .object({
    role,
    fullName: z.string().min(2, 'Enter your full name.'),
    phone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits.'),
    email: z.string().email('Enter a valid email.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
    city: z.string().optional(),
    propertyType: z.string().optional(),
    lookingFor: z.string().optional(),
    inviteCode: z.string().optional(),
  })
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] });

const publicUser = (u: any) => ({
  id: u.id, role: u.role, fullName: u.full_name, email: u.email, phone: u.phone, city: u.city,
});

const resetMessage = 'If an account matches that email, password reset instructions will be sent shortly.';

async function sendPasswordReset(email: string, url: string) {
  if (!config.smtpHost || !config.smtpFrom) {
    if (config.nodeEnv === 'production') throw new Error('SMTP is not configured.');
    console.info(`[password reset] ${email}: ${url}`);
    return;
  }

  const transport = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPassword } : undefined,
  });
  await transport.sendMail({
    from: config.smtpFrom,
    to: email,
    subject: 'Reset your Renttrust password',
    text: `Use this link to reset your password. It expires in 30 minutes:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use the link below to reset your password. It expires in 30 minutes.</p><p><a href="${url}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}

r.post('/register', wrap(async (req, res) => {
  const d = registerSchema.parse(req.body);
  if (d.role === 'owner' && d.inviteCode !== config.ownerInviteCode) {
    return res.status(403).json({ error: 'That admin invite code is not valid.' });
  }
  const hash = await bcrypt.hash(d.password, 10);
  const [u] = await query(
    `INSERT INTO users (role, full_name, phone, email, password_hash, city, property_type, looking_for, onboarding)
     VALUES ($1,$2,$3,lower($4),$5,$6,$7,$8,$9) RETURNING *`,
    [d.role, d.fullName, d.phone, d.email, hash, d.city ?? null, d.propertyType ?? null, d.lookingFor ?? null,
     d.role === 'landlord' ? 'pending' : 'approved'],
  );
  res.status(201).json({ token: signToken({ id: u.id, role: u.role }), user: publicUser(u) });
}));

r.post('/login', wrap(async (req, res) => {
  const d = z.object({ role, email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const [u] = await query('SELECT * FROM users WHERE email = lower($1) AND role = $2', [d.email, d.role]);
  if (!u || !(await bcrypt.compare(d.password, u.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  res.json({ token: signToken({ id: u.id, role: u.role }), user: publicUser(u) });
}));

r.post('/forgot-password', wrap(async (req, res) => {
  const d = z.object({ role, email: z.string().email() }).parse(req.body);
  if (config.nodeEnv === 'production' && (!config.smtpHost || !config.smtpFrom)) {
    return res.status(503).json({ error: 'Password reset email is not configured. Please contact support.' });
  }

  const [u] = await query('SELECT id FROM users WHERE email = lower($1) AND role = $2', [d.email, d.role]);
  if (!u) return res.json({ message: resetMessage });

  const [recent] = await query(
    `SELECT id FROM password_reset_tokens
     WHERE user_id = $1 AND created_at > now() - interval '1 minute' LIMIT 1`,
    [u.id],
  );
  if (recent) return res.json({ message: resetMessage });

  await query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [u.id]);
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  await query(
    `INSERT INTO password_reset_tokens (user_id, role, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + interval '30 minutes')`,
    [u.id, d.role, tokenHash],
  );

  const url = `${config.frontendUrl.replace(/\/$/, '')}/reset-password/${d.role}?token=${token}`;
  try {
    await sendPasswordReset(d.email, url);
  } catch (err) {
    console.error('Password reset email could not be sent:', err);
  }
  res.json({ message: resetMessage });
}));

r.post('/reset-password', wrap(async (req, res) => {
  const d = z.object({
    role,
    token: z.string().min(1),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
  }).refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match.', path: ['confirmPassword'],
  }).parse(req.body);

  const tokenHash = createHash('sha256').update(d.token).digest('hex');
  const passwordHash = await bcrypt.hash(d.password, 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT id, user_id FROM password_reset_tokens
       WHERE token_hash = $1 AND role = $2 AND used_at IS NULL AND expires_at > now()
       FOR UPDATE`,
      [tokenHash, d.role],
    );
    const reset = result.rows[0];
    if (!reset) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This password reset link is invalid or has expired. Request a new one.' });
    }

    const updated = await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id]);
    if (!updated.rowCount) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This password reset link is invalid or has expired. Request a new one.' });
    }
    await client.query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [reset.user_id]);
    await client.query('COMMIT');
    res.json({ message: 'Password reset successfully.' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

r.get('/me', requireAuth, wrap(async (req, res) => {
  const [u] = await query('SELECT * FROM users WHERE id = $1', [req.user!.id]);
  res.json(publicUser(u));
}));

r.put('/me', requireAuth, wrap(async (req, res) => {
  const d = z.object({
    fullName: z.string().min(2),
    email: z.string().email(),
    phone: z.string().regex(/^\+?[\d\s]{10,15}$/, 'Enter a valid phone number.'),
  }).parse(req.body);
  const [u] = await query(
    'UPDATE users SET full_name=$1, email=lower($2), phone=$3 WHERE id=$4 RETURNING *',
    [d.fullName, d.email, d.phone, req.user!.id],
  );
  res.json(publicUser(u));
}));

export default r;
