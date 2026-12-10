/**
 * 前台：網站資料 API、HTML（含 SEO 標籤注入）、佔位圖、sitemap、robots
 *
 * 正式網站只讀 pages.published_doc；草稿預覽需要有效的管理員登入，
 * 所以未發布的內容絕不會外洩給一般訪客。
 */
import type { Env } from '../lib/env';
import { escapeHtml, escapeJsonLd, htmlCsp, json, notFound, SECURITY_HEADERS } from '../lib/http';
import { optionalAuth } from '../lib/auth';
import { getPageRow, getSiteSettings, listCategories, listNews, listProducts, parseDoc } from '../lib/data';
import { randomToken } from '../lib/crypto';
import { renderPageMarkup } from '../lib/render';
import { sanitizePageDoc } from '../../src/shared/sanitize';
import { sanitizeDeps } from '../../src/shared/blockTemplates';
import { defaultHomeDoc } from '../../src/shared/defaults';
import type { PageDoc, SitePayload } from '../../src/shared/types';

async function buildPayload(env: Env, req: Request, slug: string): Promise<SitePayload> {
  const url = new URL(req.url);
  const wantPreview = url.searchParams.get('preview') === '1';
  const auth = wantPreview ? await optionalAuth(env, req) : null;
  const preview = wantPreview && Boolean(auth);

  const row = await getPageRow(env, slug);
  let doc: PageDoc | null = row ? parseDoc(preview ? row.draft_doc : row.published_doc) : null;
  if (!doc && row) doc = parseDoc(row.published_doc);
  if (!doc) doc = defaultHomeDoc();

  const [settings, products, categories, news] = await Promise.all([
    getSiteSettings(env),
    listProducts(env, true),
    listCategories(env, true),
    listNews(env, true),
  ]);

  return {
    page: sanitizePageDoc(doc, sanitizeDeps),
    settings,
    products,
    categories,
    news,
    mode: preview ? 'preview' : 'live',
  };
}

export async function siteApi(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (url.searchParams.get('preview') === '1') {
    const auth = await optionalAuth(env, req);
    if (!auth) return json({ ok: false, error: '預覽需要先登入後台' }, { status: 401 });
  }
  const slug = url.searchParams.get('page') || 'home';
  const payload = await buildPayload(env, req, slug);
  return json(payload, {
    headers: { 'Cache-Control': payload.mode === 'preview' ? 'no-store' : 'no-cache' },
  });
}

/* ------------------------------------------------------------------ */
/* HTML + SEO                                                          */
/* ------------------------------------------------------------------ */

function jsonLd(payload: SitePayload, siteUrl: string): string {
  const s = payload.settings;
  const graph: unknown[] = [
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name: s.siteName,
      inLanguage: 'zh-Hant-TW',
    },
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: s.siteName,
      url: `${siteUrl}/`,
      // 只在後台已填寫時才輸出，不自行編造任何營業資訊
      ...(s.contactPhone ? { telephone: s.contactPhone } : {}),
      ...(s.contactEmail ? { email: s.contactEmail } : {}),
      ...(s.address ? { address: { '@type': 'PostalAddress', streetAddress: s.address } } : {}),
      ...(s.logo?.url ? { logo: `${siteUrl}${s.logo.url}` } : {}),
    },
  ];

  if (payload.page.seo.jsonLdExtra) {
    try {
      graph.push(JSON.parse(payload.page.seo.jsonLdExtra));
    } catch {
      /* 已在清洗階段驗證過，這裡只是雙重保險 */
    }
  }

  return escapeJsonLd({ '@context': 'https://schema.org', '@graph': graph });
}

