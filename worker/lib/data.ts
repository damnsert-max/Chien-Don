/** 資料庫讀寫：資料列 ↔ 前端型別的轉換，以及預設資料的初始化 */
import type { Env } from './env';
import { nowIso } from './http';
import { uid } from '../../src/shared/id';
import { defaultHomeDoc, defaultSiteSettings } from '../../src/shared/defaults';
import type {
  ImageRef,
  MediaItem,
  NewsPost,
  PageDoc,
  PageSummary,
  Product,
  ProductCategory,
  SiteSettings,
} from '../../src/shared/types';

export const HOME_SLUG = 'home';
export const mediaUrl = (key: string): string => `/media/${key}`;

/* ------------------------------------------------------------------ */
/* 素材                                                               */
/* ------------------------------------------------------------------ */

export interface MediaRow {
  id: string;
  r2_key: string;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string;
  category: string;
  focal_x: number;
  focal_y: number;
  created_at: string;
}

export const toMedia = (r: MediaRow): MediaItem => ({
  id: r.id,
  key: r.r2_key,
  url: mediaUrl(r.r2_key),
  filename: r.filename,
  mime: r.mime,
  size: r.size,
  width: r.width,
  height: r.height,
  alt: r.alt,
  category: r.category,
  focalX: r.focal_x,
  focalY: r.focal_y,
  createdAt: r.created_at,
});

export const mediaToImageRef = (m: MediaItem): ImageRef => ({
  id: m.id,
  url: m.url,
  alt: m.alt,
  focalX: m.focalX,
  focalY: m.focalY,
  width: m.width,
  height: m.height,
});

async function imageRefFor(env: Env, mediaId: string | null): Promise<ImageRef | null> {
  if (!mediaId) return null;
  const row = await env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(mediaId).first<MediaRow>();
  return row ? mediaToImageRef(toMedia(row)) : null;
}

/* ------------------------------------------------------------------ */
/* 商品 / 分類 / 消息                                                  */
/* ------------------------------------------------------------------ */

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  category_id: string | null;
  summary: string;
  description: string;
  price: number | null;
  compare_price: number | null;
  unit: string;
  spec: string;
  image_id: string | null;
  badge: string;
  sku: string;
  stock: number | null;
  sort: number;
  status: 'draft' | 'published';
  created_at: string;
  updated_at: string;
}

export async function listProducts(env: Env, onlyPublished: boolean): Promise<Product[]> {
  const sql = onlyPublished
    ? "SELECT * FROM products WHERE status = 'published' ORDER BY sort ASC, created_at DESC"
    : 'SELECT * FROM products ORDER BY sort ASC, created_at DESC';
  const { results } = await env.DB.prepare(sql).all<ProductRow>();
  const out: Product[] = [];
  for (const r of results ?? []) {
    out.push({
      id: r.id,
      name: r.name,
      slug: r.slug,
      categoryId: r.category_id,
      summary: r.summary,
      description: r.description,
      price: r.price,
      comparePrice: r.compare_price,
      unit: r.unit,
      spec: r.spec,
      image: await imageRefFor(env, r.image_id),
      badge: r.badge,
      sort: r.sort,
      status: r.status,
      sku: r.sku,
      stock: r.stock,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    });
  }
  return out;
}

export async function listCategories(env: Env, onlyVisible: boolean): Promise<ProductCategory[]> {
  const sql = onlyVisible
    ? 'SELECT * FROM product_categories WHERE visible = 1 ORDER BY sort ASC, name ASC'
    : 'SELECT * FROM product_categories ORDER BY sort ASC, name ASC';
  const { results } = await env.DB.prepare(sql).all<{
    id: string;
    name: string;
    slug: string;
    sort: number;
    visible: number;
  }>();
  return (results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    sort: r.sort,
    visible: Boolean(r.visible),
  }));
}

interface NewsRow {
  id: string;
  title: string;
  slug: string;
  date: string;
  excerpt: string;
  body: string;
  image_id: string | null;
  status: 'draft' | 'published';
  sort: number;
}

