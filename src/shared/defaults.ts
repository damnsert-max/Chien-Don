/**
 * 預設首頁內容。
 *
 * ⚠️ 重要：所有與簡水餃實際經營有關的資訊（商品名稱、價格、規格、運費、
 * 電話、地址、營業時間、統編…）在此檔案中一律使用中性佔位文字
 * ［…］，絕不填入推測或編造的數值。正式內容由後台登入後自行填寫。
 */

import { uid } from './id';
import { placeholderUrl } from './placeholder';
import type {
  Block,
  BlockPropsMap,
  BlockStyle,
  BlockType,
  ButtonsProps,
  BrandIntroProps,
  ContactProps,
  FooterProps,
  HeaderProps,
  HeroProps,
  ImageBlockProps,
  ImageTextProps,
  NavProps,
  NewsProps,
  PageDoc,
  ProductsProps,
  QuickLinksProps,
  ShippingProps,
  SiteSettings,
  TextProps,
  ThemeTokens,
  WholesaleProps,
} from './types';

/** 佔位文字統一前後綴，方便一眼看出哪些還沒填 */
export const PH = (t: string) => `［${t}］`;
export const TBD = PH('待確認');

export const defaultTheme = (): ThemeTokens => ({
  primary: '#C2462F',
  primaryDark: '#9B331F',
  secondary: '#2F4858',
  accent: '#E0A33E',
  text: '#1F2328',
  textMuted: '#6B7280',
  bg: '#FFFFFF',
  bgAlt: '#FAF6F0',
  border: '#E8E2D9',
  fontFamily:
    '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,-apple-system,"Segoe UI",sans-serif',
  radius: 12,
  containerWidth: 1200,
});

const S = (o: BlockStyle): BlockStyle => o;

const link = (label: string, href: string) => ({
  id: uid('nv'),
  label,
  href,
  linkType: (href.startsWith('http') ? 'external' : 'internal') as 'internal' | 'external',
  target: '_self' as const,
  visible: true,
});

const noBtn = () => ({ enabled: false, label: '', href: '', target: '_self' as const });
const btn = (label: string, href: string) => ({
  enabled: true,
  label,
  href,
  target: '_self' as const,
});

/* ------------------------------------------------------------------ */
/* 區塊預設 props（新增區塊時使用）                                     */
/* ------------------------------------------------------------------ */

export const defaultHeader = (): HeaderProps => ({
  logoText: '簡水餃',
  logoImage: null,
  logoHeight: 40,
  items: [
    link('首頁', '#top'),
    link('商品', '#products'),
    link('品牌', '#brand'),
    link('冷凍宅配', '#shipping'),
    link('最新消息', '#news'),
    link('聯絡我們', '#contact'),
  ],
  sticky: true,
  announcement: {
    enabled: true,
    text: PH('公告文字，例如出貨日說明，請於後台編輯'),
    bgColor: '#2F4858',
    textColor: '#FFFFFF',
  },
  showSearch: false,
  showCart: false,
  cta: { enabled: true, label: PH('主要按鈕'), href: '#products', target: '_self' },
});

export const defaultNav = (): NavProps => ({
  items: [link('全部商品', '#products'), link('冷凍宅配', '#shipping'), link('團購批發', '#wholesale')],
  align: { desktop: 'center' },
  gap: 28,
  uppercase: false,
});

export const defaultHero = (): HeroProps => ({
  slides: [
    {
      id: uid('sl'),
      image: {
        id: null,
        url: placeholderUrl(1920, 800, '主視覺圖片'),
        alt: PH('主視覺圖片替代文字'),
        focalX: 0.5,
        focalY: 0.5,
      },
      eyebrow: PH('小標'),
      headline: PH('主標題，請於後台編輯'),
      subheadline: PH('副標題說明文字，請於後台編輯'),
      button: btn(PH('主要按鈕'), '#products'),
      button2: noBtn(),
      align: 'left',
      textColor: '#FFFFFF',
    },
  ],
  ratio: { desktop: 2.4, tablet: 1.8, mobile: 1.1 },
  autoplay: false,
  intervalMs: 6000,
  showArrows: true,
  showDots: true,
  fullWidth: true,
});

