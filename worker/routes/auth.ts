/** 登入 / 登出 / 目前使用者 / 改密碼 / 忘記密碼（介面預留） */
import type { Env } from '../lib/env';
import { badRequest, fail, forbidden, json, nowIso, readJson, sameOrigin, unauthorized } from '../lib/http';
import { clientIp } from '../lib/http';
import {
  audit,
  clearFailures,
  countRecentFailures,
  createSession,
  clearCookies,
  destroySession,
  LOGIN_MAX_PER_IP,
  LOGIN_MAX_PER_USER,
  LOGIN_WINDOW_MINUTES,
  parseCookies,
  pruneAuthTables,
  recordLoginAttempt,
  requireAuth,
  sessionCookies,
  SESSION_COOKIE,
  verifyTurnstile,
  type AdminRow,
} from '../lib/auth';
import { hashPassword, passwordProblem, randomToken, sha256Hex, verifyPassword } from '../lib/crypto';
import { uid } from '../../src/shared/id';

const publicAdmin = (a: AdminRow) => ({
  id: a.id,
  username: a.username,
  email: a.email,
  role: a.role,
  status: a.status,
  mustChangePassword: Boolean(a.must_change_password),
  lastLoginAt: a.last_login_at,
  createdAt: a.created_at,
});

function withCookies(res: Response, cookies: string[]): Response {
  const h = new Headers(res.headers);
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(res.body, { status: res.status, headers: h });
}

export async function login(req: Request, env: Env): Promise<Response> {
  if (!sameOrigin(req, env)) throw forbidden('請求來源不被允許');

  const body = await readJson<{ username?: string; password?: string; turnstileToken?: string }>(req, 20_000);
  const username = String(body.username ?? '').trim().slice(0, 100);
  const password = String(body.password ?? '');
  const ip = clientIp(req);

  if (!username || !password) throw badRequest('請輸入帳號與密碼');

  const userBucket = `u:${username.toLowerCase()}`;
  const ipBucket = `ip:${ip}`;

  const [userFails, ipFails] = await Promise.all([
    countRecentFailures(env, userBucket),
    countRecentFailures(env, ipBucket),
  ]);

  if (userFails >= LOGIN_MAX_PER_USER || ipFails >= LOGIN_MAX_PER_IP) {
    await audit(env, null, 'login.locked', username, `ip=${ip}`);
    return fail(429, `登入嘗試次數過多，請於 ${LOGIN_WINDOW_MINUTES} 分鐘後再試`);
  }

  if (env.TURNSTILE_SECRET) {
    const ok = await verifyTurnstile(env, String(body.turnstileToken ?? ''), ip);
    if (!ok) return fail(400, '人機驗證失敗，請重新嘗試');
  }

  const row = await env.DB.prepare('SELECT * FROM admins WHERE username = ?1').bind(username).first<AdminRow>();

  // 帳號不存在時也執行一次雜湊比對，讓回應時間一致，避免帳號列舉
  const storedHash =
    row?.password_hash ?? 'pbkdf2$210000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
  const passwordOk = await verifyPassword(password, storedHash);

  if (!row || !passwordOk || row.status !== 'active') {
    await Promise.all([
      recordLoginAttempt(env, userBucket, username, ip, false),
      recordLoginAttempt(env, ipBucket, username, ip, false),
    ]);
    await audit(env, null, 'login.failed', username, `ip=${ip}`);
    // 對外一律相同訊息，不透露帳號是否存在
    return fail(401, '帳號或密碼錯誤');
  }

  const { token, csrf } = await createSession(env, req, row.id);
  await env.DB.prepare('UPDATE admins SET last_login_at = ?2 WHERE id = ?1').bind(row.id, nowIso()).run();
  await Promise.all([
    recordLoginAttempt(env, userBucket, username, ip, true),
    clearFailures(env, userBucket),
  ]);
  await audit(env, { admin: row, sessionId: '', ip }, 'login.success', row.username);
  void pruneAuthTables(env).catch(() => undefined);

  return withCookies(
    json({ ok: true, admin: publicAdmin(row), csrfToken: csrf }),
    sessionCookies(token, csrf),
  );
}

export async function logout(req: Request, env: Env): Promise<Response> {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) {
    try {
      const ctx = await requireAuth(env, req, true);
      await audit(env, ctx, 'logout', ctx.admin.username);
    } catch {
      // CSRF 不符或已過期也要讓 cookie 失效
    }
    await destroySession(env, token);
  }
  return withCookies(json({ ok: true }), clearCookies());
}

export async function me(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, false);
  const csrf = parseCookies(req)['cd_csrf'] ?? '';
  return json({ ok: true, admin: publicAdmin(ctx.admin), csrfToken: csrf });
}

export async function changeOwnPassword(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const body = await readJson<{ current?: string; next?: string }>(req, 20_000);
  const current = String(body.current ?? '');
  const next = String(body.next ?? '');

  if (!(await verifyPassword(current, ctx.admin.password_hash))) {
    await audit(env, ctx, 'password.change.failed', ctx.admin.username);
    throw unauthorized('目前密碼不正確');
  }
  const problem = passwordProblem(next);
  if (problem) throw badRequest(problem);
  if (next === current) throw badRequest('新密碼不可與目前密碼相同');

  const hash = await hashPassword(next);
  await env.DB.prepare(
    'UPDATE admins SET password_hash = ?2, must_change_password = 0, updated_at = ?3 WHERE id = ?1',
  )
    .bind(ctx.admin.id, hash, nowIso())
    .run();

  // 改密碼後讓其他裝置的登入全部失效，只留目前這一個
  await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ?1 AND id != ?2')
    .bind(ctx.admin.id, ctx.sessionId)
    .run();

  await audit(env, ctx, 'password.change', ctx.admin.username);
  return json({ ok: true });
}

/**
 * 忘記密碼：安全擴充介面。
 * 尚未接上郵件服務，因此只建立一筆有時效的重設紀錄並寫入操作紀錄，
 * 不會把 token 回傳給呼叫端（避免未驗證身分就能取得重設連結）。
 * 回應一律相同，不透露帳號是否存在。
 */
export async function forgotPassword(req: Request, env: Env): Promise<Response> {
  if (!sameOrigin(req, env)) throw forbidden('請求來源不被允許');
  const body = await readJson<{ username?: string }>(req, 10_000);
  const username = String(body.username ?? '').trim().slice(0, 100);
  if (username) {
    const row = await env.DB.prepare('SELECT id, username FROM admins WHERE username = ?1')
      .bind(username)
      .first<{ id: string; username: string }>();
    if (row) {
      const token = randomToken(32);
      await env.DB.prepare(
        `INSERT INTO password_resets (id, admin_id, token_hash, expires_at, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)`,
      )
        .bind(
          uid('pr'),
          row.id,
          await sha256Hex(token),
          new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          nowIso(),
        )
        .run();
      await audit(env, null, 'password.reset.requested', row.username, 'mail service not configured');
    }
  }
  return json({
    ok: true,
    message: '若帳號存在，重設流程已記錄。目前尚未設定郵件服務，請由其他管理員於「管理員帳號」重設密碼。',
  });
}
