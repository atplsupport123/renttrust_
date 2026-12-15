import express, { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { query } from '../db/pool';
import { config } from '../config';
import { signToken, wrap } from '../middleware/auth';
import { getThirdPartySetting } from '../services/thirdPartySettings';

/**
 * Social sign-in for tenants and landlords.
 *   1. Frontend sends the browser to  GET /api/auth/{google|facebook|apple}/start?role=tenant
 *   2. The provider sends it back to   /api/auth/{provider}/callback  (Apple uses POST)
 *   3. We redirect to  FRONTEND_URL/auth/social#token=...  (or #error=...)
 * Client IDs and secrets come from the admin's Third-party settings.
 */
const r = Router();
type Provider = 'google' | 'facebook' | 'apple';
const providers: Provider[] = ['google', 'facebook', 'apple'];
const socialRole = z.enum(['tenant', 'landlord']);

type Profile = { providerUserId: string; email: string; name: string };

async function settings(provider: Provider) {
  const s = await getThirdPartySetting(`${provider}-login`);
  if (!s?.enabled) return null;
  const callbackUri = String(s.config.callbackUri || `${config.publicApiUrl.replace(/\/$/, '')}/api/auth/${provider}/callback`);
  return { clientId: String(s.config.clientId ?? ''), callbackUri, config: s.config, secrets: s.secrets };
}

const signState = (provider: Provider, role: string) =>
  jwt.sign({ k: 'oauth', p: provider, role, n: randomBytes(8).toString('hex') }, config.jwtSecret, { expiresIn: '10m' });

function readState(state: unknown, provider: Provider) {
  try {
    const s = jwt.verify(String(state ?? ''), config.jwtSecret) as any;
    return s.k === 'oauth' && s.p === provider ? socialRole.parse(s.role) : null;
  } catch {
    return null;
  }
}

const frontend = (hash: Record<string, string>) =>
  `${config.frontendUrl.replace(/\/$/, '')}/auth/social#${new URLSearchParams(hash).toString()}`;
const fail = (res: Response, message: string) => res.redirect(frontend({ error: message }));

/** Apple's client_secret is a short JWT signed with the team's private key. */
function appleClientSecret(cfg: Record<string, any>, privateKey: string, clientId: string) {
  return jwt.sign({}, privateKey.replace(/\\n/g, '\n'), {
    algorithm: 'ES256', expiresIn: '5m', audience: 'https://appleid.apple.com',
    issuer: String(cfg.teamId), subject: clientId, keyid: String(cfg.keyId),
  });
}

async function postForm(url: string, form: Record<string, string>) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });
  const body: any = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error_description ?? body.error?.message ?? body.error ?? 'Token exchange failed');
  return body;
}

async function fetchProfile(provider: Provider, code: string, s: NonNullable<Awaited<ReturnType<typeof settings>>>, extra: any): Promise<Profile> {
  if (provider === 'google') {
    const token = await postForm('https://oauth2.googleapis.com/token', {
      code, client_id: s.clientId, client_secret: s.secrets.clientSecret, redirect_uri: s.callbackUri, grant_type: 'authorization_code',
    });
    const info: any = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` } })).json();
    if (!info.sub || !info.email || info.email_verified !== true) throw new Error('Your Google account has no verified email.');
    return { providerUserId: info.sub, email: info.email, name: info.name ?? info.email.split('@')[0] };
  }
  if (provider === 'facebook') {
    const tokenUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
    tokenUrl.search = new URLSearchParams({ client_id: s.clientId, client_secret: s.secrets.clientSecret, redirect_uri: s.callbackUri, code }).toString();
    const token: any = await (await fetch(tokenUrl)).json();
    if (!token.access_token) throw new Error(token.error?.message ?? 'Facebook sign-in failed.');
    const info: any = await (await fetch(`https://graph.facebook.com/v19.0/me?fields=id,name,email&access_token=${encodeURIComponent(token.access_token)}`)).json();
    if (!info.id || !info.email) throw new Error('Allow Renttrust to see your Facebook email address to continue.');
    return { providerUserId: info.id, email: info.email, name: info.name ?? info.email.split('@')[0] };
  }
  // Apple. The id_token comes straight from Apple's token endpoint over TLS,
  // so its claims can be read without separately checking the signature.
  const token = await postForm('https://appleid.apple.com/auth/token', {
    code, client_id: s.clientId, client_secret: appleClientSecret(s.config, s.secrets.privateKey, s.clientId),
    redirect_uri: s.callbackUri, grant_type: 'authorization_code',
  });
  const claims: any = jwt.decode(token.id_token);
  if (!claims?.sub || claims.aud !== s.clientId || !claims.email || String(claims.email_verified) !== 'true') throw new Error('Your Apple ID has no verified email.');
  let name = claims.email.split('@')[0];
  try { // Apple sends the name only on the very first sign-in, in the form post.
    const u = typeof extra?.user === 'string' ? JSON.parse(extra.user) : null;
    if (u?.name) name = [u.name.firstName, u.name.lastName].filter(Boolean).join(' ') || name;
  } catch { /* keep the email-based name */ }
  return { providerUserId: claims.sub, email: claims.email, name };
}