export async function listNews(env: Env, onlyPublished: boolean): Promise<NewsPost[]> {
  const sql = onlyPublished
    ? "SELECT * FROM news WHERE status = 'published' ORDER BY date DESC, sort ASC"
    : 'SELECT * FROM news ORDER BY date DESC, sort ASC';
  const { results } = await env.DB.prepare(sql).all<NewsRow>();
  const out: NewsPost[] = [];
  for (const r of results ?? []) {
    out.push({
      id: r.id,
      title: r.title,
      slug: r.slug,
      date: r.date,
      excerpt: r.excerpt,
      body: r.body,
      image: await imageRefFor(env, r.image_id),
      status: r.status,
      sort: r.sort,
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 全站設定                                                            */
/* ------------------------------------------------------------------ */

export async function getSetting<T>(env: Env, key: string, fallback: T): Promise<T> {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?1').bind(key).first<{ value: string }>();
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function putSetting(env: Env, key: string, value: unknown): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3`,
  )
    .bind(key, JSON.stringify(value), nowIso())
    .run();
}

export const getSiteSettings = (env: Env): Promise<SiteSettings> =>
  getSetting<SiteSettings>(env, 'site', defaultSiteSettings());

/* ------------------------------------------------------------------ */
/* 頁面                                                               */
/* ------------------------------------------------------------------ */

export interface PageRow {
  id: string;
  slug: string;
  title: string;
  kind: 'home' | 'page';
  draft_doc: string | null;
  published_doc: string | null;
  draft_updated_at: string | null;
  published_at: string | null;
  published_version_id: string | null;
  created_at: string;
  updated_at: string;
}

export const parseDoc = (s: string | null): PageDoc | null => {
  if (!s) return null;
  try {
    return JSON.parse(s) as PageDoc;
  } catch {
    return null;
  }
};

export async function getPageRow(env: Env, slug: string): Promise<PageRow | null> {
  return env.DB.prepare('SELECT * FROM pages WHERE slug = ?1').bind(slug).first<PageRow>();
}

export function toPageSummary(r: PageRow): PageSummary {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    status: r.published_doc ? 'published' : 'draft',
    draftUpdatedAt: r.draft_updated_at,
    publishedAt: r.published_at,
    hasUnpublishedChanges: Boolean(
      r.draft_doc &&
        (!r.published_doc ||
          (r.draft_updated_at && r.published_at && r.draft_updated_at > r.published_at)),
    ),
  };
}

/**
 * 確保基本資料存在：
 *  - 首頁（草稿 + 已發布都以預設版型建立，讓使用者一登入就有東西可編）
 *  - 全站設定
 * 只在資料不存在時寫入，不會覆蓋使用者的內容。
 */
export async function ensureBootstrap(env: Env): Promise<void> {
  const existing = await getPageRow(env, HOME_SLUG);
  if (!existing) {
    const doc = defaultHomeDoc();
    const now = nowIso();
    const pageId = uid('pg');
    const versionId = uid('ver');
    const docJson = JSON.stringify({ ...doc, updatedAt: now });
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO pages (id, slug, title, kind, draft_doc, published_doc, draft_updated_at,
                            published_at, published_version_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, 'home', ?4, ?4, ?5, ?5, ?6, ?5, ?5)`,
      ).bind(pageId, HOME_SLUG, '首頁', docJson, now, versionId),
      env.DB.prepare(
        `INSERT INTO page_versions (id, page_id, label, kind, doc, note, created_by, created_by_name, created_at)
         VALUES (?1, ?2, '初始版型', 'publish', ?3, '系統建立的預設首頁版型（內容為中性佔位文字）', NULL, '系統', ?4)`,
      ).bind(versionId, pageId, docJson, now),
    ]);
  }

  const settings = await env.DB.prepare('SELECT key FROM settings WHERE key = ?1').bind('site').first();
  if (!settings) await putSetting(env, 'site', defaultSiteSettings());
}
