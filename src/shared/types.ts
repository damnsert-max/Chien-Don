/**
 * 簡水餃官網 — 共用資料結構
 *
 * 這個檔案同時被前台渲染、後台編輯器與 Cloudflare Worker 使用，
 * 是「首頁完全由資料驅動」的唯一真實來源 (single source of truth)。
 *
 * 設計原則：
 *  1. 首頁沒有任何寫死的區塊 —— 前台只是把 PageDoc.blocks 依序渲染出來。
 *  2. 每個區塊都帶有 style / 顯示設定，可在編輯器中調整，不需改程式碼。
 *  3. 所有樣式值都可以是「響應式」的（桌機 / 平板 / 手機各一組）。
 *  4. 新增區塊型別只要在 types.ts + registry.tsx 各加一處，不動其他程式。
 */

/* ------------------------------------------------------------------ */
/* 基礎型別                                                            */
/* ------------------------------------------------------------------ */

export type Device = 'desktop' | 'tablet' | 'mobile';
export const DEVICES: Device[] = ['desktop', 'tablet', 'mobile'];

/** 響應式數值：未設定的裝置會繼承 desktop → tablet → mobile 的順序 */
export type Resp<T> = { desktop?: T; tablet?: T; mobile?: T };

export type Align = 'left' | 'center' | 'right';
export type Shadow = 'none' | 'sm' | 'md' | 'lg' | 'xl';
export type BorderStyle = 'none' | 'solid' | 'dashed' | 'dotted';
export type ObjectFit = 'cover' | 'contain' | 'fill' | 'none';
export type LinkType = 'internal' | 'external';
export type LinkTarget = '_self' | '_blank';

/** 圖片引用：指向素材庫的一筆資料，或外部 / placeholder URL */
export interface ImageRef {
  /** 素材庫 media.id；使用外部網址時為 null */
  id: string | null;
  /** 實際可用的網址（素材庫為 /media/<key>） */
  url: string;
  alt: string;
  /** 焦點位置 0~1，用於 object-position 裁切定位 */
  focalX?: number;
  focalY?: number;
  width?: number | null;
  height?: number | null;
}

export const emptyImage = (): ImageRef => ({
  id: null,
  url: '',
  alt: '',
  focalX: 0.5,
  focalY: 0.5,
});

/* ------------------------------------------------------------------ */
/* 區塊樣式（右側設定面板操作的對象）                                   */
/* ------------------------------------------------------------------ */

export interface BlockStyle {
  /* 背景 */
  bgColor?: string;
  bgImage?: ImageRef | null;
  bgSize?: 'cover' | 'contain' | 'auto';
  bgPosition?: string;
  bgRepeat?: 'no-repeat' | 'repeat';
  /** 背景圖上的暗色遮罩 0~1，讓文字在照片上可讀 */
  bgOverlay?: number;

  /* 文字 */
  textColor?: string;
  fontFamily?: string;
  /** 區塊基準字級 (px)，區塊內的標題/內文會以此為比例縮放 */
  fontSize?: Resp<number>;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  align?: Resp<Align>;

  /* 間距 (px) */
  paddingTop?: Resp<number>;
  paddingBottom?: Resp<number>;
  paddingLeft?: Resp<number>;
  paddingRight?: Resp<number>;
  marginTop?: Resp<number>;
  marginBottom?: Resp<number>;

  /* 尺寸 (px)，0 / undefined 表示自動 */
  maxWidth?: number;
  minHeight?: Resp<number>;

  /* 邊框與外觀 */
  borderStyle?: BorderStyle;
  borderWidth?: number;
  borderColor?: string;
  radius?: number;
  shadow?: Shadow;
}

/** 每個裝置是否隱藏此區塊 */
export interface DeviceVisibility {
  desktop: boolean;
  tablet: boolean;
  mobile: boolean;
}

export const allVisible = (): DeviceVisibility => ({
  desktop: true,
  tablet: true,
  mobile: true,
});

/* ------------------------------------------------------------------ */
/* 區塊                                                               */
/* ------------------------------------------------------------------ */

