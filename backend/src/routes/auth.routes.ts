import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { pool, query } from '../db/pool';
import { config } from '../config';
import { requireAuth, signToken, wrap } from '../middleware/auth';
import { awardRequiredDocumentPoints, awardRewardPoints } from '../services/rewards';
import { getThirdPartySetting } from '../services/thirdPartySettings';
import { sendWatiTemplate } from '../services/wati';

const r = Router();
const role = z.enum(['landlord', 'tenant', 'owner', 'staff']);
const publicRole = z.enum(['landlord', 'tenant', 'owner']);

const registrationFields = z.object({
    role: publicRole,
    fullName: z.string().min(2, 'Enter your full name.'),
    phone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits.'),
    email: z.string().email('Enter a valid email.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
    city: z.string().optional(),
    propertyType: z.string().optional(),
    lookingFor: z.string().optional(),
    inviteCode: z.string().optional(),
  });
const registrationStartSchema = registrationFields.extend({ verificationChannel: z.enum(['email', 'phone']) })
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] });

const publicUser = (u: any) => ({
  id: u.id, role: u.role, fullName: u.full_name, email: u.email, phone: u.phone, city: u.city, profileImage: u.profile_image ?? '', rewardPoints: u.reward_points ?? 0,
});

const resetMessage = 'If an account matches those details, a one-time code will be sent shortly.';

async function smtpConfig() {
  const saved = await getThirdPartySetting('smtp');
  if (saved?.enabled) return {
    host: String(saved.config.host), port: Number(saved.config.port), secure: saved.config.encryption === 'SSL',
    requireTLS: saved.config.encryption === 'TLS',
    auth: saved.config.username ? { user: saved.config.username, pass: saved.secrets.password ?? '' } : undefined,
    from: `\"${String(saved.config.mailerName ?? 'Renttrust').replace(/[\"<>]/g, '')}\" <${saved.config.fromEmail}>`,
  };
  if (!config.smtpHost || !config.smtpFrom) return null;
  return { host: config.smtpHost, port: config.smtpPort, secure: config.smtpSecure, requireTLS: false, auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPassword } : undefined, from: config.smtpFrom };
}

async function sendPasswordReset(email: string, url: string) {
  const mail = await smtpConfig();
  if (!mail) {
    if (config.nodeEnv === 'production') throw new Error('SMTP is not configured.');
    console.info(`[password reset] ${email}: ${url}`);
    return;
  }

  const transport = nodemailer.createTransport({ host: mail.host, port: mail.port, secure: mail.secure, requireTLS: mail.requireTLS, auth: mail.auth });
  await transport.sendMail({
    from: mail.from,
    to: email,
    subject: 'Reset your Renttrust password',
    text: `Use this link to reset your password. It expires in 30 minutes:\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use the link below to reset your password. It expires in 30 minutes.</p><p><a href="${url}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}

function maskDestination(channel: 'email' | 'phone', destination: string) {
  if (channel === 'email') {
    const [name, domain] = destination.split('@');
    return `${name.slice(0, 2)}${'*'.repeat(Math.max(name.length - 2, 2))}@${domain}`;
  }
  return `${'*'.repeat(Math.max(destination.length - 4, 0))}${destination.slice(-4)}`;
}

async function sendRegistrationOtp(channel: 'email' | 'phone', destination: string, code: string) {
  if (channel === 'email') {
    const mail = await smtpConfig();
    if (mail) {
      const transport = nodemailer.createTransport({ host: mail.host, port: mail.port, secure: mail.secure, requireTLS: mail.requireTLS, auth: mail.auth });
      await transport.sendMail({
        from: mail.from, to: destination, subject: 'Your Renttrust verification code',
        text: `Your Renttrust verification code is ${code}. It expires in 10 minutes. Do not share it with anyone.`,
      });
      return;
    }
  }

  if (channel === 'phone') {
    const wati = await getThirdPartySetting('wati');
    if (wati?.enabled) {
      await sendWatiTemplate(destination, String(wati.config.otpTemplate ?? ''), [
        { name: String(wati.config.otpParamName || '1'), value: code },
      ], String(wati.config.broadcastName || 'Renttrust OTP'));
      return;
    }
    const twoFactor = await getThirdPartySetting('2factor');
    if (twoFactor?.enabled && twoFactor.secrets.apiKey) {
      const phone = /^\d{10}$/.test(destination) ? `+91${destination}` : destination;
      const url = `https://2factor.in/API/V1/${encodeURIComponent(twoFactor.secrets.apiKey)}/SMS/${encodeURIComponent(phone)}/${encodeURIComponent(code)}`;
      const response = await fetch(url, { method: 'POST' });
      const body = await response.text();
      let result: any = {};
      try { result = JSON.parse(body); } catch { /* Some provider responses are plain text. */ }
      if (!response.ok || /error|failure/i.test(String(result.Status ?? result.status ?? ''))) throw new Error('Could not send the SMS verification code. Check the 2Factor API key and account.');
      return;
    }
  }

  if (config.nodeEnv === 'production') {
    throw new Error(channel === 'email' ? 'Email OTP delivery is not configured.' : 'WATI or SMS OTP delivery is not configured.');
  }
  console.info(`[registration OTP] ${channel} ${maskDestination(channel, destination)}: ${code}`);
}

