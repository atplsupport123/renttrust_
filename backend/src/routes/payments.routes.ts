import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { config } from '../config';
import { requireAuth, requireRole, wrap } from '../middleware/auth';
import { createRazorpayOrder, hmacHex, markOrderFailed, markOrderPaid, razorpayCredentials, safeEqualHex } from '../services/razorpay';

const r = Router();

/** What the frontend needs to show the Razorpay button. Never returns the secret. */
r.get('/razorpay/config', requireAuth, wrap(async (_req, res) => {
  const creds = await razorpayCredentials();
  res.json(creds ? { enabled: true, keyId: creds.keyId, mode: creds.mode, title: creds.title } : { enabled: false });
}));

/**
 * Start paying one of the tenant's dues. The amount (rent + any late fee) is
 * worked out here, never taken from the client.
 * Body: { paymentId }. Returns options for Razorpay Checkout.
 */
r.post('/razorpay/order', requireAuth, requireRole('tenant'), wrap(async (req, res) => {
  const { paymentId } = z.object({ paymentId: z.string().uuid() }).parse(req.body);
  const creds = await razorpayCredentials();
  if (!creds) return res.status(503).json({ error: 'Online payment is not available yet. Pay by UPI and upload the screenshot.' });

  const [due] = await query(
    `SELECT p.id, p.amount, p.for_label,
            COALESCE(p.late_fee_override,CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0)
                 THEN COALESCE(policy.late_fee,0) ELSE 0 END) AS late_fee
       FROM payments p LEFT JOIN landlord_payment_policies policy ON policy.landlord_id=p.landlord_id
      WHERE p.id=$1 AND p.tenant_id=$2 AND p.removed_at IS NULL AND p.status IN ('overdue','upcoming','pending','failed')`,
    [paymentId, req.user!.id]);
  if (!due) return res.status(404).json({ error: 'That payment is not due or was already paid.' });

  const total = Number(due.amount) + Number(due.late_fee);
  const [user] = await query('SELECT full_name,email,phone FROM users WHERE id=$1', [req.user!.id]);
  const order = await createRazorpayOrder(creds, total * 100, due.id, { paymentId: due.id, tenantId: req.user!.id });
  await query(
    `INSERT INTO gateway_orders (payment_id,tenant_id,provider_order_id,amount_paise,late_fee,currency) VALUES ($1,$2,$3,$4,$5,$6)`,
    [due.id, req.user!.id, order.id, order.amount, due.late_fee, order.currency]);

  res.status(201).json({
    keyId: creds.keyId, orderId: order.id, amount: order.amount, currency: order.currency,
    name: 'Renttrust', description: due.for_label, lateFee: Number(due.late_fee),
    prefill: { name: user.full_name, email: user.email, contact: user.phone },
  });
}));

/** Called by the frontend from Razorpay Checkout's success handler. */
r.post('/razorpay/verify', requireAuth, requireRole('tenant'), wrap(async (req, res) => {
  const d = z.object({
    razorpay_order_id: z.string().min(1), razorpay_payment_id: z.string().min(1), razorpay_signature: z.string().min(1),
  }).parse(req.body);
  const creds = await razorpayCredentials();
  if (!creds) return res.status(503).json({ error: 'Online payment is not configured.' });
  const expected = hmacHex(creds.keySecret, `${d.razorpay_order_id}|${d.razorpay_payment_id}`);
  if (!safeEqualHex(expected, d.razorpay_signature)) return res.status(400).json({ error: 'We could not confirm this payment. If money was deducted, it will be updated automatically.' });
  const [order] = await query('SELECT tenant_id FROM gateway_orders WHERE provider_order_id=$1', [d.razorpay_order_id]);
  if (!order || order.tenant_id !== req.user!.id) return res.status(404).json({ error: 'Payment not found.' });
  const result = await markOrderPaid(d.razorpay_order_id, d.razorpay_payment_id);
  res.json({ ok: true, paymentId: result.found ? result.paymentId : null, receiptNo: result.found && !result.alreadyPaid ? result.receiptNo : undefined });
}));

/** Tenant reports that checkout was closed or failed, so the order is not left open. */
r.post('/razorpay/failed', requireAuth, requireRole('tenant'), wrap(async (req, res) => {
  const d = z.object({ razorpay_order_id: z.string().min(1), reason: z.string().max(500).optional() }).parse(req.body);
  await query(`UPDATE gateway_orders SET status='failed', failure_reason=$3 WHERE provider_order_id=$1 AND tenant_id=$2 AND status='created'`,
    [d.razorpay_order_id, req.user!.id, d.reason ?? 'Checkout closed']);
  res.json({ ok: true });
}));

/**
 * Razorpay webhook (Dashboard > Webhooks): events payment.captured, order.paid, payment.failed.
 * The body arrives raw (see app.ts) so the signature can be checked byte for byte.
 */
r.post('/razorpay/webhook', wrap(async (req, res) => {
  if (!config.razorpayWebhookSecret) return res.status(503).json({ error: 'Webhook secret is not configured.' });
  const raw: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const signature = String(req.headers['x-razorpay-signature'] ?? '');
  if (!signature || !safeEqualHex(hmacHex(config.razorpayWebhookSecret, raw), signature)) return res.status(400).json({ error: 'Invalid signature.' });
  let event: any;
  try { event = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).json({ error: 'Invalid JSON.' }); }

  const payment = event?.payload?.payment?.entity;
  const orderId = payment?.order_id ?? event?.payload?.order?.entity?.id;
  if (orderId && (event.event === 'payment.captured' || event.event === 'order.paid') && payment?.id) {
    await markOrderPaid(orderId, payment.id);
  } else if (orderId && event.event === 'payment.failed') {
    await markOrderFailed(orderId, payment?.error_description ?? 'Payment failed');
  }
  res.json({ ok: true });
}));

/** Payment attempts, for the tenant's own history or the admin. */
r.get('/razorpay/orders', requireAuth, requireRole('tenant', 'owner', 'staff'), wrap(async (req, res) => {
  const mine = req.user!.role === 'tenant';
  res.json(await query(
    `SELECT o.id, o.provider_order_id, o.provider_payment_id, o.amount_paise/100 AS amount, o.late_fee, o.status, o.failure_reason,
            o.created_at, o.paid_at, p.for_label, u.full_name AS tenant
       FROM gateway_orders o JOIN payments p ON p.id=o.payment_id JOIN users u ON u.id=o.tenant_id
      WHERE ($1::uuid IS NULL OR o.tenant_id=$1) ORDER BY o.created_at DESC LIMIT 200`, [mine ? req.user!.id : null]));
}));

export default r;