function headTags(payload: SitePayload, siteUrl: string, path: string, nonce: string): string {
  const seo = payload.page.seo;
  const s = payload.settings;
  const title = seo.title || s.siteName;
  const fullTitle =
    path === '/' || !seo.title
      ? title
      : s.defaultSeo.titleTemplate.includes('%s')
        ? s.defaultSeo.titleTemplate.replace('%s', title)
        : title;
  const description = seo.description || s.defaultSeo.description || '';
  const canonical = seo.canonical || `${siteUrl}${path === '/' ? '/' : path}`;
  const ogImage = seo.ogImage?.url || s.defaultSeo.ogImage?.url || '';
  const ogImageAbs = ogImage.startsWith('/') ? `${siteUrl}${ogImage}` : ogImage;

  const tags = [
    `<title>${escapeHtml(fullTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    seo.keywords ? `<meta name="keywords" content="${escapeHtml(seo.keywords)}" />` : '',
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    seo.noindex || payload.mode === 'preview'
      ? '<meta name="robots" content="noindex, nofollow" />'
      : '<meta name="robots" content="index, follow" />',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(s.siteName)}" />`,
    `<meta property="og:title" content="${escapeHtml(fullTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:locale" content="zh_TW" />`,
    ogImageAbs ? `<meta property="og:image" content="${escapeHtml(ogImageAbs)}" />` : '',
    `<meta name="twitter:card" content="${ogImageAbs ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${escapeHtml(fullTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    s.favicon?.url ? `<link rel="icon" href="${escapeHtml(s.favicon.url)}" />` : '',
    `<script type="application/ld+json" nonce="${nonce}">${jsonLd(payload, siteUrl)}</script>`,
  ];
  return tags.filter(Boolean).join('\n    ');
}

/** 取得打包後的 HTML 並注入 SEO 標籤 */
export async function renderSiteHtml(req: Request, env: Env, path: string): Promise<Response> {
  const assetUrl = new URL(req.url);
  assetUrl.pathname = '/index.html';
  assetUrl.search = '';
  const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString(), { headers: req.headers }));
  if (!assetRes.ok) return assetRes;

  const html = await assetRes.text();
  const siteUrl = (env.SITE_URL || new URL(req.url).origin).replace(/\/+$/, '');
  const payload = await buildPayload(env, req, 'home');
  const nonce = randomToken(16);

  // 伺服器端就把頁面畫好。瀏覽器拿到的是完整的 HTML，
  // 不需要先下載 React 再等它跑完才看得到東西；JS 沒載入也讀得到全部內容。
  //
  // 用的是跟後台編輯器畫布同一套元件，所以「後台所見」就是「網站所得」。
  // renderToString 會自動把後台輸入的文字做 HTML 跳脫，不可能變成可執行的標籤。
  const body = renderPageMarkup(payload, nonce);
  const previewBar =
    payload.mode === 'preview'
      ? '<div class="cd-preview-bar"><strong>草稿預覽</strong>' +
        '<span>這是尚未發布的內容，一般訪客看到的仍是目前的正式版本。</span>' +
        '<a href="/admin/editor">回編輯器</a></div>'
      : '';

  const out = html
    .replace('<!--cd-head-->', headTags(payload, siteUrl, path, nonce))
    .replace('<div id="root"></div>', `<div id="root">${previewBar}${body}</div>`);

  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': htmlCsp(nonce),
    'Cache-Control': payload.mode === 'preview' ? 'no-store' : 'no-cache',
    ...SECURITY_HEADERS,
  });
  return new Response(out, { headers });
}

/** 後台 HTML：不需要 SEO，但要禁止索引 */
export async function renderAdminHtml(req: Request, env: Env): Promise<Response> {
  const assetUrl = new URL(req.url);
  assetUrl.pathname = '/admin.html';
  assetUrl.search = '';
  const res = await env.ASSETS.fetch(new Request(assetUrl.toString(), { headers: req.headers }));
  if (!res.ok) return res;
  const nonce = randomToken(16);
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': htmlCsp(nonce),
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    ...SECURITY_HEADERS,
  });
  return new Response(await res.text(), { headers });
}

/* ------------------------------------------------------------------ */
/* 佔位圖（開發階段使用，不含任何品牌素材）                             */
/* ------------------------------------------------------------------ */

export function placeholderSvg(req: Request): Response {
  const u = new URL(req.url);
  const clamp = (v: string | null, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(16, Math.min(4000, Math.round(n))) : d;
  };
  const w = clamp(u.searchParams.get('w'), 1200);
  const h = clamp(u.searchParams.get('h'), 600);
  const label = escapeHtml((u.searchParams.get('t') || '').slice(0, 60));
  const fontSize = Math.max(12, Math.min(48, Math.round(Math.min(w, h) / 12)));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
  <defs><pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse">
    <path d="M24 0H0v24" fill="none" stroke="#E6DFD4" stroke-width="1"/>
  </pattern></defs>
  <rect width="${w}" height="${h}" fill="#F3EEE6"/>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <g fill="#B9AE9C" font-family="system-ui,sans-serif" text-anchor="middle">
    <text x="${w / 2}" y="${h / 2 - 2}" font-size="${fontSize}" font-weight="600">${label || '圖片'}</text>
    <text x="${w / 2}" y="${h / 2 + fontSize + 6}" font-size="${Math.round(fontSize * 0.62)}">${w} × ${h}　佔位圖</text>
  </g>
</svg>`;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
      ...SECURITY_HEADERS,
    },
  });
}