export const defaultBrandIntro = (): BrandIntroProps => ({
  eyebrow: PH('小標'),
  title: PH('品牌介紹標題'),
  body: PH('品牌介紹內文。請於後台填寫實際內容，目前不帶入任何未確認資訊。'),
  image: {
    id: null,
    url: placeholderUrl(960, 720, '品牌介紹圖片'),
    alt: PH('圖片替代文字'),
    focalX: 0.5,
    focalY: 0.5,
  },
  imageSide: 'left',
  imageRatio: 1.33,
  bullets: [
    { id: uid('bl'), text: PH('特色一') },
    { id: uid('bl'), text: PH('特色二') },
    { id: uid('bl'), text: PH('特色三') },
  ],
  button: btn(PH('了解更多'), '#brand'),
});

const placeholderProduct = (n: number) => ({
  id: uid('pc'),
  image: {
    id: null,
    url: placeholderUrl(800, 800, `商品圖 ${n}`),
    alt: PH(`商品 ${n} 圖片替代文字`),
    focalX: 0.5,
    focalY: 0.5,
  },
  title: PH(`商品名稱 ${n}`),
  subtitle: PH('商品規格說明'),
  price: null, // 價格未確認，絕不填入推測數字
  comparePrice: null,
  badge: '',
  href: '#products',
  target: '_self' as const,
  visible: true,
});

export const defaultProducts = (): ProductsProps => ({
  source: 'catalog',
  categoryId: null,
  limit: 8,
  title: PH('商品展示標題'),
  subtitle: PH('商品區說明文字'),
  columns: { desktop: 4, tablet: 3, mobile: 2 },
  gap: 24,
  imageRatio: 1,
  showPrice: true,
  showBadge: true,
  showButton: true,
  buttonLabel: PH('查看詳情'),
  cardRadius: 14,
  cardShadow: 'sm',
  cardBg: '#FFFFFF',
  priceFallback: '價格待設定',
  items: [1, 2, 3, 4].map(placeholderProduct),
});

export const defaultImageText = (): ImageTextProps => ({
  image: {
    id: null,
    url: placeholderUrl(1000, 700, '圖文區塊圖片'),
    alt: PH('圖片替代文字'),
    focalX: 0.5,
    focalY: 0.5,
  },
  imageSide: 'right',
  imageRatio: 1.45,
  imageWidthPct: 50,
  eyebrow: PH('小標'),
  title: PH('圖文區塊標題'),
  body: PH('圖文區塊內文，請於後台編輯。'),
  button: btn(PH('次要按鈕'), '#products'),
  verticalAlign: 'center',
});

export const defaultNews = (): NewsProps => ({
  source: 'cms',
  limit: 3,
  title: PH('最新消息標題'),
  subtitle: PH('最新消息說明'),
  layout: 'card',
  columns: { desktop: 3, tablet: 2, mobile: 1 },
  gap: 24,
  showImage: true,
  showDate: true,
  items: [1, 2, 3].map((n) => ({
    id: uid('nw'),
    date: '',
    title: PH(`消息標題 ${n}`),
    excerpt: PH('消息摘要文字'),
    image: {
      id: null,
      url: placeholderUrl(800, 500, `消息圖 ${n}`),
      alt: PH('消息圖片替代文字'),
      focalX: 0.5,
      focalY: 0.5,
    },
    href: '#news',
    target: '_self' as const,
    visible: true,
  })),
  moreButton: btn(PH('看更多'), '#news'),
});

/* ---------------- 快速連結預設 ---------------- */

export const defaultQuickLink = (over: Partial<import('./types').QuickLinkButton> = {}) => ({
  id: uid('ql'),
  label: PH('按鈕名稱'),
  icon: 'arrowRight',
  iconVisible: true,
  href: '#',
  linkType: 'internal' as const,
  target: '_self' as const,
  description: '',
  enabled: true,
  showDesktop: true,
  showTablet: true,
  showMobile: true,
  bgColor: '#C2462F',
  textColor: '#FFFFFF',
  borderColor: '#C2462F',
  borderWidth: 0,
  borderStyle: 'solid' as const,
  radius: 12,
  size: 'md' as const,
  shadow: 'sm' as const,
  fullWidth: false,
  ...over,
});