r.post('/register', wrap(async (req, res) => {
  const d = registrationStartSchema.parse(req.body);
  if (d.role === 'owner' && d.inviteCode !== config.ownerInviteCode) {
    return res.status(403).json({ error: 'That admin invite code is not valid.' });
  }
  const [existingEmail] = await query('SELECT id FROM users WHERE email=lower($1)', [d.email]);
  if (existingEmail) return res.status(409).json({ error: 'This email is already registered. Sign in instead.' });
  const [existingPhone] = await query('SELECT id FROM users WHERE phone=$1', [d.phone]);
  if (existingPhone) return res.status(409).json({ error: 'This phone number is already registered. Sign in instead.' });
  const [recentChallenge] = await query(
    `SELECT id FROM registration_otps WHERE consumed_at IS NULL AND created_at > now()-interval '1 minute'
      AND (email=lower($1) OR phone=$2) LIMIT 1`, [d.email, d.phone]);
  if (recentChallenge) return res.status(429).json({ error: 'Please wait one minute before requesting another code.' });

  const hash = await bcrypt.hash(d.password, 10);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const codeHash = await bcrypt.hash(code, 10);
  const destination = d.verificationChannel === 'email' ? d.email.toLowerCase() : d.phone;
  await query('UPDATE registration_otps SET consumed_at=now() WHERE consumed_at IS NULL AND (email=lower($1) OR phone=$2)', [d.email, d.phone]);
  await query('DELETE FROM registration_otps WHERE expires_at < now() - interval \'1 day\'');
  const [challenge] = await query(
    `INSERT INTO registration_otps (role,full_name,phone,email,password_hash,city,property_type,looking_for,channel,destination,code_hash,expires_at)
     VALUES ($1,$2,$3,lower($4),$5,$6,$7,$8,$9,$10,$11,now()+interval '10 minutes') RETURNING id`,
    [d.role,d.fullName,d.phone,d.email,hash,d.city ?? null,d.propertyType ?? null,d.lookingFor ?? null,d.verificationChannel,destination,codeHash]);
  try {
    await sendRegistrationOtp(d.verificationChannel, destination, code);
  } catch (error) {
    await query('DELETE FROM registration_otps WHERE id=$1', [challenge.id]);
    throw error;
  }
  res.status(200).json({ challengeId: challenge.id, destination: maskDestination(d.verificationChannel, destination), channel: d.verificationChannel });
}));

