import { createDecipheriv } from 'crypto';
import { query } from '../db/pool';
import { config } from '../config';

export type ThirdPartySetting = { enabled: boolean; config: Record<string, any>; secrets: Record<string, string> };

export function decryptSetting(value: string): string {
  const [ivHex, tagHex, encryptedHex] = value.split(':');
  const key = Buffer.from(config.paymentSettingsEncryptionKey, 'hex');
  if (key.length !== 32 || !ivHex || !tagHex || !encryptedHex) throw new Error('Third-party settings encryption is unavailable.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(encryptedHex, 'hex')), decipher.final()]).toString('utf8');
}

export async function getThirdPartySetting(provider: string): Promise<ThirdPartySetting | null> {
  const [row] = await query('SELECT enabled,config,secret_data FROM third_party_settings WHERE provider=$1', [provider]);
  if (!row) return null;
  const stored = typeof row.secret_data === 'string' ? JSON.parse(row.secret_data) : row.secret_data;
  const secrets = Object.fromEntries(Object.entries(stored ?? {}).map(([key, value]) => [key, decryptSetting(String(value))]));
  return { enabled: !!row.enabled, config: typeof row.config === 'string' ? JSON.parse(row.config) : row.config ?? {}, secrets };
}