export type BlockType =
  | 'header'
  | 'nav'
  | 'hero'
  | 'brandIntro'
  | 'products'
  | 'imageText'
  | 'news'
  | 'quickLinks'
  | 'shipping'
  | 'wholesale'
  | 'contact'
  | 'footer'
  | 'text'
  | 'image'
  | 'buttons';

export interface BlockBase {
  id: string;
  /** 可在左側面板重新命名，純粹給編輯者辨識用 */
  name: string;
  /** 總開關：關閉後前台完全不渲染 */
  visible: boolean;
  /** 鎖定後在編輯器中無法選取 / 拖曳 / 刪除 */
  locked: boolean;
  /** 分裝置顯示設定 */
  showOn: DeviceVisibility;
  style: BlockStyle;
}

/* ------------------------------------------------------------------ */
/* 各區塊的 props                                                      */
/* ------------------------------------------------------------------ */

export interface NavItem {
  id: string;
  label: string;
  href: string;
  linkType: LinkType;
  target: LinkTarget;
  visible: boolean;
}

export interface HeaderProps {
  logoText: string;
  logoImage: ImageRef | null;
  logoHeight: number;
  items: NavItem[];
  sticky: boolean;
  announcement: { enabled: boolean; text: string; bgColor: string; textColor: string };
  showSearch: boolean;
  showCart: boolean;
  /** 右側行動按鈕 */
  cta: { enabled: boolean; label: string; href: string; target: LinkTarget };
}

export interface NavProps {
  items: NavItem[];
  align: Resp<Align>;
  gap: number;
  uppercase: boolean;
}

export interface HeroSlide {
  id: string;
  image: ImageRef | null;
  eyebrow: string;
  headline: string;
  subheadline: string;
  button: { enabled: boolean; label: string; href: string; target: LinkTarget };
  button2: { enabled: boolean; label: string; href: string; target: LinkTarget };
  align: Align;
  textColor: string;
}

export interface HeroProps {
  slides: HeroSlide[];
  /** 主視覺高寬比，例如 2.4 代表 2.4:1 */
  ratio: Resp<number>;
  autoplay: boolean;
  intervalMs: number;
  showArrows: boolean;
  showDots: boolean;
  fullWidth: boolean;
}

export interface BrandIntroProps {
  eyebrow: string;
  title: string;
  body: string;
  image: ImageRef | null;
  imageSide: 'left' | 'right';
  imageRatio: number;
  bullets: { id: string; text: string }[];
  button: { enabled: boolean; label: string; href: string; target: LinkTarget };
}

export interface ProductCardData {
  id: string;
  image: ImageRef | null;
  title: string;
  subtitle: string;
  /** 價格一律以「元」為單位的整數，null = 尚未確認，前台顯示 priceFallback */
  price: number | null;
  comparePrice: number | null;
  badge: string;
  href: string;
  target: LinkTarget;
  visible: boolean;
}

export interface ProductsProps {
  /** manual = 區塊內自行維護；catalog = 讀後台商品管理 */
  source: 'manual' | 'catalog';
  categoryId: string | null;
  limit: number;
  title: string;
  subtitle: string;
  columns: Resp<number>;
  gap: number;
  imageRatio: number;
  showPrice: boolean;
  showBadge: boolean;
  showButton: boolean;
  buttonLabel: string;
  cardRadius: number;
  cardShadow: Shadow;
  cardBg: string;
  /** 價格未確認時顯示的文字（避免編造價格） */
  priceFallback: string;
  items: ProductCardData[];
}

export interface ImageTextProps {
  image: ImageRef | null;
  imageSide: 'left' | 'right';
  imageRatio: number;
  imageWidthPct: number;
  eyebrow: string;
  title: string;
  body: string;
  button: { enabled: boolean; label: string; href: string; target: LinkTarget };
  verticalAlign: 'top' | 'center' | 'bottom';
}

export interface NewsItemData {
  id: string;
  date: string;
  title: string;
  excerpt: string;
  image: ImageRef | null;
  href: string;
  target: LinkTarget;
  visible: boolean;
}

