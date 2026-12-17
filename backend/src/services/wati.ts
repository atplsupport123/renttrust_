import { getThirdPartySetting } from './thirdPartySettings';

export type WatiTemplateResult = { providerId: string | null; response: any };

const cleanNumber = (raw: string) => {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
};

/** Send one approved WATI V3 template and reject provider-level failures as well as HTTP errors. */
export async function sendWatiTemplate(phone: string, templateName: string, parameters: Array<{ name: string; value: string }>, broadcastName?: string): Promise<WatiTemplateResult> {
  const setting = await getThirdPartySetting('wati');
  if (!setting?.enabled) throw new Error('Enable and save WATI settings before sending WhatsApp messages.');
  const endpoint = String(setting.config.apiEndpoint ?? '').trim().replace(/\/+$/, '');
  const token = setting.secrets.accessToken;
  if (!endpoint || !token || !templateName.trim()) throw new Error('Complete the WATI endpoint, access token, and template name.');
  const url = new URL(endpoint);
  if (url.protocol !== 'https:') throw new Error('WATI API endpoint must use HTTPS.');
  const target = cleanNumber(phone);
  if (target.length < 10 || target.length > 15) throw new Error('Enter a WhatsApp number with its country code.');
  const payload: any = {
    template_name: templateName.trim(),
    broadcast_name: (broadcastName || setting.config.broadcastName || 'Renttrust').trim(),
    recipients: [{ target, custom_params: parameters.map((p) => ({ name: p.name, value: String(p.value) })) }],
  };
  const channel = String(setting.config.channelNumber ?? '').trim();
  if (channel) payload.channel = channel;
  const response = await fetch(`${endpoint}/api/ext/v3/messageTemplates/send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const result: any = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false || result.error) {
    throw new Error(String(result.message ?? result.error ?? `WATI returned HTTP ${response.status}.`));
  }
  const recipientResults = Array.isArray(result.recipients) ? result.recipients : [];
  const failed = recipientResults.find((r: any) => r.success === false || r.error);
  if (failed) throw new Error(String(failed.message ?? failed.error ?? 'WATI could not send to this WhatsApp number.'));
  return { providerId: result.broadcast_id ? String(result.broadcast_id) : null, response: result };
}

export function watiWebhookUrl(publicApiUrl: string, secret: string) {
  return `${publicApiUrl.replace(/\/+$/, '').replace(/\/api$/i, '')}/api/webhooks/wati?key=${encodeURIComponent(secret)}`;
}
