/**
 * 認證與授權
 *
 *  - 帳號密碼登入，密碼以 PBKDF2 雜湊儲存
 *  - Session token 存於 HttpOnly + Secure + SameSite=Lax cookie
 *  - 所有變更類 API 需同時通過「同源檢查」與「CSRF token 比對」
 *  - 登入失敗次數限制（依使用者名稱與 IP 分別計算）
 *  - 公開註冊一律禁止，管理員只能由既有管理員建立
 */
import type { Env } from './env';
import { hexEqual, randomToken, sha256Hex } from './crypto';
import { clientIp, forbidden, nowIso, sameOrigin, unauthorized } from './http';

export const SESSION_COOKIE = 'cd_sess';
export const CSRF_COOKIE = 'cd_csrf';
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 小時
const SLIDING_REFRESH_SECONDS = 30 * 60; // 超過 30 分鐘才延長，避免每次寫入

export const LOGIN_MAX_PER_USER = 8;
export const LOGIN_MAX_PER_IP = 25;
export const LOGIN_WINDOW_MINUTES = 15;

export interface AdminRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  role: 'owner' | 'admin' | 'editor';
  status: 'active' | 'disabled';
  must_change_password: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuthContext {
  admin: AdminRow;
  sessionId: string;
  ip: string;
}

/* ------------------------------------------------------------------ */
/* Cookie                                                             */
/* ------------------------------------------------------------------ */

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.get('Cookie') || '';
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function cookie(name: string, value: string, opts: { httpOnly: boolean; maxAge: number }): string {
  const bits = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'SameSite=Lax',
    'Secure',
    `Max-Age=${opts.maxAge}`,
  ];
  if (opts.httpOnly) bits.push('HttpOnly');
  return bits.join('; ');
}

export function sessionCookies(token: string, csrf: string): string[] {
  return [
    cookie(SESSION_COOKIE, token, { httpOnly: true, maxAge: SESSION_TTL_SECONDS }),
    cookie(CSRF_COOKIE, csrf, { httpOnly: false, maxAge: SESSION_TTL_SECONDS }),
  ];
}

export function clearCookies(): string[] {
  return [
    cookie(SESSION_COOKIE, '', { httpOnly: true, maxAge: 0 }),
    cookie(CSRF_COOKIE, '', { httpOnly: false, maxAge: 0 }),
  ];
}

/* ------------------------------------------------------------------ */
/* Session                                                            */
/* ------------------------------------------------------------------ */

export async function createSession(
  env: Env,
  req: Request,
  adminId: string,
): Promise<{ token: string; csrf: string }> {
  const token = randomToken(32);
  const csrf = randomToken(32);
  const id = await sha256Hex(token);
  const csrfHash = await sha256Hex(csrf);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

  await env.DB.prepare(
    `INSERT INTO sessions (id, admin_id, csrf_hash, ip, user_agent, created_at, last_seen_at, expires_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7)`,
  )
    .bind(
      id,
      adminId,
      csrfHash,
      clientIp(req),
      (req.headers.get('User-Agent') || '').slice(0, 300),
      now.toISOString(),
      expires.toISOString(),
    )
    .run();

  return { token, csrf };
}

export async function destroySession(env: Env, token: string): Promise<void> {
  const id = await sha256Hex(token);
  await env.DB.prepare('DELETE FROM sessions WHERE id = ?1').bind(id).run();
}

