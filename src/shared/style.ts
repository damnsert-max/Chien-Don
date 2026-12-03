/**
 * 樣式引擎：把區塊的 style 設定編譯成真正的 CSS。
 *
 * 為什麼不用行內 style？
 *   因為「響應式」必須靠 CSS media query 才能在正式網站正確運作
 *   （前台不需要 JS 偵測視窗寬度，SSR / 無 JS 也正確）。
 *
 * 編輯器畫布的寬度比實際視窗窄，media query 會判斷錯誤，
 * 所以同一份設定會依 mode 編譯成兩種選擇器：
 *   mode = 'site'   → @media (max-width: 1023px) / (max-width: 639px)
 *   mode = 'editor'  → .cv-tablet [data-b] / .cv-mobile [data-b]
 * 兩者的層疊順序一致，因此畫布呈現 = 正式網站呈現。
 */

import type { Align, Block, BlockStyle, Device, Resp, Shadow } from './types';

export const BREAKPOINT_TABLET = 1023;
export const BREAKPOINT_MOBILE = 639;

/** 編輯器畫布模擬的裝置寬度 */
export const DEVICE_WIDTH: Record<Device, number> = {
  desktop: 1280,
  tablet: 834,
  mobile: 390,
};

export type Level = Device;
export const LEVELS: Level[] = ['desktop', 'tablet', 'mobile'];

export type Decls = Record<string, string | number | undefined | null>;
/** key = 相對於區塊根的選擇器後綴，'' 代表區塊本身 */
export type RespRules = Record<string, Decls>;

export const SHADOWS: Record<Shadow, string> = {
  none: 'none',
  sm: '0 1px 2px rgba(17,24,39,.06), 0 1px 3px rgba(17,24,39,.1)',
  md: '0 4px 6px -1px rgba(17,24,39,.08), 0 2px 4px -2px rgba(17,24,39,.06)',
  lg: '0 10px 15px -3px rgba(17,24,39,.08), 0 4px 6px -4px rgba(17,24,39,.05)',
  xl: '0 20px 25px -5px rgba(17,24,39,.1), 0 8px 10px -6px rgba(17,24,39,.06)',
};

/** 取得某裝置的實際生效值（依 desktop → tablet → mobile 繼承） */
export function pick<T>(r: Resp<T> | undefined, device: Device): T | undefined {
  if (!r) return undefined;
  if (device === 'desktop') return r.desktop;
  if (device === 'tablet') return r.tablet ?? r.desktop;
  return r.mobile ?? r.tablet ?? r.desktop;
}

/** 只取該層「明確設定」的值，讓 CSS 層疊自然處理繼承 */
function own<T>(r: Resp<T> | undefined, level: Level): T | undefined {
  return r ? r[level] : undefined;
}

const px = (v: number | undefined | null): string | undefined =>
  v === undefined || v === null ? undefined : `${v}px`;

/** 區塊根層的樣式宣告 */
export function rootDecls(style: BlockStyle, level: Level): Decls {
  const d: Decls = {
    'padding-top': px(own(style.paddingTop, level)),
    'padding-bottom': px(own(style.paddingBottom, level)),
    'padding-left': px(own(style.paddingLeft, level)),
    'padding-right': px(own(style.paddingRight, level)),
    'margin-top': px(own(style.marginTop, level)),
    'margin-bottom': px(own(style.marginBottom, level)),
    'min-height': px(own(style.minHeight, level)),
    'font-size': px(own(style.fontSize, level)),
    'text-align': own(style.align, level),
  };

  if (level === 'desktop') {
    // 非響應式的屬性只在基準層輸出一次
    d['background-color'] = style.bgColor || undefined;
    d['color'] = style.textColor || undefined;
    d['font-family'] = style.fontFamily || undefined;
    d['font-weight'] = style.fontWeight;
    d['line-height'] = style.lineHeight;
    d['letter-spacing'] = style.letterSpacing !== undefined ? `${style.letterSpacing}px` : undefined;
    d['border-radius'] = style.radius ? `${style.radius}px` : undefined;
    d['box-shadow'] = style.shadow && style.shadow !== 'none' ? SHADOWS[style.shadow] : undefined;
    if (style.borderStyle && style.borderStyle !== 'none' && (style.borderWidth ?? 0) > 0) {
      d['border-style'] = style.borderStyle;
      d['border-width'] = `${style.borderWidth}px`;
      d['border-color'] = style.borderColor || 'currentColor';
    }
    if (style.bgImage?.url) {
      d['background-image'] = `url("${cssUrl(style.bgImage.url)}")`;
      d['background-size'] = style.bgSize || 'cover';
      d['background-position'] =
        style.bgPosition ||
        `${Math.round((style.bgImage.focalX ?? 0.5) * 100)}% ${Math.round((style.bgImage.focalY ?? 0.5) * 100)}%`;
      d['background-repeat'] = style.bgRepeat || 'no-repeat';
    }
  }
  return d;
}

/** 內容容器（置中、最大寬度） */
export function containerDecls(style: BlockStyle, level: Level): Decls {
  if (level !== 'desktop') return {};
  if (!style.maxWidth) return {};
  return { 'max-width': `${style.maxWidth}px`, 'margin-left': 'auto', 'margin-right': 'auto' };
}

/* ------------------------------------------------------------------ */
/* 顯示 / 隱藏                                                         */
/* ------------------------------------------------------------------ */

