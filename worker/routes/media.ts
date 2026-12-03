/**
 * 圖片素材庫（Cloudflare R2）
 *
 * 安全重點：
 *  - 只接受白名單的圖片格式，且以「檔案實際位元組」(magic bytes) 驗證，
 *    不信任瀏覽器送來的 Content-Type 或副檔名。
 *  - 不接受 SVG（可內嵌腳本，屬 XSS 風險）。
 *  - 檔名由伺服器重新產生，避免路徑穿越與覆寫既有物件。
 *  - 輸出時明確指定 Content-Type 並加上 nosniff 與 inline 處置。
 */
import type { Env } from '../lib/env';
import { badRequest, forbidden, json, notFound, nowIso, readJson, sameOrigin } from '../lib/http';
import { audit, requireAuth, requireRole } from '../lib/auth';
import { toMedia, type MediaRow } from '../lib/data';
import { uid } from '../../src/shared/id';

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB

const ALLOWED: { mime: string; ext: string; test: (b: Uint8Array) => boolean }[] = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    ext: 'png',
    test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  },
  {
    mime: 'image/gif',
    ext: 'gif',
    test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38,
  },
  {
    mime: 'image/webp',
    ext: 'webp',
    test: (b) =>
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
  {
    mime: 'image/avif',
    ext: 'avif',
    test: (b) =>
      b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70 &&
      b[8] === 0x61 && b[9] === 0x76 && b[10] === 0x69 && b[11] === 0x66,
  },
];

function detect(bytes: Uint8Array): { mime: string; ext: string } | null {
  if (bytes.length < 16) return null;
  for (const a of ALLOWED) if (a.test(bytes)) return { mime: a.mime, ext: a.ext };
  return null;
}

/** 讀取圖片的實際寬高（不依賴外部套件） */
function readDimensions(bytes: Uint8Array, mime: string): { width: number | null; height: number | null } {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (mime === 'image/png') {
      return { width: dv.getUint32(16), height: dv.getUint32(20) };
    }
    if (mime === 'image/gif') {
      return { width: dv.getUint16(6, true), height: dv.getUint16(8, true) };
    }
    if (mime === 'image/jpeg') {
      let o = 2;
      while (o + 9 < bytes.length) {
        if (bytes[o] !== 0xff) {
          o++;
          continue;
        }
        const marker = bytes[o + 1];
        const len = dv.getUint16(o + 2);
        // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: dv.getUint16(o + 5), width: dv.getUint16(o + 7) };
        }
        o += 2 + len;
      }
    }
    if (mime === 'image/webp') {
      // VP8X (擴充格式)
      const fourcc = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (fourcc === 'VP8X') {
        const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
        const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
        return { width: w, height: h };
      }
      if (fourcc === 'VP8 ') {
        return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
      }
    }
  } catch {
    /* 讀不到就當作未知 */
  }
  return { width: null, height: null };
}

const safeName = (n: string): string =>
  (n || 'image')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .replace(/^[._-]+/, '')
    .slice(0, 120) || 'image';

/* ------------------------------------------------------------------ */

