/**
 * 頁面：草稿 / 預覽 / 發布 / 版本紀錄 / 還原
 *
 * 核心保證：
 *  - 草稿寫在 pages.draft_doc，正式網站只讀 pages.published_doc，
 *    所以未發布的草稿完全不影響正式網站。
 *  - 每次發布都會先寫入一筆 page_versions 再更新 published_doc，
 *    發布失敗（例如資料不合法）不會動到原本的正式版本。
 */
import type { Env } from '../lib/env';
import { badRequest, json, notFound, nowIso, readJson } from '../lib/http';
import { audit, requireAuth, requireRole } from '../lib/auth';
import { getPageRow, parseDoc, toPageSummary } from '../lib/data';
import { sanitizePageDoc, LIMITS } from '../../src/shared/sanitize';
import { sanitizeDeps } from '../../src/shared/blockTemplates';
import { uid, slugify } from '../../src/shared/id';
import type { PageDoc, PageVersion } from '../../src/shared/types';

const MAX_VERSIONS_KEPT = 60;

/** 列出所有頁面 */
export async function listPages(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  const { results } = await env.DB.prepare('SELECT * FROM pages ORDER BY kind ASC, created_at ASC').all<
    Parameters<typeof toPageSummary>[0]
  >();
  return json({ ok: true, pages: (results ?? []).map(toPageSummary) });
}

/** 讀取草稿（編輯器進入時呼叫） */
export async function getDraft(req: Request, env: Env, slug: string): Promise<Response> {
  await requireAuth(env, req, false);
  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');
  const draft = parseDoc(row.draft_doc) ?? parseDoc(row.published_doc);
  if (!draft) throw notFound('此頁面尚無內容');
  return json({
    ok: true,
    page: toPageSummary(row),
    doc: draft,
    publishedDoc: parseDoc(row.published_doc),
  });
}

/** 儲存草稿（自動儲存與手動儲存共用） */
export async function saveDraft(req: Request, env: Env, slug: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');

  const body = await readJson<{ doc?: unknown; silent?: boolean }>(req, LIMITS.docBytes);
  if (!body.doc) throw badRequest('缺少頁面內容');

  const doc = sanitizePageDoc(body.doc, sanitizeDeps);
  if (doc.blocks.length === 0) throw badRequest('頁面至少需要一個區塊');

  const now = nowIso();
  const docJson = JSON.stringify({ ...doc, updatedAt: now });
  if (docJson.length > LIMITS.docBytes) throw badRequest('頁面內容過大');

  await env.DB.prepare('UPDATE pages SET draft_doc = ?2, draft_updated_at = ?3, updated_at = ?3 WHERE id = ?1')
    .bind(row.id, docJson, now)
    .run();

  // 自動儲存不寫操作紀錄，避免紀錄被淹沒
  if (!body.silent) await audit(env, ctx, 'page.draft.save', slug, `${doc.blocks.length} 個區塊`);

  return json({ ok: true, savedAt: now, doc });
}

/** 正式發布 */
export async function publishPage(req: Request, env: Env, slug: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin', 'editor']);

  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');

  const body = await readJson<{ doc?: unknown; note?: string }>(req, LIMITS.docBytes);
  // 以傳入的內容為主；沒有傳就發布目前草稿
  const source = body.doc ?? parseDoc(row.draft_doc);
  if (!source) throw badRequest('沒有可發布的內容');

  const doc = sanitizePageDoc(source, sanitizeDeps);
  if (doc.blocks.length === 0) throw badRequest('頁面至少需要一個區塊，已保留原本的正式版本');

  const now = nowIso();
  const versionId = uid('ver');
  const docJson = JSON.stringify({ ...doc, updatedAt: now });
  if (docJson.length > LIMITS.docBytes) throw badRequest('頁面內容過大，已保留原本的正式版本');

  const note = String(body.note ?? '').slice(0, 300);
  const label = new Date(now).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });

  // 先寫版本，再更新正式內容；用 batch 保證兩者一起成功或一起失敗
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO page_versions (id, page_id, label, kind, doc, note, created_by, created_by_name, created_at)
       VALUES (?1, ?2, ?3, 'publish', ?4, ?5, ?6, ?7, ?8)`,
    ).bind(versionId, row.id, label, docJson, note, ctx.admin.id, ctx.admin.username, now),
    env.DB.prepare(
      `UPDATE pages SET published_doc = ?2, draft_doc = ?2, published_at = ?3,
              draft_updated_at = ?3, published_version_id = ?4, updated_at = ?3
        WHERE id = ?1`,
    ).bind(row.id, docJson, now, versionId),
  ]);

  await pruneVersions(env, row.id);
  await audit(env, ctx, 'page.publish', slug, `版本 ${label}${note ? `（${note}）` : ''}`);

  const updated = await getPageRow(env, slug);
  return json({ ok: true, publishedAt: now, versionId, page: updated ? toPageSummary(updated) : null });
}

/** 版本紀錄 */
export async function listVersions(req: Request, env: Env, slug: string): Promise<Response> {
  await requireAuth(env, req, false);
  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');

  const { results } = await env.DB.prepare(
    `SELECT id, page_id, label, kind, note, created_by, created_by_name, created_at
       FROM page_versions WHERE page_id = ?1 ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(row.id)
    .all<{
      id: string;
      page_id: string;
      label: string;
      kind: PageVersion['kind'];
      note: string;
      created_by: string | null;
      created_by_name: string;
      created_at: string;
    }>();

  const versions: PageVersion[] = (results ?? []).map((v) => ({
    id: v.id,
    pageId: v.page_id,
    label: v.label,
    kind: v.kind,
    note: v.note,
    createdBy: v.created_by,
    createdByName: v.created_by_name,
    createdAt: v.created_at,
  }));

  return json({ ok: true, versions, currentVersionId: row.published_version_id });
}

