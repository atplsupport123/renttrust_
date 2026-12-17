import 'dotenv/config';

const localFrontendUrl = 'http://localhost:5173';
const deployedUrl = process.env.RENDER_EXTERNAL_URL;

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://renttrust:renttrust@localhost:5432/renttrust',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret',
  ownerInviteCode: process.env.OWNER_INVITE_CODE ?? 'RT-OWNER-2026',
  corsOrigin: process.env.CORS_ORIGIN ?? deployedUrl ?? localFrontendUrl,
  frontendUrl: process.env.FRONTEND_URL ?? deployedUrl ?? localFrontendUrl,
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPassword: process.env.SMTP_PASSWORD ?? '',
  smtpFrom: process.env.SMTP_FROM ?? '',
  gstSupplierName: process.env.GST_SUPPLIER_NAME ?? 'Renttrust',
  gstSupplierAddress: process.env.GST_SUPPLIER_ADDRESS ?? '',
  gstSupplierGstin: process.env.GST_SUPPLIER_GSTIN ?? '',
  gstSupplierState: process.env.GST_SUPPLIER_STATE ?? '',
  gstSupplierStateCode: process.env.GST_SUPPLIER_STATE_CODE ?? '',
  paymentSettingsEncryptionKey: process.env.PAYMENT_SETTINGS_ENCRYPTION_KEY ?? '',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  publicApiUrl: process.env.PUBLIC_API_URL ?? deployedUrl ?? `http://localhost:${process.env.PORT ?? 4000}`,
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  uploadMaxBytes: Number(process.env.UPLOAD_MAX_MB ?? 5) * 1024 * 1024,
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? '',
  remindersEnabled: process.env.REMINDERS_ENABLED !== 'false',
  reminderIntervalMinutes: Number(process.env.REMINDER_INTERVAL_MINUTES ?? 60),
  kycWebhookSecret: process.env.KYC_WEBHOOK_SECRET ?? '',
};

export function paymentEncryptionKey(): Buffer {
  const value = config.paymentSettingsEncryptionKey.trim();
  const key = /^[\da-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
  if (key.length !== 32) throw new Error('PAYMENT_SETTINGS_ENCRYPTION_KEY must encode a 32-byte key as hexadecimal or base64.');
  return key;
}
