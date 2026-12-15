import { query } from '../db/pool';
import { config } from '../config';
import { getThirdPartySetting } from './thirdPartySettings';

type WhatsappConfig = { accountSid: string; authToken: string; from: string; contentSid?: string };
type ReminderKind = 'due_soon' | 'due_today' | 'overdue' | 'manual';

/** Admin's "whatsapp" third-party setting wins; .env Twilio values are the fallback. */
async function whatsappConfig(): Promise<WhatsappConfig | null> {
  const saved = await getThirdPartySetting('whatsapp').catch(() => null);
  if (saved?.enabled && saved.config.accountSid && saved.config.fromNumber && saved.secrets.authToken) {
    return { accountSid: String(saved.config.accountSid), authToken: saved.secrets.authToken, from: String(saved.config.fromNumber), contentSid: saved.config.contentSid ? String(saved.config.contentSid) : undefined };
  }
  if (config.twilioAccountSid && config.twilioAuthToken && config.twilioWhatsappFrom) {
    return { accountSid: config.twilioAccountSid, authToken: config.twilioAuthToken, from: config.twilioWhatsappFrom };
  }
  return null;
}

const toWhatsapp = (phone: string) => {
  const digits = phone.replace(/[^\d+]/g, '');
  const e164 = /^\d{10}$/.test(digits) ? `+91${digits}` : digits.startsWith('+') ? digits : `+${digits}`;
  return `whatsapp:${e164}`;
};

const rupees = (n: number) => `₹${Number(n).toLocaleString('en-IN')}`;

function messageText(kind: ReminderKind, r: any) {
  const due = r.due_on ? new Date(r.due_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'soon';
  const total = rupees(r.total_due);
  const greeting = `Hi ${String(r.tenant_name).split(' ')[0]},`;
  if (kind === 'overdue') return `${greeting} your ${r.for_label} of ${total} for ${r.property ?? 'your room'} was due on ${due} and is now overdue. Please pay in the Renttrust app to avoid further late fees.`;
  if (kind === 'due_today') return `${greeting} your ${r.for_label} of ${total} for ${r.property ?? 'your room'} is due today. Pay in the Renttrust app to keep your on-time streak.`;
  return `${greeting} a reminder that your ${r.for_label} of ${total} for ${r.property ?? 'your room'} is due on ${due}. You can pay in the Renttrust app.`;
}

export async function sendWhatsapp(phone: string, text: string, variables?: Record<string, string>) {
  const wa = await whatsappConfig();
  if (!wa) {
    if (config.nodeEnv === 'production') throw new Error('WhatsApp delivery is not configured.');
    console.info(`[whatsapp] ${toWhatsapp(phone)}: ${text}`);
    return { status: 'logged' as const, providerId: null };
  }
  const form = new URLSearchParams({ To: toWhatsapp(phone), From: wa.from.startsWith('whatsapp:') ? wa.from : `whatsapp:${wa.from}` });
  // Messages that start a conversation need a WhatsApp-approved template (Twilio Content SID).
  if (wa.contentSid && variables) { form.set('ContentSid', wa.contentSid); form.set('ContentVariables', JSON.stringify(variables)); }
  else form.set('Body', text);
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${wa.accountSid}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${wa.accountSid}:${wa.authToken}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const body: any = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message ?? 'WhatsApp message could not be sent.');
  return { status: 'sent' as const, providerId: String(body.sid ?? '') };
}

const DUE_SQL = `
  SELECT p.id, p.for_label, p.amount, p.due_on, p.status, p.landlord_id, u.full_name AS tenant_name, u.phone, pr.name AS property,
         p.amount + CASE WHEN p.status='overdue' AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)+COALESCE(policy.grace_days,0)
                         THEN COALESCE(policy.late_fee,0) ELSE 0 END AS total_due,
         CASE WHEN p.status='overdue' OR p.due_on < CURRENT_DATE THEN 'overdue'
              WHEN p.due_on = CURRENT_DATE THEN 'due_today' ELSE 'due_soon' END AS kind
    FROM payments p
    JOIN users u ON u.id=p.tenant_id
    LEFT JOIN tenancies t ON t.id=p.tenancy_id
    LEFT JOIN properties pr ON pr.id=t.property_id
    LEFT JOIN landlord_payment_policies policy ON policy.landlord_id=p.landlord_id`;

