/** 全站設定 / 管理員帳號 / 操作紀錄 / Dashboard */
import type { Env } from '../lib/env';
import { badRequest, forbidden, json, notFound, nowIso, readJson } from '../lib/http';
import { audit, requireAuth, requireRole, type AdminRow } from '../lib/auth';
import { getSiteSettings, putSetting } from '../lib/data';
import { hashPassword, passwordProblem } from '../lib/crypto';
import { uid } from '../../src/shared/id';
import { sanitizeImageRef } from '../../src/shared/sanitize';
import { defaultSiteSettings } from '../../src/shared/defaults';
import type { AuditEntry, SiteSettings } from '../../src/shared/types';

/* --------------------------- 全站設定 --------------------------- */

const s = (v: unknown, max: number, fallback = ''): string =>
  typeof v === 'string' ? v.slice(0, max) : fallback;

function sanitizeSettings(raw: unknown): SiteSettings {
  const d = defaultSiteSettings();
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const an = (o.analytics && typeof o.analytics === 'object' ? o.analytics : {}) as Record<string, unknown>;
  const seo = (o.defaultSeo && typeof o.defaultSeo === 'object' ? o.defaultSeo : {}) as Record<string, unknown>;
  const socials = Array.isArray(o.socials) ? o.socials.slice(0, 20) : [];

  return {
    siteName: s(o.siteName, 80, d.siteName) || d.siteName,
    tagline: s(o.tagline, 200, d.tagline),
    logo: sanitizeImageRef(o.logo),
    favicon: sanitizeImageRef(o.favicon),
    contactPhone: s(o.contactPhone, 60),
    contactEmail: s(o.contactEmail, 120),
    address: s(o.address, 300),
    businessHours: s(o.businessHours, 300),
    taxId: s(o.taxId, 40),
    copyright: s(o.copyright, 300, d.copyright),
    socials: socials.map((x) => {
      const it = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      return {
        id: s(it.id, 40) || uid('so'),
        icon: s(it.icon, 40) || 'globe',
        label: s(it.label, 60),
        href: /^https?:\/\//i.test(s(it.href, 500)) ? s(it.href, 500) : '',
      };
    }),
    analytics: {
      // 只接受符合格式的追蹤 ID，避免被塞入任意腳本
      gaId: /^(G|UA|AW|GT)-[A-Za-z0-9-]{4,20}$/.test(s(an.gaId, 40)) ? s(an.gaId, 40) : '',
      metaPixelId: /^\d{6,20}$/.test(s(an.metaPixelId, 30)) ? s(an.metaPixelId, 30) : '',
      // 自訂 head HTML 風險高，本階段一律不開放寫入
      customHeadHtml: '',
    },
    defaultSeo: {
      titleTemplate: s(seo.titleTemplate, 120, d.defaultSeo.titleTemplate) || d.defaultSeo.titleTemplate,
      description: s(seo.description, 400, d.defaultSeo.description),
      ogImage: sanitizeImageRef(seo.ogImage),
    },
  };
}

export async function getSettings(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  return json({ ok: true, settings: await getSiteSettings(env) });
}

export async function updateSettings(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const body = await readJson<{ settings?: unknown }>(req, 200_000);
  const next = sanitizeSettings(body.settings);
  await putSetting(env, 'site', next);
  await audit(env, ctx, 'settings.update', 'site');
  return json({ ok: true, settings: next });
}

/* -------------------------- 管理員帳號 -------------------------- */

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

export async function listAdmins(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, false);
  requireRole(ctx, ['owner', 'admin']);
  const { results } = await env.DB.prepare('SELECT * FROM admins ORDER BY created_at ASC').all<AdminRow>();
  return json({ ok: true, admins: (results ?? []).map(publicAdmin) });
}

const USERNAME_RE = /^[A-Za-z0-9._-]{3,40}$/;

/** 建立管理員：只有已登入的 owner / admin 可以建立，沒有公開註冊路由 */
export async function createAdmin(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);

  const b = await readJson<{ username?: string; password?: string; email?: string; role?: string }>(req, 20_000);
  const username = String(b.username ?? '').trim();
  if (!USERNAME_RE.test(username)) throw badRequest('帳號只能使用英數字、點、底線、減號，長度 3–40');

  const problem = passwordProblem(String(b.password ?? ''));
  if (problem) throw badRequest(problem);

  const role = ['admin', 'editor'].includes(String(b.role)) ? (String(b.role) as 'admin' | 'editor') : 'editor';
  if (role === 'admin' && ctx.admin.role !== 'owner' && ctx.admin.role !== 'admin') {
    throw forbidden('沒有建立管理員的權限');
  }

  const exists = await env.DB.prepare('SELECT id FROM admins WHERE username = ?1').bind(username).first();
  if (exists) throw badRequest('此帳號已存在');

  const now = nowIso();
  const id = uid('ad');
  await env.DB.prepare(
    `INSERT INTO admins (id, username, email, password_hash, role, status, must_change_password, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, 'active', 1, ?6, ?6)`,
  )
    .bind(id, username, String(b.email ?? '').slice(0, 120), await hashPassword(String(b.password)), role, now)
    .run();

  await audit(env, ctx, 'admin.create', username, `role=${role}`);
  const row = await env.DB.prepare('SELECT * FROM admins WHERE id = ?1').bind(id).first<AdminRow>();
  return json({ ok: true, admin: row ? publicAdmin(row) : null });
}