/** 讀取 session；過期自動刪除 */
async function loadSession(env: Env, token: string) {
  const id = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT s.id AS sid, s.csrf_hash, s.expires_at, s.last_seen_at,
            a.id, a.username, a.email, a.password_hash, a.role, a.status,
            a.must_change_password, a.last_login_at, a.created_at, a.updated_at
       FROM sessions s JOIN admins a ON a.id = s.admin_id
      WHERE s.id = ?1`,
  )
    .bind(id)
    .first<AdminRow & { sid: string; csrf_hash: string; expires_at: string; last_seen_at: string }>();

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await env.DB.prepare('DELETE FROM sessions WHERE id = ?1').bind(id).run();
    return null;
  }
  if (row.status !== 'active') return null;
  return row;
}

/** 已登入才可呼叫的 API 使用；mutating = true 時額外檢查 CSRF */
export async function requireAuth(env: Env, req: Request, mutating: boolean): Promise<AuthContext> {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) throw unauthorized();

  const row = await loadSession(env, token);
  if (!row) throw unauthorized('登入已過期，請重新登入');

  if (mutating) {
    if (!sameOrigin(req, env)) throw forbidden('請求來源不被允許');
    const header = req.headers.get('X-CSRF-Token') || '';
    if (!header) throw forbidden('缺少 CSRF token');
    const hash = await sha256Hex(header);
    if (!hexEqual(hash, row.csrf_hash)) throw forbidden('CSRF token 不正確');
  }

  // 滑動延長有效期
  const lastSeen = new Date(row.last_seen_at).getTime();
  if (Date.now() - lastSeen > SLIDING_REFRESH_SECONDS * 1000) {
    const now = new Date();
    const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
    await env.DB.prepare('UPDATE sessions SET last_seen_at = ?2, expires_at = ?3 WHERE id = ?1')
      .bind(row.sid, now.toISOString(), expires.toISOString())
      .run();
  }

  return {
    admin: {
      id: row.id,
      username: row.username,
      email: row.email,
      password_hash: row.password_hash,
      role: row.role,
      status: row.status,
      must_change_password: row.must_change_password,
      last_login_at: row.last_login_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
    sessionId: row.sid,
    ip: clientIp(req),
  };
}

/** 讀取目前登入者，未登入回 null（不丟錯） */
export async function optionalAuth(env: Env, req: Request): Promise<AuthContext | null> {
  try {
    return await requireAuth(env, req, false);
  } catch {
    return null;
  }
}

export function requireRole(ctx: AuthContext, roles: AdminRow['role'][]): void {
  if (!roles.includes(ctx.admin.role)) throw forbidden('此操作需要更高權限');
}

/* ------------------------------------------------------------------ */
/* 登入失敗次數限制                                                    */
/* ------------------------------------------------------------------ */

export async function recordLoginAttempt(
  env: Env,
  bucket: string,
  username: string,
  ip: string,
  success: boolean,
): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO login_attempts (bucket, username, ip, success, created_at) VALUES (?1, ?2, ?3, ?4, ?5)',
  )
    .bind(bucket, username.slice(0, 100), ip, success ? 1 : 0, nowIso())
    .run();
}

export async function countRecentFailures(env: Env, bucket: string): Promise<number> {
  const since = new Date(Date.now() - LOGIN_WINDOW_MINUTES * 60 * 1000).toISOString();
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM login_attempts WHERE bucket = ?1 AND success = 0 AND created_at > ?2',
  )
    .bind(bucket, since)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function clearFailures(env: Env, bucket: string): Promise<void> {
  await env.DB.prepare('DELETE FROM login_attempts WHERE bucket = ?1 AND success = 0').bind(bucket).run();
}

/** 定期清掉過期資料，避免表無限成長 */
export async function pruneAuthTables(env: Env): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(nowIso()),
    env.DB.prepare('DELETE FROM login_attempts WHERE created_at < ?1').bind(cutoff),
    env.DB.prepare('DELETE FROM password_resets WHERE expires_at < ?1').bind(nowIso()),
  ]);
}

/* ------------------------------------------------------------------ */
/* Turnstile（選用的防機器人）                                          */
/* ------------------------------------------------------------------ */

export async function verifyTurnstile(env: Env, token: string, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return true; // 未設定則跳過
  try {
    const body = new FormData();
    body.append('secret', env.TURNSTILE_SECRET);
    body.append('response', token || '');
    body.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* 操作紀錄                                                            */
/* ------------------------------------------------------------------ */

export async function audit(
  env: Env,
  ctx: AuthContext | null,
  action: string,
  target = '',
  detail = '',
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO audit_log (admin_id, username, action, target, detail, ip, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
  )
    .bind(
      ctx?.admin.id ?? null,
      ctx?.admin.username ?? '',
      action,
      target.slice(0, 200),
      detail.slice(0, 1000),
      ctx?.ip ?? '',
      nowIso(),
    )
    .run();
}
