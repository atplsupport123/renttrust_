import { createHmac, timingSafeEqual } from 'crypto';
import { pool, query } from '../db/pool';
import { config } from '../config';
import { decryptSetting } from './thirdPartySettings';
import { awardRewardPoints } from './rewards';

export type RazorpayCredentials = { keyId: string; keySecret: string; mode: 'test' | 'live'; title: string };

/** Keys saved by the admin in Payment Gateway settings win; .env keys are the fallback. */
export async function razorpayCredentials(): Promise<RazorpayCredentials | null> {
  const [row] = await query('SELECT enabled,mode,title,api_key_encrypted,api_secret_encrypted FROM payment_gateway_settings WHERE id=$1', ['razorpay']);
  if (row?.enabled && row.api_key_encrypted && row.api_secret_encrypted) {
    return { keyId: decryptSetting(row.api_key_encrypted), keySecret: decryptSetting(row.api_secret_encrypted), mode: row.mode, title: row.title };
  }
  if (config.razorpayKeyId && config.razorpayKeySecret) {
    return { keyId: config.razorpayKeyId, keySecret: config.razorpayKeySecret, mode: config.razorpayKeyId.startsWith('rzp_live_') ? 'live' : 'test', title: 'Razorpay' };
  }
  return null;
}

export function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

export const hmacHex = (secret: string, data: string | Buffer) => createHmac('sha256', secret).update(data).digest('hex');

export async function createRazorpayOrder(creds: RazorpayCredentials, amountPaise: number, receipt: string, notes: Record<string, string>) {
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, notes }),
  });
  const body: any = await response.json().catch(() => ({}));
  if (!response.ok || !body.id) {
    console.error('[razorpay] order failed', response.status, body?.error?.description ?? body);
    const err: any = new Error(response.status === 401
      ? 'Online payment is temporarily unavailable. Please pay by UPI and upload the screenshot.'
      : 'Could not start the online payment. Please try again.');
    err.status = 502;
    throw err;
  }
  return body as { id: string; amount: number; currency: string };
}

/**
 * Mark an order and its rent payment as paid. Safe to call more than once
 * (checkout callback and webhook both arrive): only the first call changes data.
 */
export async function markOrderPaid(providerOrderId: string, providerPaymentId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [order] } = await client.query('SELECT * FROM gateway_orders WHERE provider_order_id=$1 FOR UPDATE', [providerOrderId]);
    if (!order) { await client.query('ROLLBACK'); return { found: false as const }; }
    if (order.status === 'paid') { await client.query('COMMIT'); return { found: true as const, alreadyPaid: true, paymentId: order.payment_id }; }
    await client.query(`UPDATE gateway_orders SET status='paid', provider_payment_id=$2, paid_at=now(), failure_reason=NULL WHERE id=$1`, [order.id, providerPaymentId]);
    const { rows: [payment] } = await client.query(
      `UPDATE payments SET status='paid', paid_on=CURRENT_DATE, mode='Razorpay', gateway='razorpay', txn_id=$2, late_fee=$3,
              receipt_no=COALESCE(receipt_no, 'RC-' || lpad((floor(random()*9000)+1000)::int::text,4,'0'))
        WHERE id=$1 AND status<>'paid'
        RETURNING id, receipt_no, tenancy_id, tenant_id, CURRENT_DATE <= COALESCE(due_on, created_at::date) AS on_time`,
      [order.payment_id, providerPaymentId, order.late_fee]);
    if (payment?.tenancy_id) await client.query(`UPDATE tenancies SET status='active' WHERE id=$1 AND status='overdue'`, [payment.tenancy_id]);
    await client.query('COMMIT');
    if (payment?.tenant_id) await awardRewardPoints(payment.tenant_id, 'payment', payment.id, payment.on_time ? 10 : -10);
    return { found: true as const, alreadyPaid: false, paymentId: order.payment_id, receiptNo: payment?.receipt_no ?? null };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function markOrderFailed(providerOrderId: string, reason: string) {
  await query(`UPDATE gateway_orders SET status='failed', failure_reason=$2 WHERE provider_order_id=$1 AND status='created'`, [providerOrderId, reason.slice(0, 500)]);
}
