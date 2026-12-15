export const BASE = import.meta.env.VITE_API_URL ?? '/api';
const TOKEN_KEY = 'rt_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T = any>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(BASE + path, {
    method: options.method ?? (options.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'Something went wrong. Try again.', res.status);
  return data as T;
}

export type UploadPurpose = 'payment-screenshot' | 'kyc-document' | 'kyc-selfie' | 'document' | 'property-image';
export interface UploadResult { id: string; url: string; mime_type: string; original_name: string }

/** Upload one file as the raw request body. Returns the stored file's id. */
export async function uploadFile(file: File, purpose: UploadPurpose): Promise<UploadResult> {
  const token = tokenStore.get();
  const res = await fetch(`${BASE}/uploads?purpose=${purpose}&name=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type || 'application/octet-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status === 413 ? 'That file is too large. The limit is 5 MB.' : data.error ?? 'Upload failed. Try again.', res.status);
  return data as UploadResult;
}

/** Turn a stored file path like /api/uploads/<id> into a short-lived link that works in <img> and new tabs. */
export async function fileLink(url: string): Promise<string> {
  if (!url.startsWith('/api/uploads/')) return url;
  const { url: signed } = await api<{ url: string }>(`${url.slice(4)}/link`);
  return BASE.replace(/\/api$/, '') + signed;
}
