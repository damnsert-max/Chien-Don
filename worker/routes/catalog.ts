/**
 * 商品 / 商品分類 / 最新消息
 *
 * 價格欄位允許 null，代表「尚未確認」。系統不會自動填入任何數字；
 * 前台遇到 null 會顯示「價格待設定」而不是猜一個價格。
 */
import type { Env } from '../lib/env';
import { badRequest, json, notFound, nowIso, readJson } from '../lib/http';
import { audit, requireAuth, requireRole } from '../lib/auth';
import { listCategories, listNews, listProducts } from '../lib/data';
import { slugify, uid } from '../../src/shared/id';

const str = (v: unknown, max = 300): string => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : null;
};
const money = (v: unknown): number | null => {
  const n = int(v);
  if (n === null) return null;
  if (n < 0 || n > 10_000_000) return null;
  return n;
};

/* ------------------------------ 商品 ------------------------------ */

export async function adminListProducts(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  return json({ ok: true, products: await listProducts(env, false) });
}

export async function saveProduct(req: Request, env: Env, id: string | null): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const b = await readJson<Record<string, unknown>>(req, 200_000);

  const name = str(b.name, 160).trim();
  if (!name) throw badRequest('請輸入商品名稱');

  const slug = slugify(str(b.slug, 160) || name);
  const now = nowIso();
  const status = b.status === 'published' ? 'published' : 'draft';

  const clash = await env.DB.prepare('SELECT id FROM products WHERE slug = ?1 AND id != ?2')
    .bind(slug, id ?? '')
    .first();
  if (clash) throw badRequest('此商品網址代稱已被使用');

  const fields = {
    name,
    slug,
    category_id: str(b.categoryId, 64) || null,
    summary: str(b.summary, 600),
    description: str(b.description, 20_000),
    price: money(b.price),
    compare_price: money(b.comparePrice),
    unit: str(b.unit, 40),
    spec: str(b.spec, 300),
    image_id: str(b.imageId, 64) || null,
    badge: str(b.badge, 40),
    sku: str(b.sku, 80),
    stock: int(b.stock),
    sort: int(b.sort) ?? 0,
    status,
  };

  if (id) {
    const exists = await env.DB.prepare('SELECT id FROM products WHERE id = ?1').bind(id).first();
    if (!exists) throw notFound('找不到商品');
    await env.DB.prepare(
      `UPDATE products SET name=?2, slug=?3, category_id=?4, summary=?5, description=?6, price=?7,
              compare_price=?8, unit=?9, spec=?10, image_id=?11, badge=?12, sku=?13, stock=?14,
              sort=?15, status=?16, updated_at=?17 WHERE id=?1`,
    )
      .bind(
        id, fields.name, fields.slug, fields.category_id, fields.summary, fields.description,
        fields.price, fields.compare_price, fields.unit, fields.spec, fields.image_id,
        fields.badge, fields.sku, fields.stock, fields.sort, fields.status, now,
      )
      .run();
    await audit(env, ctx, 'product.update', name, `price=${fields.price ?? '未設定'}`);
    return json({ ok: true, id });
  }

  const newId = uid('pd');
  await env.DB.prepare(
    `INSERT INTO products (id, name, slug, category_id, summary, description, price, compare_price,
                           unit, spec, image_id, badge, sku, stock, sort, status, created_at, updated_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?17)`,
  )
    .bind(
      newId, fields.name, fields.slug, fields.category_id, fields.summary, fields.description,
      fields.price, fields.compare_price, fields.unit, fields.spec, fields.image_id,
      fields.badge, fields.sku, fields.stock, fields.sort, fields.status, now,
    )
    .run();
  await audit(env, ctx, 'product.create', name, `price=${fields.price ?? '未設定'}`);
  return json({ ok: true, id: newId });
}

export async function deleteProduct(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const row = await env.DB.prepare('SELECT name FROM products WHERE id = ?1').bind(id).first<{ name: string }>();
  if (!row) throw notFound('找不到商品');
  await env.DB.prepare('DELETE FROM products WHERE id = ?1').bind(id).run();
  await audit(env, ctx, 'product.delete', row.name);
  return json({ ok: true });
}

/* ---------------------------- 商品分類 ---------------------------- */