export interface Availability {
  desktop: boolean;
  tablet: boolean;
  mobile: boolean;
}

/**
 * 計算每個裝置最終是否顯示。
 * block.showOn 是編輯者的手動設定；
 * extra 由區塊自己提供（例如快速連結全部關閉 → 該裝置不顯示，避免留下空白）。
 */
export function effectiveVisibility(block: Block, extra?: Partial<Availability>): Availability {
  const base = block.visible;
  return {
    desktop: base && block.showOn.desktop && extra?.desktop !== false,
    tablet: base && block.showOn.tablet && extra?.tablet !== false,
    mobile: base && block.showOn.mobile && extra?.mobile !== false,
  };
}

/** 三個裝置都不顯示 → 整個區塊不必渲染 */
export const isHiddenEverywhere = (a: Availability): boolean =>
  !a.desktop && !a.tablet && !a.mobile;

/** 依層疊順序產生 display 宣告（只在值改變時輸出） */
function displayDecls(a: Availability, level: Level, defaultDisplay: string): Decls {
  const order: Level[] = ['desktop', 'tablet', 'mobile'];
  const idx = order.indexOf(level);
  const cur = a[level];
  const prev = idx === 0 ? null : a[order[idx - 1]];
  if (prev !== null && prev === cur) return {};
  return { display: cur ? defaultDisplay : 'none' };
}

/* ------------------------------------------------------------------ */
/* CSS 組字串                                                          */
/* ------------------------------------------------------------------ */

/** 防止 url() 內容跳脫造成 CSS injection */
export function cssUrl(url: string): string {
  return url.replace(/[\\"'()\s;{}<>]/g, (c) => encodeURIComponent(c));
}

/** 只允許安全的 CSS 值字元，避免編輯內容注入 CSS */
export function safeValue(v: string | number): string {
  const s = String(v);
  if (/[;{}<>]/.test(s)) return '';
  return s;
}

function declsToCss(decls: Decls): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(decls)) {
    if (v === undefined || v === null || v === '') continue;
    const val = safeValue(v);
    if (val === '') continue;
    out.push(`${k}:${val}`);
  }
  return out.join(';');
}

function rule(selector: string, decls: Decls): string {
  const body = declsToCss(decls);
  return body ? `${selector}{${body}}` : '';
}

export type CssMode = 'site' | 'editor';

/** 把某一層的規則包裝成正確的選擇器 / media query */
function wrapLevel(mode: CssMode, level: Level, rules: string[]): string {
  const body = rules.filter(Boolean).join('');
  if (!body) return '';
  if (level === 'desktop') return body;
  if (mode === 'site') {
    const mq = level === 'tablet' ? BREAKPOINT_TABLET : BREAKPOINT_MOBILE;
    return `@media (max-width:${mq}px){${body}}`;
  }
  return body; // editor 模式的選擇器已含 .cv-* 前綴
}

function blockSelector(mode: CssMode, level: Level, id: string, suffix: string): string {
  const base = `[data-b="${id}"]${suffix}`;
  if (mode === 'site' || level === 'desktop') return base;
  // editor：平板規則同時套用在平板與手機畫布，手機規則再覆蓋其上
  if (level === 'tablet') return `.cv-tablet ${base},.cv-mobile ${base}`;
  return `.cv-mobile ${base}`;
}

export interface BlockCssInput {
  block: Block;
  availability: Availability;
  /** 區塊自訂的響應式規則 */
  extraRules?: (level: Level) => RespRules;
  /** 區塊根的預設 display（例如 flex 版面的區塊） */
  rootDisplay?: string;
}

/** 單一區塊的完整 CSS */
export function buildBlockCss(input: BlockCssInput, mode: CssMode): string {
  const { block, availability, extraRules, rootDisplay = 'block' } = input;
  const out: string[] = [];

  for (const level of LEVELS) {
    const rules: string[] = [];
    const root: Decls = {
      ...rootDecls(block.style, level),
      ...displayDecls(availability, level, rootDisplay),
    };
    rules.push(rule(blockSelector(mode, level, block.id, ''), root));

    const container = containerDecls(block.style, level);
    if (Object.keys(container).length) {
      rules.push(rule(blockSelector(mode, level, block.id, ' .cd-container'), container));
    }

    const extra = extraRules?.(level) ?? {};
    for (const [suffix, decls] of Object.entries(extra)) {
      rules.push(rule(blockSelector(mode, level, block.id, suffix), decls));
    }

    out.push(wrapLevel(mode, level, rules));
  }
  return out.filter(Boolean).join('\n');
}

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

export const gridCols = (n: number | undefined): Decls =>
  n && n > 0 ? { 'grid-template-columns': `repeat(${Math.round(n)},minmax(0,1fr))` } : {};

export const alignToFlex = (a: Align | undefined): string =>
  a === 'center' ? 'center' : a === 'right' ? 'flex-end' : 'flex-start';

export const objectPosition = (focalX = 0.5, focalY = 0.5): string =>
  `${Math.round(focalX * 100)}% ${Math.round(focalY * 100)}%`;

export const SIZE_PADDING: Record<'sm' | 'md' | 'lg', { py: number; px: number; fs: number }> = {
  sm: { py: 8, px: 14, fs: 13 },
  md: { py: 12, px: 20, fs: 15 },
  lg: { py: 16, px: 28, fs: 17 },
};