export interface NewsProps {
  source: 'manual' | 'cms';
  limit: number;
  title: string;
  subtitle: string;
  layout: 'card' | 'list';
  columns: Resp<number>;
  gap: number;
  showImage: boolean;
  showDate: boolean;
  items: NewsItemData[];
  moreButton: { enabled: boolean; label: string; href: string; target: LinkTarget };
}

/* ---------------- 快速連結（重點模組） ---------------- */

export type QuickLinkSize = 'sm' | 'md' | 'lg';

export interface QuickLinkButton {
  id: string;
  /* 基本資料 */
  label: string;
  icon: string;
  iconVisible: boolean;
  href: string;
  linkType: LinkType;
  target: LinkTarget;
  description: string;

  /* 顯示設定 */
  /** 獨立顯示開關 —— 關閉後前台完全不顯示這顆按鈕 */
  enabled: boolean;
  showDesktop: boolean;
  showTablet: boolean;
  showMobile: boolean;

  /* 外觀設定 */
  bgColor: string;
  textColor: string;
  borderColor: string;
  borderWidth: number;
  borderStyle: BorderStyle;
  radius: number;
  size: QuickLinkSize;
  shadow: Shadow;
  fullWidth: boolean;
}

export interface QuickLinksProps {
  title: string;
  subtitle: string;
  showTitle: boolean;
  layout: 'grid' | 'row' | 'floating';
  /** floating 版面的位置 */
  floatingPosition: 'right' | 'left' | 'bottom';
  columns: Resp<number>;
  gap: Resp<number>;
  align: Resp<Align>;
  buttons: QuickLinkButton[];
}

/* ---------------- 其他區塊 ---------------- */

export interface FeatureItem {
  id: string;
  icon: string;
  title: string;
  body: string;
  visible: boolean;
}

export interface ShippingProps {
  title: string;
  subtitle: string;
  items: FeatureItem[];
  columns: Resp<number>;
  gap: number;
  iconSize: number;
  iconColor: string;
  cardBg: string;
  cardRadius: number;
  cardShadow: Shadow;
  note: string;
}

export interface WholesaleProps {
  eyebrow: string;
  title: string;
  body: string;
  image: ImageRef | null;
  imageSide: 'left' | 'right';
  bullets: { id: string; text: string }[];
  button: { enabled: boolean; label: string; href: string; target: LinkTarget };
  button2: { enabled: boolean; label: string; href: string; target: LinkTarget };
}

export interface ContactRow {
  id: string;
  icon: string;
  label: string;
  value: string;
  href: string;
  target: LinkTarget;
  visible: boolean;
}

export interface ContactProps {
  title: string;
  subtitle: string;
  rows: ContactRow[];
  columns: Resp<number>;
  gap: number;
  iconColor: string;
  /** 之後要接表單 / 地圖再開，預設關閉避免假按鈕 */
  showMap: boolean;
  mapEmbedUrl: string;
}

export interface FooterColumn {
  id: string;
  title: string;
  links: NavItem[];
  visible: boolean;
}

export interface FooterProps {
  logoText: string;
  logoImage: ImageRef | null;
  description: string;
  columns: FooterColumn[];
  socials: { id: string; icon: string; href: string; label: string; visible: boolean }[];
  bottomText: string;
  showBackToTop: boolean;
}

export interface TextProps {
  tag: 'h1' | 'h2' | 'h3' | 'h4' | 'p';
  text: string;
  /** 多行內文（tag = p 時使用換行呈現） */
  body: string;
  maxWidth: number;
}

export interface ImageBlockProps {
  image: ImageRef | null;
  ratio: number;
  widthPct: Resp<number>;
  objectFit: ObjectFit;
  caption: string;
  link: { enabled: boolean; href: string; target: LinkTarget };
  lazy: boolean;
}

export interface ButtonItem {
  id: string;
  label: string;
  href: string;
  linkType: LinkType;
  target: LinkTarget;
  icon: string;
  iconVisible: boolean;
  bgColor: string;
  textColor: string;
  borderColor: string;
  borderWidth: number;
  radius: number;
  size: QuickLinkSize;
  visible: boolean;
}

export interface ButtonsProps {
  buttons: ButtonItem[];
  gap: number;
  align: Resp<Align>;
  stackOnMobile: boolean;
}