async function findOrCreateUser(provider: Provider, profile: Profile, role: 'tenant' | 'landlord') {
  const email = profile.email.toLowerCase();
  const [linked] = await query(
    `SELECT u.* FROM oauth_accounts o JOIN users u ON u.id=o.user_id WHERE o.provider=$1 AND o.provider_user_id=$2`, [provider, profile.providerUserId]);
  let user = linked;
  if (!user) {
    const [existing] = await query('SELECT * FROM users WHERE email=$1', [email]);
    if (existing && existing.role !== role) throw new Error(`This email is registered as a ${existing.role}. Sign in as a ${existing.role} instead.`);
    user = existing;
    if (!user) {
      // Social accounts have no password; store a random one so password login is impossible until reset.
      const hash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
      [user] = await query(
        `INSERT INTO users (role,full_name,phone,email,email_verified,phone_verified,password_hash,onboarding)
         VALUES ($1,$2,'',$3,true,false,$4,$5) RETURNING *`,
        [role, profile.name.slice(0, 120), email, hash, role === 'landlord' ? 'pending' : 'approved']);
    } else if (!user.email_verified) {
      await query('UPDATE users SET email_verified=true WHERE id=$1', [user.id]);
    }
    await query(
      `INSERT INTO oauth_accounts (provider,provider_user_id,user_id,email) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
      [provider, profile.providerUserId, user.id, email]);
  }
  if (user.role !== role) throw new Error(`This account is a ${user.role} account. Sign in as a ${user.role} instead.`);
  if (user.status !== 'active') throw new Error('This account is not active. Contact support.');
  return user;
}

/** Which buttons to show on the sign-in page. */
r.get('/social/providers', wrap(async (_req, res) => {
  const out: Record<string, boolean> = {};
  for (const p of providers) out[p] = !!(await settings(p).catch(() => null));
  res.json(out);
}));

r.get('/:provider/start', wrap(async (req, res) => {
  const provider = z.enum(['google', 'facebook', 'apple']).safeParse(req.params.provider);
  const role = socialRole.safeParse(req.query.role);
  if (!provider.success) return res.status(404).json({ error: 'Not found.' });
  if (!role.success) return fail(res, 'Choose tenant or landlord before using social sign-in.');
  const s = await settings(provider.data);
  if (!s) return fail(res, 'This sign-in option is not available yet.');
  const state = signState(provider.data, role.data);
  const url = {
    google: new URL('https://accounts.google.com/o/oauth2/v2/auth'),
    facebook: new URL('https://www.facebook.com/v19.0/dialog/oauth'),
    apple: new URL('https://appleid.apple.com/auth/authorize'),
  }[provider.data];
  const params: Record<string, string> = { client_id: s.clientId, redirect_uri: s.callbackUri, response_type: 'code', state };
  if (provider.data === 'google') Object.assign(params, { scope: 'openid email profile', prompt: 'select_account' });
  if (provider.data === 'facebook') params.scope = 'email,public_profile';
  if (provider.data === 'apple') Object.assign(params, { scope: 'name email', response_mode: 'form_post' });
  url.search = new URLSearchParams(params).toString();
  res.redirect(url.toString());
}));

const callback = (provider: Provider) => wrap(async (req, res) => {
  const input = req.method === 'POST' ? req.body ?? {} : req.query;
  if (input.error) return fail(res, input.error === 'access_denied' || input.error === 'user_cancelled_authorize' ? 'Sign-in was cancelled.' : 'Sign-in failed. Try again.');
  const role = readState(input.state, provider);
  if (!role) return fail(res, 'Your sign-in session expired. Try again.');
  if (typeof input.code !== 'string') return fail(res, 'Sign-in failed. Try again.');
  const s = await settings(provider);
  if (!s) return fail(res, 'This sign-in option is not available yet.');
  try {
    const profile = await fetchProfile(provider, input.code, s, input);
    const user = await findOrCreateUser(provider, profile, role);
    res.redirect(frontend({ token: signToken({ id: user.id, role: user.role }), role: user.role }));
  } catch (error: any) {
    console.error(`[oauth ${provider}]`, error?.message ?? error);
    fail(res, error?.message ?? 'Sign-in failed. Try again.');
  }
});

r.get('/google/callback', callback('google'));
r.get('/facebook/callback', callback('facebook'));
r.post('/apple/callback', express.urlencoded({ extended: false }), callback('apple'));

export default r;
