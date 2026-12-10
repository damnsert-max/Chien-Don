/**
 * 頁面資料清洗
 *
 * 任何從瀏覽器送進後端的頁面內容都必須經過這裡，理由：
 *  1. 安全：阻擋 javascript: 連結、惡意圖片來源、CSS 注入字元。
 *  2. 穩定：以「預設值為模板」重建資料，確保渲染器永遠拿到完整結構，
 *     不會因為缺欄位或型別錯誤讓整個首頁壞掉。
 *  3. 容量：限制字串長度、陣列數量與巢狀深度，避免塞爆資料庫。
 *
 * 做法是「白名單式重建」：只保留模板中存在的欄位，其餘全部丟棄。
 */

import type {
  Align,
  BlockStyle,
  BlockType,
  DeviceVisibility,
  ImageRef,
  PageDoc,
  SeoMeta,
  ThemeTokens,
} from './types';
import { defaultHomeDoc, defaultTheme } from './defaults';

export const LIMITS = {
  blocks: 120,
  arrayItems: 120,
  stringShort: 300,
  stringLong: 20_000,
  depth: 14,
  docBytes: 1_500_000,
};

/** 內文類欄位允許較長的文字 */
const LONG_KEYS = new Set(['body', 'description', 'excerpt', 'note', 'detail', 'jsonLdExtra', 'customHeadHtml', 'mapEmbedUrl']);

/** 預設值為空陣列時，用來清洗陣列元素的模板 */
const ELEMENT_TEMPLATES: Record<string, unknown> = {
  socials: { id: '', icon: 'globe', href: '', label: '', visible: true },
};

const clampNum = (n: number): number => Math.max(-100_000, Math.min(100_000, n));

function clampStr(s: string, key: string): string {
  const max = LONG_KEYS.has(key) ? LIMITS.stringLong : LIMITS.stringShort;
  // 移除控制字元（保留換行與 tab）
  const cleaned = Array.from(s)
    .filter((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      if (c === 9 || c === 10 || c === 13) return true;
      return c >= 32 && c !== 127;
    })
    .join('');
  return cleaned.slice(0, max);
}

/* ------------------------------------------------------------------ */
/* 連結與圖片來源                                                      */
/* ------------------------------------------------------------------ */

