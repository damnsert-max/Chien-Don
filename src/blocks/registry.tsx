/**
 * 區塊註冊表 —— 整個模組化首頁的核心。
 *
 * 新增一種區塊只需要：
 *   1. types.ts 增加 props 型別 + BlockPropsMap 一行
 *   2. defaults.ts 增加 defaultXxx()
 *   3. 寫一個元件
 *   4. 在這張表加一筆
 * 其他地方（編輯器、左側元件庫、右側設定、前台渲染）都會自動支援。
 */
import type { ComponentType } from 'react';
import type { Availability, Decls, Level, RespRules } from '@shared/style';
import { alignToFlex, gridCols } from '@shared/style';
import type { Block, BlockPropsMap, BlockType } from '@shared/types';
import { BLOCK_TEMPLATES } from '@shared/blockTemplates';

import { HeaderBlock, NavBlock } from './components/Header';
import { HeroBlock } from './components/Hero';
import { BrandIntroBlock, ImageTextBlock, WholesaleBlock } from './components/Sections';
import { ProductsBlock } from './components/Products';
import { NewsBlock } from './components/News';
import { QuickLinksBlock, quickLinksAvailability } from './components/QuickLinks';
import { ShippingBlock, ContactBlock } from './components/Features';
import { FooterBlock } from './components/Footer';
import { TextBlock, ImageBlock, ButtonsBlock } from './components/Custom';

export type BlockGroup = '版面結構' | '首頁區塊' | '自訂元件';

export interface BlockDef<K extends BlockType = BlockType> {
  type: K;
  /** 元件庫顯示名稱 */
  label: string;
  /** 元件庫說明 */
  hint: string;
  icon: string;
  group: BlockGroup;
  /** 預設只允許一個（頁首 / 頁尾） */
  singleton?: boolean;
  /** 建立新區塊時的預設 props */
  make: () => BlockPropsMap[K];
  /** 建立新區塊時的預設 style */
  makeStyle?: () => Block['style'];
  Component: ComponentType<{ block: Block<K> }>;
  /** 區塊外殼是否自帶 .cd-container（元件內部自行處理則為 false） */
  selfContainer?: boolean;
  /** 前台用的 anchor id，讓導覽的 #錨點 可直接運作 */
  anchor?: string;
  /** 依裝置產生額外的響應式 CSS */
  extraRules?: (props: BlockPropsMap[K], level: Level) => RespRules;
  /** 區塊自己決定在某裝置是否有內容可顯示（例如快速連結全關） */
  availability?: (props: BlockPropsMap[K]) => Availability;
  /** 區塊根的預設 display */
  rootDisplay?: string;
}

const sectionPad = (top: number, bottom: number) => ({
  paddingTop: { desktop: top, tablet: Math.round(top * 0.75), mobile: Math.round(top * 0.6) },
  paddingBottom: { desktop: bottom, tablet: Math.round(bottom * 0.75), mobile: Math.round(bottom * 0.6) },
  paddingLeft: { desktop: 24, mobile: 16 },
  paddingRight: { desktop: 24, mobile: 16 },
});

/** 共用：欄數格線 */
const colsRule =
  (selector: string) =>
  (props: { columns?: { desktop?: number; tablet?: number; mobile?: number } }, level: Level): RespRules => {
    const n = props.columns?.[level];
    const out: RespRules = {};
    if (n) out[selector] = gridCols(n);
    return out;
  };