/* ------------------------------------------------------------------ */
/* 區塊型別對應表                                                      */
/* ------------------------------------------------------------------ */

/** 每個區塊型別對應的 props 型別 —— 新增區塊時在這裡加一行 */
export interface BlockPropsMap {
  header: HeaderProps;
  nav: NavProps;
  hero: HeroProps;
  brandIntro: BrandIntroProps;
  products: ProductsProps;
  imageText: ImageTextProps;
  news: NewsProps;
  quickLinks: QuickLinksProps;
  shipping: ShippingProps;
  wholesale: WholesaleProps;
  contact: ContactProps;
  footer: FooterProps;
  text: TextProps;
  image: ImageBlockProps;
  buttons: ButtonsProps;
}

export type Block<K extends BlockType = BlockType> = BlockBase & {
  type: K;
  props: BlockPropsMap[K];
};

/** 可依 type narrow 的聯集型別，渲染器與設定面板使用 */
export type AnyBlock = { [K in BlockType]: Block<K> }[BlockType];

/* ------------------------------------------------------------------ */
/* 頁面文件                                                            */
/* ------------------------------------------------------------------ */

export interface ThemeTokens {
  primary: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  text: string;
  textMuted: string;
  bg: string;
  bgAlt: string;
  border: string;
  fontFamily: string;
  radius: number;
  containerWidth: number;
}

export interface SeoMeta {
  title: string;
  description: string;
  keywords: string;
  ogImage: ImageRef | null;
  canonical: string;
  noindex: boolean;
  /** 結構化資料；留白則由 Worker 以全站設定產生基本 Organization/WebSite */
  jsonLdExtra: string;
}

export interface PageDoc {
  /** schema 版本，之後若結構變動可做遷移 */
  schema: 1;
  blocks: Block[];
  theme: ThemeTokens;
  seo: SeoMeta;
  updatedAt?: string;
}

/* ------------------------------------------------------------------ */
/* 全站設定 / 後台資料                                                 */
/* ------------------------------------------------------------------ */

export interface SiteSettings {
  siteName: string;
  tagline: string;
  logo: ImageRef | null;
  favicon: ImageRef | null;
  contactPhone: string;
  contactEmail: string;
  address: string;
  businessHours: string;
  taxId: string;
  copyright: string;
  socials: { id: string; icon: string; label: string; href: string }[];
  analytics: { gaId: string; metaPixelId: string; customHeadHtml: string };
  defaultSeo: { titleTemplate: string; description: string; ogImage: ImageRef | null };
}

export interface MediaItem {
  id: string;
  key: string;
  url: string;
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  alt: string;
  category: string;
  focalX: number;
  focalY: number;
  createdAt: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  slug: string;
  sort: number;
  visible: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryId: string | null;
  summary: string;
  description: string;
  /** null = 尚未確認，絕不自動填入數字 */
  price: number | null;
  comparePrice: number | null;
  unit: string;
  spec: string;
  image: ImageRef | null;
  badge: string;
  sort: number;
  status: 'draft' | 'published';
  sku: string;
  stock: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewsPost {
  id: string;
  title: string;
  slug: string;
  date: string;
  excerpt: string;
  body: string;
  image: ImageRef | null;
  status: 'draft' | 'published';
  sort: number;
}

export interface PageSummary {
  id: string;
  slug: string;
  title: string;
  status: 'draft' | 'published';
  draftUpdatedAt: string | null;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
}

export interface PageVersion {
  id: string;
  pageId: string;
  label: string;
  kind: 'publish' | 'snapshot' | 'restore';
  note: string;
  createdBy: string | null;
  createdByName: string;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  username: string;
  email: string;
  role: 'owner' | 'admin' | 'editor';
  status: 'active' | 'disabled';
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  adminId: string | null;
  username: string;
  action: string;
  target: string;
  detail: string;
  ip: string;
  createdAt: string;
}

/** 前台一次取得的全部資料 */
export interface SitePayload {
  page: PageDoc;
  settings: SiteSettings;
  products: Product[];
  categories: ProductCategory[];
  news: NewsPost[];
  /** preview = 讀草稿；live = 讀已發布版本 */
  mode: 'live' | 'preview';
}