/** 只允許安全的連結協定 */
export function sanitizeHref(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const h = raw.trim().slice(0, 2000);
  if (!h) return '';
  if (/^(https?:\/\/|mailto:|tel:|\/|#|\.\/|\.\.\/)/i.test(h)) return h;
  return '';
}

/**
 * 圖片來源白名單：站內路徑、HTTPS、以及 data:image。
 * 這樣就擋掉 javascript: 與其他可執行的 scheme。
 */
export function sanitizeImageUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const u = raw.trim().slice(0, 4000);
  if (!u) return '';
  if (u.startsWith('/')) return u;
  if (/^https:\/\//i.test(u)) return u;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(u)) return u;
  return '';
}

export function sanitizeImageRef(raw: unknown): ImageRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const url = sanitizeImageUrl(o.url);
  if (!url) return null;
  const num = (v: unknown, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d;
  const dim = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(20000, Math.round(v)) : null;
  return {
    id: typeof o.id === 'string' ? o.id.slice(0, 64) : null,
    url,
    alt: typeof o.alt === 'string' ? clampStr(o.alt, 'alt') : '',
    focalX: num(o.focalX, 0.5),
    focalY: num(o.focalY, 0.5),
    width: dim(o.width),
    height: dim(o.height),
  };
}

/** 顏色：只接受 hex / rgb(a) / hsl(a) / 常見關鍵字，避免 CSS 注入 */
export function sanitizeColor(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const c = raw.trim().slice(0, 64);
  if (!c) return '';
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
  if (/^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\)$/i.test(c)) return c;
  if (/^hsla?\(\s*[\d.]+(deg)?\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*(,\s*[\d.]+\s*)?\)$/i.test(c)) return c;
  if (/^(transparent|currentColor|inherit|none|white|black)$/i.test(c)) return c;
  return fallback;
}

/** 字型名稱：不允許引號外的危險字元 */
function sanitizeFontFamily(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const f = raw.trim().slice(0, 300);
  if (!f) return '';
  if (/[;{}<>()]/.test(f)) return fallback;
  return f;
}

/* ------------------------------------------------------------------ */
/* 泛型「以模板重建」                                                  */
/* ------------------------------------------------------------------ */

function looksLikeImage(v: unknown): boolean {
  return Boolean(v && typeof v === 'object' && 'url' in (v as object) && 'alt' in (v as object));
}

const IMAGE_KEYS = new Set(['image', 'bgImage', 'logoImage', 'favicon', 'ogImage']);
const HREF_KEYS = new Set(['href', 'canonical', 'mapEmbedUrl']);
/**
 * 「值必須是顏色」的區塊屬性名稱。
 *
 * 這裡只能放區塊屬性，不可以放主題色票的名稱（primary、text、bg、border…）。
 * 主題有自己的 sanitizeTheme()，根本不會走到這裡；
 * 而 `text` 在區塊裡是「文字內容」的欄位名（頁首公告、自訂文字區塊、
 * 品牌介紹與團購的條列特色都用它）。把 `text` 當成顏色的話，
 * 使用者打的字會因為「不是合法色碼」而被整個還原成預設值 ——
 * 後台看起來能編輯，存檔後卻永遠改不動。
 */
const COLOR_KEYS = new Set([
  'bgColor', 'textColor', 'borderColor', 'iconColor', 'cardBg',
]);

function sanitizeByTemplate(template: unknown, value: unknown, key: string, depth: number): unknown {
  if (depth > LIMITS.depth) return template;

  // 圖片欄位（模板可能是 null）
  if (IMAGE_KEYS.has(key) || looksLikeImage(template)) {
    return sanitizeImageRef(value);
  }

  if (template === null || template === undefined) {
    // 模板沒有型別資訊：保守起見只接受基本型別
    if (value === null || value === undefined) return template ?? null;
    if (typeof value === 'string') return clampStr(value, key);
    if (typeof value === 'number') return Number.isFinite(value) ? clampNum(value) : null;
    if (typeof value === 'boolean') return value;
    return template ?? null;
  }

  if (typeof template === 'string') {
    if (typeof value !== 'string') return template;
    if (HREF_KEYS.has(key)) return sanitizeHref(value);
    if (COLOR_KEYS.has(key)) return sanitizeColor(value, template);
    if (key === 'fontFamily') return sanitizeFontFamily(value, template);
    return clampStr(value, key);
  }

  if (typeof template === 'number') {
    return typeof value === 'number' && Number.isFinite(value) ? clampNum(value) : template;
  }

  if (typeof template === 'boolean') {
    return typeof value === 'boolean' ? value : template;
  }

  if (Array.isArray(template)) {
    if (!Array.isArray(value)) return template;
    const elementTemplate = template[0] ?? ELEMENT_TEMPLATES[key] ?? null;
    return value
      .slice(0, LIMITS.arrayItems)
      .map((item) => sanitizeByTemplate(elementTemplate, item, key === 'links' ? 'links' : `${key}[]`, depth + 1));
  }

  if (typeof template === 'object') {
    const t = template as Record<string, unknown>;
    const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(t)) {
      out[k] = sanitizeByTemplate(t[k], v[k], k, depth + 1);
    }
    return out;
  }

  return template;
}

/* ------------------------------------------------------------------ */
/* 區塊樣式                                                            */
/* ------------------------------------------------------------------ */

const ALIGNS: Align[] = ['left', 'center', 'right'];
const SHADOW_VALUES = ['none', 'sm', 'md', 'lg', 'xl'];
const BORDER_STYLES = ['none', 'solid', 'dashed', 'dotted'];
const BG_SIZES = ['cover', 'contain', 'auto'];

function respNumber(raw: unknown, min: number, max: number): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const d of ['desktop', 'tablet', 'mobile']) {
    const v = o[d];
    if (typeof v === 'number' && Number.isFinite(v)) out[d] = Math.max(min, Math.min(max, Math.round(v)));
  }
  return Object.keys(out).length ? out : undefined;
}