r.post('/register/verify', wrap(async (req, res) => {
  const d = z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).parse(req.body);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('SELECT * FROM registration_otps WHERE id=$1 AND consumed_at IS NULL FOR UPDATE', [d.challengeId]);
    const challenge = result.rows[0];
    if (!challenge || new Date(challenge.expires_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This verification code expired. Request a new code.' });
    }
    if (challenge.attempts >= 5) {
      await client.query('ROLLBACK');
      return res.status(429).json({ error: 'Too many incorrect codes. Request a new verification code.' });
    }
    if (!(await bcrypt.compare(d.code, challenge.code_hash))) {
      await client.query('UPDATE registration_otps SET attempts=attempts+1 WHERE id=$1', [d.challengeId]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'That verification code is incorrect.' });
    }
    const duplicate = await client.query('SELECT id FROM users WHERE email=lower($1) OR phone=$2 LIMIT 1', [challenge.email, challenge.phone]);
    if (duplicate.rows[0]) {
      await client.query('UPDATE registration_otps SET consumed_at=now() WHERE id=$1', [d.challengeId]);
      await client.query('COMMIT');
      return res.status(409).json({ error: 'This email or phone number is already registered. Sign in instead.' });
    }
    const inserted = await client.query(
      `INSERT INTO users (role,full_name,phone,email,email_verified,phone_verified,password_hash,city,property_type,looking_for,onboarding)
       VALUES ($1,$2,$3,lower($4),$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [challenge.role,challenge.full_name,challenge.phone,challenge.email,challenge.channel==='email',challenge.channel==='phone',challenge.password_hash,challenge.city,challenge.property_type,challenge.looking_for,challenge.role==='landlord'?'pending':'approved']);
    const u = inserted.rows[0];
    await client.query('UPDATE registration_otps SET consumed_at=now() WHERE id=$1', [d.challengeId]);
    await client.query('COMMIT');
    res.status(201).json({ token: signToken({ id: u.id, role: u.role }), user: publicUser(u) });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

r.post('/login', wrap(async (req, res) => {
  const d = z.object({ role, identifier: z.string().trim().min(3), password: z.string().min(1) }).parse(req.body);
  const users = await query(
    `SELECT * FROM users WHERE role=$2 AND status='active' AND
      ((email=lower($1) AND email_verified=true) OR (phone=$1 AND phone_verified=true)) LIMIT 2`, [d.identifier, d.role]);
  if (users.length > 1) return res.status(409).json({ error: 'This phone number is linked to multiple accounts. Sign in with email.' });
  const u = users[0];
  if (!u || !(await bcrypt.compare(d.password, u.password_hash))) {
    return res.status(401).json({ error: 'Email/phone or password is incorrect.' });
  }
  res.json({ token: signToken({ id: u.id, role: u.role }), user: publicUser(u) });
}));

r.post('/forgot-password', wrap(async (req, res) => {
  const d = z.object({
    role,
    channel: z.enum(['email', 'phone']),
    destination: z.string().trim().min(3).max(254),
  }).superRefine((value, ctx) => {
    if (value.channel === 'email' && !z.string().email().safeParse(value.destination).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid email address.', path: ['destination'] });
    }
    if (value.channel === 'phone' && !/^\+?[\d\s()-]{10,18}$/.test(value.destination)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid mobile number.', path: ['destination'] });
    }
  }).parse(req.body);
  const digits = d.destination.replace(/\D/g, '');
  const matches = d.channel === 'email'
    ? await query('SELECT id,email,phone FROM users WHERE email=lower($1) AND role=$2 AND status=$3 LIMIT 2', [d.destination, d.role, 'active'])
    : await query(`SELECT id,email,phone FROM users WHERE regexp_replace(phone,'[^0-9]','','g')=$1 AND role=$2 AND status=$3 LIMIT 2`, [digits, d.role, 'active']);
  const u = matches.length === 1 ? matches[0] : null;
  if (!u) return res.json({ message: resetMessage });

  const [recent] = await query(
    `SELECT id FROM password_reset_tokens
     WHERE user_id = $1 AND created_at > now() - interval '1 minute' LIMIT 1`,
    [u.id],
  );
  if (recent) return res.json({ message: resetMessage });

  await query('UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [u.id]);
  const token = String(randomInt(100000, 1000000));
  const tokenHash = createHash('sha256').update(token).digest('hex');
  await query(
    `INSERT INTO password_reset_tokens (user_id, role, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + interval '10 minutes')`,
    [u.id, d.role, tokenHash],
  );

  try {
    await sendRegistrationOtp(d.channel, d.channel === 'email' ? u.email : u.phone, token);
  } catch (err) {
    await query('UPDATE password_reset_tokens SET used_at=now() WHERE user_id=$1 AND token_hash=$2', [u.id, tokenHash]);
    throw err;
  }
  res.json({ message: resetMessage });
}));

r.post('/reset-password', wrap(async (req, res) => {
  const d = z.object({
    role,
    token: z.string().min(1).optional(),
    otp: z.string().regex(/^\d{6}$/).optional(),
    channel: z.enum(['email', 'phone']).optional(),
    destination: z.string().trim().min(3).max(254).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
  }).refine((v) => Boolean(v.token) !== Boolean(v.otp) && (!v.otp || Boolean(v.channel && v.destination)), {
    message: 'Enter a reset link token or a six-digit OTP.', path: ['otp'],
  }).refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match.', path: ['confirmPassword'],
  }).parse(req.body);

  if (d.channel === 'email' && d.destination && !z.string().email().safeParse(d.destination).success) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (d.channel === 'phone' && d.destination && !/^\+?[\d\s()-]{10,18}$/.test(d.destination)) {
    return res.status(400).json({ error: 'Enter a valid mobile number.' });
  }
  const suppliedCode = d.otp ?? d.token!;
  const tokenHash = createHash('sha256').update(suppliedCode).digest('hex');
  const passwordHash = await bcrypt.hash(d.password, 10);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let reset: any;
    if (d.otp && d.channel && d.destination) {
      const digits = d.destination.replace(/\D/g, '');
      const users = d.channel === 'email'
        ? await client.query('SELECT id FROM users WHERE email=lower($1) AND role=$2 AND status=$3 LIMIT 2', [d.destination, d.role, 'active'])
        : await client.query(`SELECT id FROM users WHERE regexp_replace(phone,'[^0-9]','','g')=$1 AND role=$2 AND status=$3 LIMIT 2`, [digits, d.role, 'active']);
      if (users.rows.length === 1) {
        const pending = await client.query(
          `SELECT id,user_id,token_hash,attempts FROM password_reset_tokens
            WHERE user_id=$1 AND role=$2 AND used_at IS NULL AND expires_at>now()
            ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [users.rows[0].id, d.role]);
        reset = pending.rows[0];
        if (reset && Number(reset.attempts) >= 5) {
          await client.query('UPDATE password_reset_tokens SET used_at=now() WHERE id=$1', [reset.id]);
          reset = null;
        } else if (reset && reset.token_hash !== tokenHash) {
          await client.query('UPDATE password_reset_tokens SET attempts=attempts+1 WHERE id=$1', [reset.id]);
          await client.query('COMMIT');
          return res.status(400).json({ error: 'This OTP is invalid or has expired. Request a new OTP.' });
        }
      }
    } else {
      const result = await client.query(
        `SELECT id, user_id, attempts FROM password_reset_tokens
         WHERE token_hash = $1 AND role = $2 AND used_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [tokenHash, d.role],
      );
      reset = result.rows[0];
    }
    if (!reset) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This OTP or password reset link is invalid or has expired. Request a new OTP.' });
    }
    if (Number(reset.attempts) >= 5) {
      await client.query('UPDATE password_reset_tokens SET used_at=now() WHERE id=$1', [reset.id]);
      await client.query('COMMIT');
      return res.status(400).json({ error: 'This OTP or password reset link is invalid or has expired. Request a new OTP.' });
    }

    const updated = await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, reset.user_id]);
    if (!updated.rowCount) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This OTP or password reset link is invalid or has expired. Request a new OTP.' });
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
    profileImage: z.string().max(700_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/).optional(),
  }).parse(req.body);
  const [u] = await query(
    'UPDATE users SET full_name=$1, email=lower($2), phone=$3, profile_image=COALESCE($4,profile_image) WHERE id=$5 RETURNING *',
    [d.fullName, d.email, d.phone, d.profileImage ?? null, req.user!.id],
  );
  if (req.user!.role === 'tenant' && d.fullName.trim() && d.email.trim() && d.phone.trim()) await awardRewardPoints(req.user!.id,'personal-details','complete',100);
  const [updatedUser] = await query('SELECT * FROM users WHERE id=$1',[req.user!.id]);
  res.json(publicUser(updatedUser ?? u));
}));

r.get('/me/documents', requireAuth, wrap(async (req, res) => {
  res.json(await query('SELECT id,name,document_type,mime_type,data_url,created_at FROM profile_documents WHERE user_id=$1 ORDER BY created_at DESC', [req.user!.id]));
}));

r.post('/me/documents', requireAuth, wrap(async (req, res) => {
  const d = z.object({
    name: z.string().trim().min(1).max(160), documentType: z.string().trim().min(2).max(60),
    mimeType: z.enum(['application/pdf','image/jpeg','image/png','image/webp']),
    dataUrl: z.string().max(700_000).regex(/^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+/=]+$/),
  }).parse(req.body);
  if (!d.dataUrl.startsWith(`data:${d.mimeType};base64,`)) return res.status(400).json({ error: 'The file type does not match the selected document.' });
  const [document] = await query(
    `INSERT INTO profile_documents (user_id,name,document_type,mime_type,data_url) VALUES ($1,$2,$3,$4,$5)
     RETURNING id,name,document_type,mime_type,created_at`, [req.user!.id,d.name,d.documentType,d.mimeType,d.dataUrl]);
  if (req.user!.role === 'tenant') await awardRequiredDocumentPoints(req.user!.id);
  res.status(201).json(document);
}));

export default r;