export async function listMedia(req: Request, env: Env): Promise<Response> {
  await requireAuth(env, req, false);
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
  const category = (url.searchParams.get('category') || '').trim().slice(0, 60);
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') || '120')));

  const where: string[] = [];
  const binds: unknown[] = [];
  if (q) {
    where.push('(filename LIKE ?' + (binds.length + 1) + ' OR alt LIKE ?' + (binds.length + 1) + ')');
    binds.push(`%${q}%`);
  }
  if (category && category !== '全部') {
    where.push('category = ?' + (binds.length + 1));
    binds.push(category);
  }
  const sql =
    'SELECT * FROM media' +
    (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
    ` ORDER BY created_at DESC LIMIT ${limit}`;

  const stmt = binds.length ? env.DB.prepare(sql).bind(...binds) : env.DB.prepare(sql);
  const { results } = await stmt.all<MediaRow>();

  const cats = await env.DB.prepare('SELECT DISTINCT category FROM media ORDER BY category ASC').all<{
    category: string;
  }>();

  return json({
    ok: true,
    items: (results ?? []).map(toMedia),
    categories: (cats.results ?? []).map((c) => c.category),
  });
}

export async function uploadMedia(req: Request, env: Env): Promise<Response> {
  const ctx = await requireAuth(env, req, false);
  if (!sameOrigin(req, env)) throw forbidden('請求來源不被允許');
  // multipart 不是 JSON，CSRF 另外用表單欄位比對
  const form = await req.formData();
  const csrf = String(form.get('csrfToken') ?? '');
  const { sha256Hex } = await import('../lib/crypto');
  const { hexEqual } = await import('../lib/crypto');
  const session = await env.DB.prepare('SELECT csrf_hash FROM sessions WHERE id = ?1')
    .bind(ctx.sessionId)
    .first<{ csrf_hash: string }>();
  if (!session || !hexEqual(await sha256Hex(csrf), session.csrf_hash)) {
    throw forbidden('CSRF token 不正確');
  }

  const file = form.get('file');
  if (!(file instanceof File)) throw badRequest('請選擇檔案');
  if (file.size === 0) throw badRequest('檔案是空的');
  if (file.size > MAX_UPLOAD_BYTES) throw badRequest('檔案大小上限為 8 MB');

  const buf = new Uint8Array(await file.arrayBuffer());
  const kind = detect(buf);
  if (!kind) {
    await audit(env, ctx, 'media.upload.rejected', safeName(file.name), '非允許的圖片格式');
    throw badRequest('只接受 JPG / PNG / GIF / WebP / AVIF 圖片（不接受 SVG）');
  }

  const dims = readDimensions(buf, kind.mime);
  const id = uid('md');
  const key = `uploads/${new Date().toISOString().slice(0, 7)}/${id}.${kind.ext}`;

  await env.MEDIA.put(key, buf, {
    httpMetadata: {
      contentType: kind.mime,
      cacheControl: 'public, max-age=31536000, immutable',
    },
    customMetadata: { uploadedBy: ctx.admin.id, originalName: safeName(file.name) },
  });

  const category = String(form.get('category') ?? '未分類').slice(0, 60) || '未分類';
  const alt = String(form.get('alt') ?? '').slice(0, 300);
  const now = nowIso();

  await env.DB.prepare(
    `INSERT INTO media (id, r2_key, filename, mime, size, width, height, alt, category,
                        focal_x, focal_y, created_by, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 0.5, 0.5, ?10, ?11)`,
  )
    .bind(id, key, safeName(file.name), kind.mime, buf.byteLength, dims.width, dims.height, alt, category, ctx.admin.id, now)
    .run();

  await audit(env, ctx, 'media.upload', safeName(file.name), `${kind.mime} ${buf.byteLength} bytes`);

  const row = await env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();
  return json({ ok: true, item: row ? toMedia(row) : null });
}

export async function patchMedia(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  const body = await readJson<{ alt?: string; category?: string; focalX?: number; focalY?: number }>(req, 20_000);
  const row = await env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();
  if (!row) throw notFound('找不到素材');

  const clamp01 = (v: unknown, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d;

  await env.DB.prepare('UPDATE media SET alt = ?2, category = ?3, focal_x = ?4, focal_y = ?5 WHERE id = ?1')
    .bind(
      id,
      typeof body.alt === 'string' ? body.alt.slice(0, 300) : row.alt,
      typeof body.category === 'string' && body.category.trim() ? body.category.slice(0, 60) : row.category,
      clamp01(body.focalX, row.focal_x),
      clamp01(body.focalY, row.focal_y),
    )
    .run();

  await audit(env, ctx, 'media.update', row.filename);
  const updated = await env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();
  return json({ ok: true, item: updated ? toMedia(updated) : null });
}

export async function deleteMedia(req: Request, env: Env, id: string): Promise<Response> {
  const ctx = await requireAuth(env, req, true);
  requireRole(ctx, ['owner', 'admin']);
  const row = await env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();
  if (!row) throw notFound('找不到素材');

  await env.MEDIA.delete(row.r2_key);
  await env.DB.prepare('DELETE FROM media WHERE id = ?1').bind(id).run();
  await audit(env, ctx, 'media.delete', row.filename);
  return json({ ok: true });
}

/** 公開讀取圖片 */
export async function serveMedia(req: Request, env: Env, key: string): Promise<Response> {
  if (!key || key.includes('..')) throw notFound();
  const obj = await env.MEDIA.get(key);
  if (!obj) throw notFound('找不到圖片');

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Content-Disposition', 'inline');
  headers.set('etag', obj.httpEtag);

  if (req.headers.get('If-None-Match') === obj.httpEtag) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(obj.body, { headers });
}