export const defaultQuickLinks = (): QuickLinksProps => ({
  title: PH('快速連結標題'),
  subtitle: PH('快速連結說明文字'),
  showTitle: true,
  layout: 'grid',
  floatingPosition: 'right',
  columns: { desktop: 6, tablet: 3, mobile: 2 },
  gap: { desktop: 16, tablet: 14, mobile: 12 },
  align: { desktop: 'center' },
  buttons: [
    defaultQuickLink({ label: PH('線上訂購'), icon: 'cart', href: '#products' }),
    defaultQuickLink({ label: PH('商品介紹'), icon: 'bowl', href: '#products' }),
    defaultQuickLink({ label: PH('冷凍宅配'), icon: 'snowflake', href: '#shipping' }),
    defaultQuickLink({ label: PH('團購批發'), icon: 'users', href: '#wholesale' }),
    defaultQuickLink({ label: PH('最新消息'), icon: 'calendar', href: '#news' }),
    defaultQuickLink({ label: PH('聯絡我們'), icon: 'phone', href: '#contact' }),
  ],
});

export const defaultShipping = (): ShippingProps => ({
  title: PH('冷凍宅配資訊標題'),
  subtitle: PH('冷凍宅配說明文字'),
  items: [
    { id: uid('ft'), icon: 'snowflake', title: PH('保存方式'), body: TBD, visible: true },
    { id: uid('ft'), icon: 'truck', title: PH('配送方式'), body: TBD, visible: true },
    { id: uid('ft'), icon: 'package', title: PH('運費說明'), body: TBD, visible: true },
    { id: uid('ft'), icon: 'clock', title: PH('出貨時間'), body: TBD, visible: true },
  ],
  columns: { desktop: 4, tablet: 2, mobile: 1 },
  gap: 20,
  iconSize: 28,
  iconColor: '#C2462F',
  cardBg: '#FFFFFF',
  cardRadius: 14,
  cardShadow: 'sm',
  note: PH('補充說明，例如運費與低溫配送條件，待確認後填寫'),
});

export const defaultWholesale = (): WholesaleProps => ({
  eyebrow: PH('小標'),
  title: PH('團購及通路合作標題'),
  body: PH('團購與通路合作說明，請於後台編輯。'),
  image: {
    id: null,
    url: placeholderUrl(1000, 750, '團購合作圖片'),
    alt: PH('圖片替代文字'),
    focalX: 0.5,
    focalY: 0.5,
  },
  imageSide: 'left',
  bullets: [
    { id: uid('bl'), text: PH('合作方式一') },
    { id: uid('bl'), text: PH('合作方式二') },
    { id: uid('bl'), text: PH('合作方式三') },
  ],
  button: btn(PH('合作洽詢'), '#contact'),
  button2: noBtn(),
});

export const defaultContact = (): ContactProps => ({
  title: PH('聯絡資訊標題'),
  subtitle: PH('聯絡說明文字'),
  rows: [
    { id: uid('ct'), icon: 'phone', label: '電話', value: TBD, href: '', target: '_self', visible: true },
    { id: uid('ct'), icon: 'mail', label: 'Email', value: TBD, href: '', target: '_self', visible: true },
    { id: uid('ct'), icon: 'map-pin', label: '地址', value: TBD, href: '', target: '_self', visible: true },
    { id: uid('ct'), icon: 'clock', label: '營業時間', value: TBD, href: '', target: '_self', visible: true },
  ],
  columns: { desktop: 4, tablet: 2, mobile: 1 },
  gap: 20,
  iconColor: '#C2462F',
  showMap: false,
  mapEmbedUrl: '',
});

export const defaultFooter = (): FooterProps => ({
  logoText: '簡水餃',
  logoImage: null,
  description: PH('頁尾簡介文字，請於後台編輯'),
  columns: [
    {
      id: uid('fc'),
      title: PH('購物資訊'),
      links: [link(PH('商品一覽'), '#products'), link(PH('冷凍宅配'), '#shipping')],
      visible: true,
    },
    {
      id: uid('fc'),
      title: PH('關於我們'),
      links: [link(PH('品牌介紹'), '#brand'), link(PH('最新消息'), '#news')],
      visible: true,
    },
    {
      id: uid('fc'),
      title: PH('客戶服務'),
      links: [link(PH('聯絡我們'), '#contact'), link(PH('常見問題'), '#contact')],
      visible: true,
    },
  ],
  socials: [],
  bottomText: `© ${new Date().getFullYear()} 簡水餃　${PH('版權與營業資訊待確認')}`,
  showBackToTop: true,
});

export const defaultText = (): TextProps => ({
  tag: 'h2',
  text: PH('自訂標題'),
  body: PH('自訂內文，可於後台直接點擊編輯。'),
  maxWidth: 760,
});