function respEnum<T extends string>(raw: unknown, allowed: readonly T[]): Record<string, T> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const out: Record<string, T> = {};
  for (const d of ['desktop', 'tablet', 'mobile']) {
    const v = o[d];
    if (typeof v === 'string' && (allowed as readonly string[]).includes(v)) out[d] = v as T;
  }
  return Object.keys(out).length ? out : undefined;
}

const pickEnum = <T extends string>(raw: unknown, allowed: readonly string[]): T | undefined =>
  typeof raw === 'string' && allowed.includes(raw) ? (raw as T) : undefined;

const pickNum = (raw: unknown, min: number, max: number): number | undefined =>
  typeof raw === 'number' && Number.isFinite(raw) ? Math.max(min, Math.min(max, raw)) : undefined;

export function sanitizeStyle(raw: unknown): BlockStyle {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const s: BlockStyle = {};

  const bgColor = sanitizeColor(o.bgColor);
  if (bgColor) s.bgColor = bgColor;
  const textColor = sanitizeColor(o.textColor);
  if (textColor) s.textColor = textColor;

  const bgImage = sanitizeImageRef(o.bgImage);
  if (bgImage) {
    s.bgImage = bgImage;
    s.bgSize = pickEnum(o.bgSize, BG_SIZES) ?? 'cover';
    s.bgRepeat = o.bgRepeat === 'repeat' ? 'repeat' : 'no-repeat';
    const overlay = pickNum(o.bgOverlay, 0, 1);
    if (overlay !== undefined) s.bgOverlay = overlay;
    if (typeof o.bgPosition === 'string' && /^[\w\s%.-]{0,40}$/.test(o.bgPosition)) {
      s.bgPosition = o.bgPosition;
    }
  }

  const ff = sanitizeFontFamily(o.fontFamily, '');
  if (ff) s.fontFamily = ff;
  const fs = respNumber(o.fontSize, 8, 200);
  if (fs) s.fontSize = fs;
  const fw = pickNum(o.fontWeight, 100, 900);
  if (fw !== undefined) s.fontWeight = Math.round(fw / 100) * 100;
  const lh = pickNum(o.lineHeight, 0.8, 3);
  if (lh !== undefined) s.lineHeight = lh;
  const ls = pickNum(o.letterSpacing, -5, 20);
  if (ls !== undefined) s.letterSpacing = ls;
  const align = respEnum<Align>(o.align, ALIGNS);
  if (align) s.align = align;

  for (const k of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight'] as const) {
    const v = respNumber(o[k], 0, 400);
    if (v) s[k] = v;
  }
  for (const k of ['marginTop', 'marginBottom'] as const) {
    const v = respNumber(o[k], -200, 400);
    if (v) s[k] = v;
  }
  const minH = respNumber(o.minHeight, 0, 2000);
  if (minH) s.minHeight = minH;

  const maxW = pickNum(o.maxWidth, 0, 3000);
  if (maxW !== undefined) s.maxWidth = Math.round(maxW);

  const bs = pickEnum<NonNullable<BlockStyle['borderStyle']>>(o.borderStyle, BORDER_STYLES);
  if (bs) s.borderStyle = bs;
  const bw = pickNum(o.borderWidth, 0, 40);
  if (bw !== undefined) s.borderWidth = Math.round(bw);
  const bc = sanitizeColor(o.borderColor);
  if (bc) s.borderColor = bc;
  const radius = pickNum(o.radius, 0, 400);
  if (radius !== undefined) s.radius = Math.round(radius);
  const shadow = pickEnum<NonNullable<BlockStyle['shadow']>>(o.shadow, SHADOW_VALUES);
  if (shadow) s.shadow = shadow;

  return s;
}

function sanitizeShowOn(raw: unknown): DeviceVisibility {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    desktop: o.desktop !== false,
    tablet: o.tablet !== false,
    mobile: o.mobile !== false,
  };
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/* ------------------------------------------------------------------ */
/* 主題與 SEO                                                          */
/* ------------------------------------------------------------------ */

