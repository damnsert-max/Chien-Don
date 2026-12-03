/**
 * Cloudflare Worker 入口
 *
 * 路由分工：
 *   /api/auth/*     登入相關
 *   /api/admin/*    後台 API —— 每一條都必須通過 requireAuth()，
 *                   不靠前端隱藏按鈕來保護
 *   /api/site       前台資料（公開，只回傳已發布內容）
 *   /media/*        R2 圖片
 *   /admin*         後台 SPA
 *   其他            前台 SPA（含 SEO 標籤注入）
 */
import type { Env } from './lib/env';
import { HttpError, fail, json, withSecurity } from './lib/http';
import { ensureBootstrap } from './lib/data';
import * as auth from './routes/auth';
import * as pages from './routes/pages';
import * as media from './routes/media';
import * as catalog from './routes/catalog';
import * as admins from './routes/admins';
import * as site from './routes/site';

type Handler = (req: Request, env: Env, params: string[]) => Promise<Response> | Response;

interface Route {
  method: string;
  pattern: RegExp;
  handler: Handler;
}

const r = (method: string, pattern: RegExp, handler: Handler): Route => ({ method, pattern, handler });

/** 後台 API：全部需要登入；寫入類另外檢查 CSRF（在 requireAuth 內） */
const routes: Route[] = [
  /* ---------------- 認證 ---------------- */
  r('POST', /^\/api\/auth\/login$/, (req, env) => auth.login(req, env)),
  r('POST', /^\/api\/auth\/logout$/, (req, env) => auth.logout(req, env)),
  r('GET', /^\/api\/auth\/me$/, (req, env) => auth.me(req, env)),
  r('POST', /^\/api\/auth\/password$/, (req, env) => auth.changeOwnPassword(req, env)),
  r('POST', /^\/api\/auth\/forgot$/, (req, env) => auth.forgotPassword(req, env)),

  /* ---------------- 頁面 / 發布 ---------------- */
  r('GET', /^\/api\/admin\/pages$/, (req, env) => pages.listPages(req, env)),
  r('POST', /^\/api\/admin\/pages$/, (req, env) => pages.createPage(req, env)),
  r('DELETE', /^\/api\/admin\/pages\/([\w-]+)$/, (req, env, p) => pages.deletePage(req, env, p[0])),
  r('GET', /^\/api\/admin\/pages\/([\w-]+)\/draft$/, (req, env, p) => pages.getDraft(req, env, p[0])),
  r('PUT', /^\/api\/admin\/pages\/([\w-]+)\/draft$/, (req, env, p) => pages.saveDraft(req, env, p[0])),
  r('POST', /^\/api\/admin\/pages\/([\w-]+)\/publish$/, (req, env, p) => pages.publishPage(req, env, p[0])),
  r('GET', /^\/api\/admin\/pages\/([\w-]+)\/versions$/, (req, env, p) => pages.listVersions(req, env, p[0])),
  r('GET', /^\/api\/admin\/pages\/([\w-]+)\/versions\/([\w-]+)$/, (req, env, p) =>
    pages.getVersion(req, env, p[0], p[1]),
  ),
  r('POST', /^\/api\/admin\/pages\/([\w-]+)\/versions\/([\w-]+)\/restore$/, (req, env, p) =>
    pages.restoreVersion(req, env, p[0], p[1]),
  ),

  /* ---------------- 素材庫 ---------------- */
  r('GET', /^\/api\/admin\/media$/, (req, env) => media.listMedia(req, env)),
  r('POST', /^\/api\/admin\/media$/, (req, env) => media.uploadMedia(req, env)),
  r('PATCH', /^\/api\/admin\/media\/([\w-]+)$/, (req, env, p) => media.patchMedia(req, env, p[0])),
  r('DELETE', /^\/api\/admin\/media\/([\w-]+)$/, (req, env, p) => media.deleteMedia(req, env, p[0])),

  /* ---------------- 商品 / 分類 / 消息 ---------------- */
  r('GET', /^\/api\/admin\/products$/, (req, env) => catalog.adminListProducts(req, env)),
  r('POST', /^\/api\/admin\/products$/, (req, env) => catalog.saveProduct(req, env, null)),
  r('PUT', /^\/api\/admin\/products\/([\w-]+)$/, (req, env, p) => catalog.saveProduct(req, env, p[0])),
  r('DELETE', /^\/api\/admin\/products\/([\w-]+)$/, (req, env, p) => catalog.deleteProduct(req, env, p[0])),

  r('GET', /^\/api\/admin\/categories$/, (req, env) => catalog.adminListCategories(req, env)),
  r('POST', /^\/api\/admin\/categories$/, (req, env) => catalog.saveCategory(req, env, null)),
  r('PUT', /^\/api\/admin\/categories\/([\w-]+)$/, (req, env, p) => catalog.saveCategory(req, env, p[0])),
  r('DELETE', /^\/api\/admin\/categories\/([\w-]+)$/, (req, env, p) => catalog.deleteCategory(req, env, p[0])),

  r('GET', /^\/api\/admin\/news$/, (req, env) => catalog.adminListNews(req, env)),
  r('POST', /^\/api\/admin\/news$/, (req, env) => catalog.saveNews(req, env, null)),
  r('PUT', /^\/api\/admin\/news\/([\w-]+)$/, (req, env, p) => catalog.saveNews(req, env, p[0])),
  r('DELETE', /^\/api\/admin\/news\/([\w-]+)$/, (req, env, p) => catalog.deleteNews(req, env, p[0])),

  /* ---------------- 設定 / 帳號 / 紀錄 ---------------- */
  r('GET', /^\/api\/admin\/settings$/, (req, env) => admins.getSettings(req, env)),
  r('PUT', /^\/api\/admin\/settings$/, (req, env) => admins.updateSettings(req, env)),
  r('GET', /^\/api\/admin\/admins$/, (req, env) => admins.listAdmins(req, env)),
  r('POST', /^\/api\/admin\/admins$/, (req, env) => admins.createAdmin(req, env)),
  r('PUT', /^\/api\/admin\/admins\/([\w-]+)$/, (req, env, p) => admins.updateAdmin(req, env, p[0])),
  r('DELETE', /^\/api\/admin\/admins\/([\w-]+)$/, (req, env, p) => admins.deleteAdmin(req, env, p[0])),
  r('GET', /^\/api\/admin\/audit$/, (req, env) => admins.listAudit(req, env)),
  r('GET', /^\/api\/admin\/dashboard$/, (req, env) => admins.dashboard(req, env)),

  /* ---------------- 前台公開 ---------------- */
  r('GET', /^\/api\/site$/, (req, env) => site.siteApi(req, env)),
  r('GET', /^\/media\/(.+)$/, (req, env, p) => media.serveMedia(req, env, p[0])),
  r('GET', /^\/placeholder\.svg$/, (req) => site.placeholderSvg(req)),
  r('GET', /^\/sitemap\.xml$/, (req, env) => site.sitemap(req, env)),
  r('GET', /^\/robots\.txt$/, (req, env) => site.robots(req, env)),
  r('GET', /^\/api\/health$/, (_req, env) => json({ ok: true, environment: env.ENVIRONMENT })),
];