/** 讀取某個歷史版本的內容（用於比對 / 預覽） */
export async function getVersion(req: Request, env: Env, slug: string, versionId: string): Promise<Response> {
  await requireAuth(env, req, false);
  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');
  const v = await env.DB.prepare('SELECT doc FROM page_versions WHERE id = ?1 AND page_id = ?2')
    .bind(versionId, row.id)
    .first<{ doc: string }>();
  if (!v) throw notFound('找不到此版本');
  return json({ ok: true, doc: parseDoc(v.doc) });
}

/**
 * 還原歷史版本：把該版本寫回「草稿」。
 * 不直接改動正式網站 —— 使用者確認後再按發布，符合「草稿不影響正式網站」。
 */
export async function restoreVersion(req: Request, env: Env, slug: string, versionId: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');

  const v = await env.DB.prepare('SELECT doc, label FROM page_versions WHERE id = ?1 AND page_id = ?2')
    .bind(versionId, row.id)
    .first<{ doc: string; label: string }>();
  if (!v) throw notFound('找不到此版本');

  const doc = sanitizePageDoc(parseDoc(v.doc), sanitizeDeps);
  if (doc.blocks.length === 0) throw badRequest('此版本內容無法還原');

  const now = nowIso();
  const docJson = JSON.stringify({ ...doc, updatedAt: now });

  // 還原前先把目前草稿存成快照，避免誤還原後找不回來
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO page_versions (id, page_id, label, kind, doc, note, created_by, created_by_name, created_at)
       VALUES (?1, ?2, ?3, 'snapshot', ?4, ?5, ?6, ?7, ?8)`,
    ).bind(
      uid('ver'),
      row.id,
      `還原前的草稿（${new Date(now).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })}）`,
      row.draft_doc ?? docJson,
      `還原至「${v.label}」之前的自動快照`,
      ctx.admin.id,
      ctx.admin.username,
      now,
    ),
    env.DB.prepare('UPDATE pages SET draft_doc = ?2, draft_updated_at = ?3, updated_at = ?3 WHERE id = ?1').bind(
      row.id,
      docJson,
      now,
    ),
  ]);

  await audit(env, ctx, 'page.version.restore', slug, `還原至 ${v.label}（已載入草稿，尚未發布）`);
  return json({ ok: true, doc, restoredFrom: v.label });
}

/** 建立新頁面（頁面管理用） */
export async function createPage(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const body = await readJson<{ title?: string; slug?: string }>(req, 10_000);
  const title = String(body.title ?? '').trim().slice(0, 120);
  if (!title) throw badRequest('請輸入頁面標題');
  const slug = slugify(String(body.slug ?? title));
  if (slug === 'home') throw badRequest('home 為首頁保留代稱');

  const exists = await getPageRow(env, slug);
  if (exists) throw badRequest('此網址代稱已被使用');

  const now = nowIso();
  const doc: PageDoc = {
    schema: 1,
    blocks: [],
    theme: sanitizePageDoc({}, sanitizeDeps).theme,
    seo: { title, description: '', keywords: '', ogImage: null, canonical: '', noindex: false, jsonLdExtra: '' },
  };
  await env.DB.prepare(
    `INSERT INTO pages (id, slug, title, kind, draft_doc, published_doc, draft_updated_at,
                        published_at, published_version_id, created_at, updated_at)
     VALUES (?1, ?2, ?3, 'page', ?4, NULL, ?5, NULL, NULL, ?5, ?5)`,
  )
    .bind(uid('pg'), slug, title, JSON.stringify(doc), now)
    .run();

  await audit(env, ctx, 'page.create', slug, title);
  const row = await getPageRow(env, slug);
  return json({ ok: true, page: row ? toPageSummary(row) : null });
}

/** 刪除頁面（首頁不可刪） */
export async function deletePage(req: Request, env: Env, slug: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const row = await getPageRow(env, slug);
  if (!row) throw notFound('找不到此頁面');
  if (row.kind === 'home') throw badRequest('首頁不可刪除');
  await env.DB.prepare('DELETE FROM pages WHERE id = ?1').bind(row.id).run();
  await audit(env, ctx, 'page.delete', slug, row.title);
  return json({ ok: true });
}

async function pruneVersions(env: Env, pageId: string): Promise<void> {
  await env.DB.prepare(
    `DELETE FROM page_versions
      WHERE page_id = ?1
        AND id NOT IN (
          SELECT id FROM page_versions WHERE page_id = ?1 ORDER BY created_at DESC LIMIT ?2
        )`,
  )
    .bind(pageId, MAX_VERSIONS_KEPT)
    .run();
}