async function sendForRow(row: any, kind: ReminderKind) {
  try {
    const result = await sendWhatsapp(row.phone, messageText(kind === 'manual' ? row.kind : kind, row), {
      1: String(row.tenant_name).split(' ')[0], 2: rupees(row.total_due), 3: row.for_label,
      4: row.due_on ? new Date(row.due_on).toLocaleDateString('en-IN') : '',
    });
    await query('INSERT INTO payment_reminders (payment_id,kind,status,provider_id) VALUES ($1,$2,$3,$4)', [row.id, kind, result.status, result.providerId]);
    return { paymentId: row.id, status: result.status };
  } catch (error: any) {
    await query('INSERT INTO payment_reminders (payment_id,kind,status,error) VALUES ($1,$2,$3,$4)', [row.id, kind, 'failed', String(error?.message ?? error).slice(0, 500)]);
    return { paymentId: row.id, status: 'failed' as const, error: String(error?.message ?? error) };
  }
}

/**
 * Send automatic reminders: 3 days before the due date, on the due date, and
 * every 3 days while overdue (at most 5 overdue reminders). Each kind is sent
 * at most once per day per payment.
 */
export async function runRentReminders() {
  const rows = await query(`${DUE_SQL}
   WHERE p.removed_at IS NULL AND p.tenant_id IS NOT NULL AND u.status='active' AND length(regexp_replace(u.phone,'\\D','','g')) >= 10
     AND p.status IN ('upcoming','overdue','pending') AND p.due_on IS NOT NULL AND p.due_on <= CURRENT_DATE + 3`);
  const results = [];
  for (const row of rows) {
    const kind = row.kind as ReminderKind;
    const [recent] = await query(
      `SELECT COUNT(*) FILTER (WHERE sent_at > now() - $3::interval)::int AS recent,
              COUNT(*) FILTER (WHERE kind='overdue')::int AS overdue_total
         FROM payment_reminders WHERE payment_id=$1 AND kind=$2 AND status<>'failed'`,
      [row.id, kind, kind === 'overdue' ? '3 days' : '20 hours']);
    if (recent.recent > 0) continue;
    if (kind === 'due_soon' && (await query(`SELECT 1 FROM payment_reminders WHERE payment_id=$1 AND kind='due_soon' AND status<>'failed'`, [row.id])).length) continue;
    if (kind === 'overdue' && recent.overdue_total >= 5) continue;
    results.push(await sendForRow(row, kind));
  }
  return { checked: rows.length, sent: results.filter((r) => r.status !== 'failed').length, failed: results.filter((r) => r.status === 'failed').length, results };
}

/** Landlord taps "Remind" on one payment. Limited to once an hour. */
export async function sendManualReminder(paymentId: string, landlordId: string) {
  const [row] = await query(`${DUE_SQL}
   WHERE p.id=$1 AND p.landlord_id=$2 AND p.removed_at IS NULL AND p.tenant_id IS NOT NULL AND p.status IN ('upcoming','overdue','pending')`, [paymentId, landlordId]);
  if (!row) return { error: 'Payment not found or already paid.', status: 404 };
  if (!row.phone || row.phone.replace(/\D/g, '').length < 10) return { error: 'This tenant has no phone number on file.', status: 400 };
  const [recent] = await query(`SELECT 1 FROM payment_reminders WHERE payment_id=$1 AND kind='manual' AND status<>'failed' AND sent_at > now() - interval '1 hour'`, [paymentId]);
  if (recent) return { error: 'A reminder was already sent in the last hour.', status: 429 };
  const result = await sendForRow(row, 'manual');
  return result.status === 'failed' ? { error: result.error ?? 'Reminder could not be sent.', status: 502 } : { ok: true, status: 200 };
}

let timer: NodeJS.Timeout | null = null;
export function startReminderScheduler() {
  if (!config.remindersEnabled || timer) return;
  const run = () => runRentReminders()
    .then((r) => { if (r.sent || r.failed) console.info(`[reminders] sent ${r.sent}, failed ${r.failed}`); })
    .catch((e) => console.error('[reminders]', e?.message ?? e));
  setTimeout(run, 30_000).unref();
  timer = setInterval(run, Math.max(5, config.reminderIntervalMinutes) * 60_000);
  timer.unref();
}
