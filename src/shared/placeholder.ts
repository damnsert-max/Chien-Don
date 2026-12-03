/**
 * 開發階段用的中性佔位圖。
 * 由 Worker 的 /placeholder.svg 路由即時產生，不使用任何外部圖庫、
 * 也不沿用參考網站的素材。正式圖片一律由後台素材庫上傳取代。
 */
export function placeholderUrl(width: number, height: number, label = ''): string {
  const p = new URLSearchParams({ w: String(width), h: String(height) });
  if (label) p.set('t', label);
  return `/placeholder.svg?${p.toString()}`;
}

export const PLACEHOLDER_PREFIX = '/placeholder.svg';

export const isPlaceholder = (url: string | undefined | null): boolean =>
  Boolean(url && url.startsWith(PLACEHOLDER_PREFIX));
