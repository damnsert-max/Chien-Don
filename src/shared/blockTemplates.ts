/**
 * 區塊預設 props 的集中表（不含 React，所以 Worker 也能直接使用）。
 * 清洗資料時用它當「白名單模板」，前端元件庫用它建立新區塊。
 */
import * as D from './defaults';
import type { BlockPropsMap, BlockType } from './types';

export const BLOCK_TEMPLATES: { [K in BlockType]: () => BlockPropsMap[K] } = {
  header: D.defaultHeader,
  nav: D.defaultNav,
  hero: D.defaultHero,
  brandIntro: D.defaultBrandIntro,
  products: D.defaultProducts,
  imageText: D.defaultImageText,
  news: D.defaultNews,
  quickLinks: D.defaultQuickLinks,
  shipping: D.defaultShipping,
  wholesale: D.defaultWholesale,
  contact: D.defaultContact,
  footer: D.defaultFooter,
  text: D.defaultText,
  image: D.defaultImageBlock,
  buttons: D.defaultButtons,
};

export const BLOCK_TYPES = Object.keys(BLOCK_TEMPLATES) as BlockType[];

export const isKnownBlockType = (t: string): t is BlockType =>
  Object.prototype.hasOwnProperty.call(BLOCK_TEMPLATES, t);

/** 給 sanitizePageDoc 用的依賴實作 */
export const sanitizeDeps = {
  templateFor(type: string): unknown {
    return isKnownBlockType(type) ? BLOCK_TEMPLATES[type]() : undefined;
  },
  isKnownType(type: string): boolean {
    return isKnownBlockType(type);
  },
};