/* ------------------------------------------------------------------ */
/* sitemap / robots                                                    */
/* ------------------------------------------------------------------ */

export async function sitemap(req: Request, env: Env): Promise<Response> {
  const siteUrl = (env.SITE_URL || new URL(req.url).origin).replace(/\/+$/, '');
  const { results } = await env.DB.prepare(
    'SELECT slug, published_at FROM pages WHERE published_doc IS NOT NULL ORDER BY kind ASC',
  ).all<{ slug: string; published_at: string | null }>();

  const news = await env.DB.prepare("SELECT slug, updated_at FROM news WHERE status='published'").all<{
    slug: string;
    updated_at: string;
  }>();
  const products = await env.DB.prepare("SELECT slug, updated_at FROM products WHERE status='published'").all<{
    slug: string;
    updated_at: string;
  }>();

  const entries: { loc: string; lastmod?: string; priority: string }[] = [];
  for (const p of results ?? []) {
    entries.push({
      loc: p.slug === 'home' ? `${siteUrl}/` : `${siteUrl}/${p.slug}`,
      lastmod: p.published_at ?? undefined,
      priority: p.slug === 'home' ? '1.0' : '0.7',
    });
  }
  for (const n of news.results ?? []) {
    entries.push({ loc: `${siteUrl}/news/${n.slug}`, lastmod: n.updated_at, priority: '0.5' });
  }
  for (const p of products.results ?? []) {
    entries.push({ loc: `${siteUrl}/products/${p.slug}`, lastmod: p.updated_at, priority: '0.6' });
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    entries
      .map(
        (e) =>
          `  <url><loc>${escapeHtml(e.loc)}</loc>` +
          (e.lastmod ? `<lastmod>${escapeHtml(e.lastmod)}</lastmod>` : '') +
          `<priority>${e.priority}</priority></url>`,
      )
      .join('\n') +
    `\n</urlset>\n`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}

export function robots(req: Request, env: Env): Response {
  const siteUrl = (env.SITE_URL || new URL(req.url).origin).replace(/\/+$/, '');
  const isProduction = env.ENVIRONMENT === 'production';
  const body = isProduction
    ? `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${siteUrl}/sitemap.xml\n`
    : `User-agent: *\nDisallow: /\n`;
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
}

export function notFoundPage(): Response {
  const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>找不到頁面｜簡水餃</title>
<style>
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
    font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;
    background:#FAF6F0;color:#1F2328;text-align:center;padding:24px}
  .box{max-width:460px}
  h1{font-size:64px;margin:0;color:#C2462F;letter-spacing:.04em}
  p{color:#6B7280;line-height:1.8}
  a{display:inline-block;margin-top:16px;background:#C2462F;color:#fff;
    padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:600}
</style></head>
<body><div class="box">
  <h1>404</h1>
  <p>找不到這個頁面，可能是網址輸入錯誤，或這個頁面已經移除。</p>
  <a href="/">回到首頁</a>
</div></body></html>`;
  return new Response(html, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...SECURITY_HEADERS },
  });
}

export const missing = () => notFound();
