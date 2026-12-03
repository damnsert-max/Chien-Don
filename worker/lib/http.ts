/** HTTP 回應工具與安全標頭 */
import type { Env } from './env';

export const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

/** HTML 頁面的 CSP（JSON-LD 使用 nonce，沒有其他行內 script） */
export function htmlCsp(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}'`,
    "connect-src 'self'",
    "frame-src https://challenges.cloudflare.com https://www.google.com https://maps.google.com",
    "worker-src 'self' blob:",
  ].join('; ');
}

export function withSecurity(res: Response, extra?: Record<string, string>): Response {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  if (extra) for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const h = new Headers(init.headers);
  h.set('Content-Type', 'application/json; charset=utf-8');
  h.set('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return new Response(JSON.stringify(data), { ...init, headers: h });
}

/** 對外錯誤訊息保持中性，詳細原因只寫進 log */
export function fail(status: number, message: string, extra?: Record<string, unknown>): Response {
  return json({ ok: false, error: message, ...extra }, { status });
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (m = '請求內容有誤') => new HttpError(400, m);
export const unauthorized = (m = '請先登入') => new HttpError(401, m);
export const forbidden = (m = '沒有操作權限') => new HttpError(403, m);
export const notFound = (m = '找不到資料') => new HttpError(404, m);

export function clientIp(req: Request): string {
  return (
    req.headers.get('CF-Connecting-IP') ||
    req.headers.get('X-Forwarded-For')?.split(',')[0].trim() ||
    '0.0.0.0'
  );
}

/** 驗證請求來源，阻擋跨站偽造 */
export function sameOrigin(req: Request, env: Env): boolean {
  const origin = req.headers.get('Origin');
  const url = new URL(req.url);
  if (!origin) {
    // 沒有 Origin 的狀況只允許同站 Referer（部分瀏覽器的 GET）
    const ref = req.headers.get('Referer');
    if (!ref) return false;
    try {
      return new URL(ref).host === url.host;
    } catch {
      return false;
    }
  }
  try {
    const o = new URL(origin);
    if (o.host === url.host) return true;
    const site = env.SITE_URL ? new URL(env.SITE_URL) : null;
    return Boolean(site && o.host === site.host);
  } catch {
    return false;
  }
}

export async function readJson<T>(req: Request, maxBytes = 2_000_000): Promise<T> {
  const ct = req.headers.get('Content-Type') || '';
  if (!ct.includes('application/json')) throw badRequest('需要 JSON 格式');
  const len = Number(req.headers.get('Content-Length') || '0');
  if (len > maxBytes) throw badRequest('內容過大');
  const text = await req.text();
  if (text.length > maxBytes) throw badRequest('內容過大');
  try {
    return JSON.parse(text) as T;
  } catch {
    throw badRequest('JSON 格式錯誤');
  }
}

export const nowIso = (): string => new Date().toISOString();

/** HTML 文字轉義（注入 SEO 標籤時使用） */
export function escapeHtml(s: string): string {
  return String(s ?? '')
    .split('&')
    .join('&amp;')
    .split('<')
    .join('&lt;')
    .split('>')
    .join('&gt;')
    .split('"')
    .join('&quot;')
    .split("'")
    .join('&#39;');
}

/** 放進 <script type="application/ld+json"> 的安全處理 */
export function escapeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).split('<').join('\\u003c').split('>').join('\\u003e');
}