export const defaultImageBlock = (): ImageBlockProps => ({
  image: {
    id: null,
    url: placeholderUrl(1400, 600, '自訂圖片'),
    alt: PH('圖片替代文字'),
    focalX: 0.5,
    focalY: 0.5,
  },
  ratio: 2.33,
  widthPct: { desktop: 100 },
  objectFit: 'cover',
  caption: '',
  link: { enabled: false, href: '', target: '_self' },
  lazy: true,
});

export const defaultButtons = (): ButtonsProps => ({
  buttons: [
    {
      id: uid('bt'),
      label: PH('按鈕一'),
      href: '#products',
      linkType: 'internal',
      target: '_self',
      icon: 'arrowRight',
      iconVisible: false,
      bgColor: '#C2462F',
      textColor: '#FFFFFF',
      borderColor: '#C2462F',
      borderWidth: 0,
      radius: 12,
      size: 'md',
      visible: true,
    },
  ],
  gap: 12,
  align: { desktop: 'center' },
  stackOnMobile: true,
});

/* ------------------------------------------------------------------ */
/* 預設首頁（Phase 1 版型）                                            */
/* ------------------------------------------------------------------ */

let seq = 0;
const bid = () => `b${++seq}_${uid()}`;

function mk<K extends BlockType>(
  type: K,
  name: string,
  props: BlockPropsMap[K],
  style: BlockStyle = {},
): Block<K> {
  return {
    id: bid(),
    type,
    name,
    visible: true,
    locked: false,
    showOn: { desktop: true, tablet: true, mobile: true },
    style,
    props,
  };
}

export function defaultHomeDoc(): PageDoc {
  const t = defaultTheme();
  const sectionPad = (top = 72, bottom = 72): BlockStyle =>
    S({
      paddingTop: { desktop: top, tablet: Math.round(top * 0.75), mobile: Math.round(top * 0.6) },
      paddingBottom: {
        desktop: bottom,
        tablet: Math.round(bottom * 0.75),
        mobile: Math.round(bottom * 0.6),
      },
      paddingLeft: { desktop: 24, mobile: 16 },
      paddingRight: { desktop: 24, mobile: 16 },
      maxWidth: 0,
    });

  const blocks: Block[] = [
    mk('header', '頁首', defaultHeader(), S({ bgColor: '#FFFFFF' })),
    mk('hero', '主視覺 Banner', defaultHero(), S({})),
    mk('quickLinks', '快速連結', defaultQuickLinks(), {
      ...sectionPad(40, 40),
      bgColor: t.bgAlt,
    }),
    mk('brandIntro', '品牌介紹', defaultBrandIntro(), sectionPad()),
    mk('products', '商品展示', defaultProducts(), { ...sectionPad(), bgColor: t.bgAlt }),
    mk('imageText', '圖文組合', defaultImageText(), sectionPad()),
    mk('shipping', '冷凍宅配資訊', defaultShipping(), { ...sectionPad(), bgColor: t.bgAlt }),
    mk('wholesale', '團購及通路合作', defaultWholesale(), sectionPad()),
    mk('news', '最新消息', defaultNews(), { ...sectionPad(), bgColor: t.bgAlt }),
    mk('contact', '聯絡資訊', defaultContact(), sectionPad()),
    mk('footer', '頁尾', defaultFooter(), S({ bgColor: '#2A2E33', textColor: '#E8E6E3' })),
  ];

  return {
    schema: 1,
    blocks,
    theme: t,
    seo: {
      title: '簡水餃',
      description: PH('網站說明文字，請於後台 SEO 設定填寫'),
      keywords: '',
      ogImage: null,
      canonical: '',
      noindex: false,
      jsonLdExtra: '',
    },
  };
}

export function defaultSiteSettings(): SiteSettings {
  return {
    siteName: '簡水餃',
    tagline: PH('網站標語待確認'),
    logo: null,
    favicon: null,
    contactPhone: '',
    contactEmail: '',
    address: '',
    businessHours: '',
    taxId: '',
    copyright: `© ${new Date().getFullYear()} 簡水餃`,
    socials: [],
    analytics: { gaId: '', metaPixelId: '', customHeadHtml: '' },
    defaultSeo: {
      titleTemplate: '%s｜簡水餃',
      description: PH('預設網站說明，請於後台填寫'),
      ogImage: null,
    },
  };
}