export async function updateAdmin(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);

  const target = await env.DB.prepare('SELECT * FROM admins WHERE id = ?1').bind(id).first<AdminRow>();
  if (!target) throw notFound('找不到帳號');
  if (target.role === 'owner' && ctx.admin.role !== 'owner') throw forbidden('無法變更擁有者帳號');

  const b = await readJson<{ email?: string; role?: string; status?: string; password?: string }>(req, 20_000);
  const updates: string[] = [];
  const binds: unknown[] = [id];

  if (typeof b.email === 'string') {
    updates.push(`email = ?${binds.length + 1}`);
    binds.push(b.email.slice(0, 120));
  }
  if (typeof b.role === 'string' && ['admin', 'editor'].includes(b.role) && target.role !== 'owner') {
    updates.push(`role = ?${binds.length + 1}`);
    binds.push(b.role);
  }
  if (typeof b.status === 'string' && ['active', 'disabled'].includes(b.status)) {
    if (target.id === ctx.admin.id && b.status === 'disabled') throw badRequest('不能停用自己的帳號');
    updates.push(`status = ?${binds.length + 1}`);
    binds.push(b.status);
  }
  if (typeof b.password === 'string' && b.password) {
    const problem = passwordProblem(b.password);
    if (problem) throw badRequest(problem);
    updates.push(`password_hash = ?${binds.length + 1}`);
    binds.push(await hashPassword(b.password));
    updates.push('must_change_password = 1');
  }
  if (!updates.length) throw badRequest('沒有要更新的欄位');

  updates.push(`updated_at = ?${binds.length + 1}`);
  binds.push(nowIso());

  await env.DB.prepare(`UPDATE admins SET ${updates.join(', ')} WHERE id = ?1`).bind(...binds).run();

  // 停用或改密碼後，強制該帳號重新登入
  if (b.status === 'disabled' || b.password) {
    await env.DB.prepare('DELETE FROM sessions WHERE admin_id = ?1').bind(id).run();
  }

  await audit(env, ctx, 'admin.update', target.username, updates.join(','));
  const row = await env.DB.prepare('SELECT * FROM admins WHERE id = ?1').bind(id).first<AdminRow>();
  return json({ ok: true, admin: row ? publicAdmin(row) : null });
}

export async function deleteAdmin(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const target = await env.DB.prepare('SELECT * FROM admins WHERE id = ?1').bind(id).first<AdminRow>();
  if (!target) throw notFound('找不到帳號');
  if (target.id === ctx.admin.id) throw badRequest('不能刪除自己的帳號');
  if (target.role === 'owner') throw forbidden('擁有者帳號不可刪除');

  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM admins WHERE status = 'active'").first<{ n: number }>();
  if ((count?.n ?? 0) <= 1) throw badRequest('必須至少保留一個可用的管理員帳號');

  await env.DB.prepare('DELETE FROM admins WHERE id = ?1').bind(id).run();
  await audit(env, ctx, 'admin.delete', target.username);
  return json({ ok: true });
}

/* --------------------------- 操作紀錄 --------------------------- */

export async function listAudit(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, false);
  requireRole(ctx, ['owner', 'admin']);
  const url = new URL(req.url);
  const limit = Math.min(300, Math.max(1, Number(url.searchParams.get('limit') || '100')));
  const { results } = await env.DB.prepare(
    `SELECT id, admin_id, username, action, target, detail, ip, created_at
       FROM audit_log ORDER BY id DESC LIMIT ${limit}`,
  ).all<{
    id: number;
    admin_id: string | null;
    username: string;
    action: string;
    target: string;
    detail: string;
    ip: string;
    created_at: string;
  }>();

  const entries: AuditEntry[] = (results ?? []).map((r) => ({
    id: r.id,
    adminId: r.admin_id,
    username: r.username,
    action: r.action,
    target: r.target,
    detail: r.detail,
    ip: r.ip,
    createdAt: r.created_at,
  }));
  return json({ ok: true, entries });
}

/* --------------------------- Dashboard --------------------------- */

export async function dashboard(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  const one = async (sql: string) => (await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0;
  const [products, published, categories, news, media, versions, admins] = await Promise.all([
    one('SELECT COUNT(*) AS n FROM products'),
    one("SELECT COUNT(*) AS n FROM products WHERE status='published'"),
    one('SELECT COUNT(*) AS n FROM product_categories'),
    one('SELECT COUNT(*) AS n FROM news'),
    one('SELECT COUNT(*) AS n FROM media'),
    one('SELECT COUNT(*) AS n FROM page_versions'),
    one("SELECT COUNT(*) AS n FROM admins WHERE status='active'"),
  ]);

  const home = await env.DB.prepare(
    "SELECT published_at, draft_updated_at FROM pages WHERE slug = 'home'",
  ).first<{ published_at: string | null; draft_updated_at: string | null }>();

  const recent = await env.DB.prepare(
    'SELECT username, action, target, created_at FROM audit_log ORDER BY id DESC LIMIT 8',
  ).all<{ username: string; action: string; target: string; created_at: string }>();

  return json({
    ok: true,
    stats: { products, published, categories, news, media, versions, admins },
    home: {
      publishedAt: home?.published_at ?? null,
      draftUpdatedAt: home?.draft_updated_at ?? null,
      hasUnpublishedChanges: Boolean(
        home?.draft_updated_at && (!home.published_at || home.draft_updated_at > home.published_at),
      ),
    },
    recent: (recent.results ?? []).map((r) => ({
      username: r.username,
      action: r.action,
      target: r.target,
      createdAt: r.created_at,
    })),
  });
}