export async function adminListCategories(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  return json({ ok: true, categories: await listCategories(env, false) });
}

export async function saveCategory(req: Request, env: Env, id: string | null): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const b = await readJson<Record<string, unknown>>(req, 20_000);
  const name = str(b.name, 80).trim();
  if (!name) throw badRequest('請輸入分類名稱');
  const slug = slugify(str(b.slug, 80) || name);
  const visible = b.visible === false ? 0 : 1;
  const sort = int(b.sort) ?? 0;

  const clash = await env.DB.prepare('SELECT id FROM product_categories WHERE slug = ?1 AND id != ?2')
    .bind(slug, id ?? '')
    .first();
  if (clash) throw badRequest('此分類網址代稱已被使用');

  if (id) {
    await env.DB.prepare('UPDATE product_categories SET name=?2, slug=?3, sort=?4, visible=?5 WHERE id=?1')
      .bind(id, name, slug, sort, visible)
      .run();
    await audit(env, ctx, 'category.update', name);
    return json({ ok: true, id });
  }
  const newId = uid('ct');
  await env.DB.prepare(
    'INSERT INTO product_categories (id, name, slug, sort, visible, created_at) VALUES (?1,?2,?3,?4,?5,?6)',
  )
    .bind(newId, name, slug, sort, visible, nowIso())
    .run();
  await audit(env, ctx, 'category.create', name);
  return json({ ok: true, id: newId });
}

export async function deleteCategory(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const row = await env.DB.prepare('SELECT name FROM product_categories WHERE id = ?1')
    .bind(id)
    .first<{ name: string }>();
  if (!row) throw notFound('找不到分類');
  await env.DB.prepare('DELETE FROM product_categories WHERE id = ?1').bind(id).run();
  await audit(env, ctx, 'category.delete', row.name);
  return json({ ok: true });
}

/* ---------------------------- 最新消息 ---------------------------- */

export async function adminListNews(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  return json({ ok: true, news: await listNews(env, false) });
}

export async function saveNews(req: Request, env: Env, id: string | null): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const b = await readJson<Record<string, unknown>>(req, 200_000);
  const title = str(b.title, 200).trim();
  if (!title) throw badRequest('請輸入消息標題');
  const slug = slugify(str(b.slug, 200) || title);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str(b.date, 10)) ? str(b.date, 10) : '';
  const status = b.status === 'published' ? 'published' : 'draft';
  const now = nowIso();

  const clash = await env.DB.prepare('SELECT id FROM news WHERE slug = ?1 AND id != ?2')
    .bind(slug, id ?? '')
    .first();
  if (clash) throw badRequest('此消息網址代稱已被使用');

  if (id) {
    const exists = await env.DB.prepare('SELECT id FROM news WHERE id = ?1').bind(id).first();
    if (!exists) throw notFound('找不到消息');
    await env.DB.prepare(
      `UPDATE news SET title=?2, slug=?3, date=?4, excerpt=?5, body=?6, image_id=?7,
              status=?8, sort=?9, updated_at=?10 WHERE id=?1`,
    )
      .bind(id, title, slug, date, str(b.excerpt, 600), str(b.body, 20_000), str(b.imageId, 64) || null, status, int(b.sort) ?? 0, now)
      .run();
    await audit(env, ctx, 'news.update', title);
    return json({ ok: true, id });
  }

  const newId = uid('nw');
  await env.DB.prepare(
    `INSERT INTO news (id, title, slug, date, excerpt, body, image_id, status, sort, created_at, updated_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?10)`,
  )
    .bind(newId, title, slug, date, str(b.excerpt, 600), str(b.body, 20_000), str(b.imageId, 64) || null, status, int(b.sort) ?? 0, now)
    .run();
  await audit(env, ctx, 'news.create', title);
  return json({ ok: true, id: newId });
}

export async function deleteNews(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const row = await env.DB.prepare('SELECT title FROM news WHERE id = ?1').bind(id).first<{ title: string }>();
  if (!row) throw notFound('找不到消息');
  await env.DB.prepare('DELETE FROM news WHERE id = ?1').bind(id).run();
  await audit(env, ctx, 'news.delete', row.title);
  return json({ ok: true });
}