/** 需要走 Worker 處理的靜態資產（JS / CSS / 圖片…） */
const ASSET_RE = /\.(js|mjs|css|map|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|txt|json|xml)$/i;

let bootstrapped = false;

async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  // 只在第一次請求時確保基本資料存在（首頁 + 全站設定）
  if (!bootstrapped) {
    try {
      await ensureBootstrap(env);
      bootstrapped = true;
    } catch (e) {
      console.error('bootstrap failed', e);
    }
  }

  for (const route of routes) {
    if (route.method !== method) continue;
    const m = route.pattern.exec(path);
    if (!m) continue;
    return route.handler(req, env, m.slice(1).map((s) => decodeURIComponent(s)));
  }

  // 沒有符合的 API 路由 → 回 JSON 而不是 HTML，避免前端誤判
  if (path.startsWith('/api/')) {
    return fail(404, '找不到這個 API');
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return fail(405, '不支援的請求方法');
  }

  // 後台 SPA
  if (path === '/admin' || path.startsWith('/admin/')) {
    return site.renderAdminHtml(req, env);
  }

  // 靜態資產直接交給 Assets
  if (ASSET_RE.test(path) || path.startsWith('/assets/')) {
    const res = await env.ASSETS.fetch(req);
    if (res.status === 404) return site.notFoundPage();
    return withSecurity(res);
  }

  // 前台頁面
  if (path === '/') {
    return site.renderSiteHtml(req, env, '/');
  }

  // 目前只有首頁有內容；其他路徑先回 404 頁（之後擴充商品 / 消息詳細頁）
  return site.notFoundPage();
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env);
    } catch (e) {
      if (e instanceof HttpError) {
        return fail(e.status, e.message);
      }
      // 對外只給中性訊息，詳細內容寫入 log
      console.error('unhandled error', e);
      return fail(500, '伺服器發生錯誤，請稍後再試');
    }
  },
} satisfies ExportedHandler<Env>;