export function sanitizeTheme(raw: unknown): ThemeTokens {
  const d = defaultTheme();
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    primary: sanitizeColor(o.primary, d.primary) || d.primary,
    primaryDark: sanitizeColor(o.primaryDark, d.primaryDark) || d.primaryDark,
    secondary: sanitizeColor(o.secondary, d.secondary) || d.secondary,
    accent: sanitizeColor(o.accent, d.accent) || d.accent,
    text: sanitizeColor(o.text, d.text) || d.text,
    textMuted: sanitizeColor(o.textMuted, d.textMuted) || d.textMuted,
    bg: sanitizeColor(o.bg, d.bg) || d.bg,
    bgAlt: sanitizeColor(o.bgAlt, d.bgAlt) || d.bgAlt,
    border: sanitizeColor(o.border, d.border) || d.border,
    fontFamily: sanitizeFontFamily(o.fontFamily, d.fontFamily) || d.fontFamily,
    radius: pickNum(o.radius, 0, 80) ?? d.radius,
    containerWidth: pickNum(o.containerWidth, 600, 2400) ?? d.containerWidth,
  };
}

export function sanitizeSeo(raw: unknown): SeoMeta {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  let jsonLd = '';
  if (typeof o.jsonLdExtra === 'string' && o.jsonLdExtra.trim()) {
    // 必須是合法 JSON，否則丟棄（避免把任意字串塞進 <script>）
    try {
      JSON.parse(o.jsonLdExtra);
      jsonLd = o.jsonLdExtra.slice(0, LIMITS.stringLong);
    } catch {
      jsonLd = '';
    }
  }
  return {
    title: typeof o.title === 'string' ? clampStr(o.title, 'title') : '',
    description: typeof o.description === 'string' ? clampStr(o.description, 'description').slice(0, 400) : '',
    keywords: typeof o.keywords === 'string' ? clampStr(o.keywords, 'keywords') : '',
    ogImage: sanitizeImageRef(o.ogImage),
    canonical: sanitizeHref(o.canonical),
    noindex: o.noindex === true,
    jsonLdExtra: jsonLd,
  };
}

/* ------------------------------------------------------------------ */
/* 整份頁面                                                            */
/* ------------------------------------------------------------------ */

export interface SanitizeDeps {
  /** 取得某型別的預設 props 作為模板；未知型別回 undefined */
  templateFor(type: string): unknown;
  /** 型別是否存在 */
  isKnownType(type: string): boolean;
}

export function sanitizePageDoc(raw: unknown, deps: SanitizeDeps): PageDoc {
  const fallback = defaultHomeDoc();
  if (!raw || typeof raw !== 'object') return fallback;
  const o = raw as Record<string, unknown>;

  const blocksIn = Array.isArray(o.blocks) ? o.blocks.slice(0, LIMITS.blocks) : [];
  const seenIds = new Set<string>();
  const blocks: PageDoc['blocks'] = [];

  for (const b of blocksIn) {
    if (!b || typeof b !== 'object') continue;
    const bo = b as Record<string, unknown>;
    const type = typeof bo.type === 'string' ? bo.type : '';
    if (!deps.isKnownType(type)) continue;

    const template = deps.templateFor(type);
    if (template === undefined) continue;

    let id = typeof bo.id === 'string' && ID_RE.test(bo.id) ? bo.id : '';
    if (!id || seenIds.has(id)) {
      // id 不合法或重複 → 重新產生，避免 CSS 選擇器衝突
      id = `b${blocks.length}_${Math.random().toString(36).slice(2, 10)}`;
    }
    seenIds.add(id);

    blocks.push({
      id,
      type: type as BlockType,
      name: typeof bo.name === 'string' ? clampStr(bo.name, 'name').slice(0, 80) : type,
      visible: bo.visible !== false,
      locked: bo.locked === true,
      showOn: sanitizeShowOn(bo.showOn),
      style: sanitizeStyle(bo.style),
      props: sanitizeByTemplate(template, bo.props, 'props', 0),
    } as PageDoc['blocks'][number]);
  }

  return {
    schema: 1,
    blocks: blocks.length ? blocks : [],
    theme: sanitizeTheme(o.theme),
    seo: sanitizeSeo(o.seo),
    updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt.slice(0, 40) : undefined,
  };
}