const defs: { [K in BlockType]: BlockDef<K> } = {
  header: {
    type: 'header',
    label: '頁首 Header',
    hint: 'Logo、主導覽、公告列、行動按鈕',
    icon: 'menu',
    group: '版面結構',
    singleton: true,
    make: BLOCK_TEMPLATES.header,
    makeStyle: () => ({ bgColor: '#FFFFFF' }),
    Component: HeaderBlock,
    selfContainer: true,
    anchor: 'top',
  },
  nav: {
    type: 'nav',
    label: '導覽列 Navigation',
    hint: '獨立一列的分類導覽',
    icon: 'grid',
    group: '版面結構',
    make: BLOCK_TEMPLATES.nav,
    makeStyle: () => ({ paddingTop: { desktop: 14 }, paddingBottom: { desktop: 14 }, bgColor: '#FFFFFF' }),
    Component: NavBlock,
    selfContainer: true,
    extraRules: (p, level): RespRules => {
      const a = p.align?.[level];
      return a ? { ' .cd-nav-row': { 'justify-content': alignToFlex(a) } } : {};
    },
  },
  hero: {
    type: 'hero',
    label: '主視覺 Hero',
    hint: '大圖輪播、標題、行動按鈕',
    icon: 'package',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.hero,
    Component: HeroBlock,
    selfContainer: true,
    anchor: 'hero',
    extraRules: (p, level): RespRules => {
      const r = p.ratio?.[level];
      // 比例交給 CSS 變數，由 .cd-hero-stage::before 的墊片使用。
      // 不直接把 aspect-ratio 鎖在 stage 上 —— 那會在標題變長時把內容切掉。
      return r ? { ' .cd-hero-stage': { '--cd-hero-ratio': String(r) } } : {};
    },
  },
  brandIntro: {
    type: 'brandIntro',
    label: '品牌介紹',
    hint: '左右圖文 + 特色條列',
    icon: 'leaf',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.brandIntro,
    makeStyle: () => sectionPad(72, 72),
    Component: BrandIntroBlock,
    selfContainer: true,
    anchor: 'brand',
  },
  products: {
    type: 'products',
    label: '商品展示',
    hint: '可讀後台商品，或自行維護卡片',
    icon: 'bowl',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.products,
    makeStyle: () => ({ ...sectionPad(72, 72), bgColor: '#FAF6F0' }),
    Component: ProductsBlock,
    selfContainer: true,
    anchor: 'products',
    extraRules: colsRule(' .cd-prod-grid'),
  },
  imageText: {
    type: 'imageText',
    label: '圖片與文字組合',
    hint: '可左右對調的圖文區塊',
    icon: 'file',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.imageText,
    makeStyle: () => sectionPad(72, 72),
    Component: ImageTextBlock,
    selfContainer: true,
  },
  news: {
    type: 'news',
    label: '最新消息',
    hint: '可讀後台消息，或自行維護',
    icon: 'calendar',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.news,
    makeStyle: () => ({ ...sectionPad(72, 72), bgColor: '#FAF6F0' }),
    Component: NewsBlock,
    selfContainer: true,
    anchor: 'news',
    extraRules: colsRule(' .cd-news-grid'),
  },
  quickLinks: {
    type: 'quickLinks',
    label: '快速連結',
    hint: '每顆按鈕可獨立開關、分裝置顯示',
    icon: 'arrowRight',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.quickLinks,
    makeStyle: () => ({ ...sectionPad(40, 40), bgColor: '#FAF6F0' }),
    Component: QuickLinksBlock,
    selfContainer: true,
    anchor: 'quicklinks',
    availability: quickLinksAvailability,
    extraRules: (p, level) => {
      const rules: RespRules = {};
      const cols = p.columns?.[level];
      const gap = p.gap?.[level];
      const align = p.align?.[level];
      const grid: Decls = {};
      if (cols) Object.assign(grid, gridCols(cols));
      if (gap !== undefined) grid.gap = `${gap}px`;
      if (Object.keys(grid).length) rules[' .cd-ql'] = grid;
      const row: Decls = {};
      if (gap !== undefined) row.gap = `${gap}px`;
      if (align) row['justify-content'] = alignToFlex(align);
      if (Object.keys(row).length) rules[' .cd-ql-row'] = row;
      // 對齊只影響按鈕「內部」文字的位置，不改 justify-items ——
  // 一旦改成 center，格線子項會縮到各自文字的寬度，按鈕就會參差不齊。
  if (align) rules[' .cd-ql-btn'] = { 'justify-content': alignToFlex(align) };
      if (gap !== undefined) rules[' .cd-ql-float'] = { gap: `${gap}px` };
      return rules;
    },
  },
  shipping: {
    type: 'shipping',
    label: '冷凍宅配資訊',
    hint: '保存、配送、運費、出貨說明',
    icon: 'snowflake',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.shipping,
    makeStyle: () => ({ ...sectionPad(72, 72), bgColor: '#FAF6F0' }),
    Component: ShippingBlock,
    selfContainer: true,
    anchor: 'shipping',
    extraRules: colsRule(' .cd-feat-grid'),
  },
  wholesale: {
    type: 'wholesale',
    label: '團購及通路合作',
    hint: '團購 / 批發 / 通路洽詢',
    icon: 'users',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.wholesale,
    makeStyle: () => sectionPad(72, 72),
    Component: WholesaleBlock,
    selfContainer: true,
    anchor: 'wholesale',
  },
  contact: {
    type: 'contact',
    label: '聯絡資訊',
    hint: '電話、Email、地址、營業時間',
    icon: 'phone',
    group: '首頁區塊',
    make: BLOCK_TEMPLATES.contact,
    makeStyle: () => sectionPad(72, 72),
    Component: ContactBlock,
    selfContainer: true,
    anchor: 'contact',
    extraRules: colsRule(' .cd-contact-grid'),
  },
  footer: {
    type: 'footer',
    label: '頁尾 Footer',
    hint: '多欄連結、簡介、版權列',
    icon: 'grid',
    group: '版面結構',
    singleton: true,
    make: BLOCK_TEMPLATES.footer,
    makeStyle: () => ({ bgColor: '#2A2E33', textColor: '#E8E6E3', paddingLeft: { desktop: 24, mobile: 16 }, paddingRight: { desktop: 24, mobile: 16 } }),
    Component: FooterBlock,
    selfContainer: true,
  },
  text: {
    type: 'text',
    label: '自訂文字',
    hint: '標題 + 內文',
    icon: 'file',
    group: '自訂元件',
    make: BLOCK_TEMPLATES.text,
    makeStyle: () => sectionPad(48, 48),
    Component: TextBlock,
    selfContainer: true,
  },
  image: {
    type: 'image',
    label: '自訂圖片',
    hint: '單張圖片，可加連結與說明',
    icon: 'package',
    group: '自訂元件',
    make: BLOCK_TEMPLATES.image,
    makeStyle: () => sectionPad(32, 32),
    Component: ImageBlock,
    selfContainer: true,
    extraRules: (p, level): RespRules => {
      const w = p.widthPct?.[level];
      return w ? { ' .cd-image-block': { width: `${w}%`, 'margin-left': 'auto', 'margin-right': 'auto' } } : {};
    },
  },
  buttons: {
    type: 'buttons',
    label: '自訂按鈕',
    hint: '一組可自由設定外觀的按鈕',
    icon: 'arrowRight',
    group: '自訂元件',
    make: BLOCK_TEMPLATES.buttons,
    makeStyle: () => sectionPad(32, 32),
    Component: ButtonsBlock,
    selfContainer: true,
    extraRules: (p, level) => {
      const rules: RespRules = {};
      const a = p.align?.[level];
      const decls: Decls = {};
      if (a) decls['justify-content'] = alignToFlex(a);
      if (level === 'mobile' && p.stackOnMobile) {
        decls['flex-direction'] = 'column';
        decls['align-items'] = a === 'center' ? 'center' : a === 'right' ? 'flex-end' : 'flex-start';
      }
      if (Object.keys(decls).length) rules[' .cd-buttons-row'] = decls;
      return rules;
    },
  },
};

export const BLOCK_DEFS = defs;

export function getDef<K extends BlockType>(type: K): BlockDef<K> {
  return defs[type];
}

export const BLOCK_LIST: BlockDef[] = Object.values(defs) as BlockDef[];

export const BLOCK_GROUPS: BlockGroup[] = ['版面結構', '首頁區塊', '自訂元件'];

/** 建立一個新區塊 */
export function createBlock<K extends BlockType>(type: K, idGen: () => string): Block<K> {
  const def = defs[type];
  return {
    id: idGen(),
    type,
    name: def.label,
    visible: true,
    locked: false,
    showOn: { desktop: true, tablet: true, mobile: true },
    style: def.makeStyle ? def.makeStyle() : {},
    props: def.make(),
  };
}

/** 取得區塊在三個裝置的內容可用性 */
export function blockAvailability(block: Block): Availability | undefined {
  const def = defs[block.type] as BlockDef;
  if (!def.availability) return undefined;
  return def.availability(block.props as never);
}

export function blockExtraRules(block: Block, level: Level): RespRules {
  const def = defs[block.type] as BlockDef;
  return def.extraRules ? def.extraRules(block.props as never, level) : {};
}
