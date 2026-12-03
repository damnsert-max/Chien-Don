/**
 * 右側設定面板的欄位結構宣告
 *
 * 用「資料描述」而不是為每個區塊手寫介面，好處是：
 *  - 新增區塊時只要補一份欄位表，設定面板自動長出來
 *  - 所有欄位的行為（Undo/Redo、自動儲存、即時預覽）完全一致
 */
import { uid } from '@shared/id';
import { defaultQuickLink } from '@shared/defaults';
import type { BlockType } from '@shared/types';

export type Field =
  | { kind: 'text'; path: string; label: string; placeholder?: string; hint?: string }
  | { kind: 'textarea'; path: string; label: string; rows?: number; hint?: string }
  | { kind: 'number'; path: string; label: string; min?: number; max?: number; step?: number; suffix?: string }
  | { kind: 'respNumber'; path: string; label: string; min?: number; max?: number; suffix?: string; hint?: string }
  | { kind: 'bool'; path: string; label: string; hint?: string }
  | { kind: 'color'; path: string; label: string }
  | { kind: 'select'; path: string; label: string; options: { value: string; label: string }[]; hint?: string }
  | { kind: 'align'; path: string; label: string }
  | { kind: 'image'; path: string; label: string; hint?: string }
  | { kind: 'icon'; path: string; label: string }
  | { kind: 'link'; path: string; label: string }
  | { kind: 'buttonCfg'; path: string; label: string }
  | { kind: 'categoryRef'; path: string; label: string }
  | {
      kind: 'list';
      path: string;
      label: string;
      /** 用哪個欄位當項目標題 */
      titleKey: string;
      /** 哪個布林欄位代表「啟用」，會顯示在標題列上 */
      enabledKey?: string;
      newItem: () => unknown;
      fields: Field[];
      addLabel?: string;
      max?: number;
      hint?: string;
    }
  | { kind: 'group'; label: string; fields: Field[]; open?: boolean }
  | { kind: 'note'; text: string; tone?: 'info' | 'warn' };

const SHADOW_OPTS = [
  { value: 'none', label: '無' },
  { value: 'sm', label: '淡' },
  { value: 'md', label: '中' },
  { value: 'lg', label: '明顯' },
  { value: 'xl', label: '最強' },
];

const BORDER_OPTS = [
  { value: 'none', label: '無' },
  { value: 'solid', label: '實線' },
  { value: 'dashed', label: '虛線' },
  { value: 'dotted', label: '點線' },
];

const TARGET_OPTS = [
  { value: '_self', label: '目前頁面' },
  { value: '_blank', label: '新分頁' },
];

const SIZE_OPTS = [
  { value: 'sm', label: '小' },
  { value: 'md', label: '中' },
  { value: 'lg', label: '大' },
];

const SIDE_OPTS = [
  { value: 'left', label: '圖片在左' },
  { value: 'right', label: '圖片在右' },
];

const navItem = () => ({
  id: uid('nv'),
  label: '新連結',
  href: '#',
  linkType: 'internal' as const,
  target: '_self' as const,
  visible: true,
});

const navItemFields: Field[] = [
  { kind: 'text', path: 'label', label: '顯示文字' },
  { kind: 'link', path: '', label: '連結' },
  { kind: 'bool', path: 'visible', label: '顯示此項目' },
];

/* ------------------------------------------------------------------ */
/* 區塊共用的樣式欄位（所有區塊都有）                                   */
/* ------------------------------------------------------------------ */

export const STYLE_FIELDS: Field[] = [
  {
    kind: 'group',
    label: '背景',
    fields: [
      { kind: 'color', path: 'style.bgColor', label: '背景顏色' },
      { kind: 'image', path: 'style.bgImage', label: '背景圖片' },
      {
        kind: 'select',
        path: 'style.bgSize',
        label: '背景縮放',
        options: [
          { value: 'cover', label: '填滿裁切' },
          { value: 'contain', label: '完整顯示' },
          { value: 'auto', label: '原始大小' },
        ],
      },
      { kind: 'number', path: 'style.bgOverlay', label: '暗色遮罩', min: 0, max: 1, step: 0.05, suffix: '0–1' },
    ],
  },
  {
    kind: 'group',
    label: '文字',
    fields: [
      { kind: 'color', path: 'style.textColor', label: '文字顏色' },
      {
        kind: 'select',
        path: 'style.fontFamily',
        label: '字型',
        options: [
          { value: '', label: '沿用網站字型' },
          { value: '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', label: '黑體（Noto Sans TC）' },
          { value: '"Noto Serif TC","Songti TC","PMingLiU",serif', label: '明體（Noto Serif TC）' },
          { value: 'system-ui,-apple-system,"Segoe UI",sans-serif', label: '系統預設' },
          { value: 'ui-monospace,"SFMono-Regular",Menlo,monospace', label: '等寬' },
        ],
      },
      { kind: 'respNumber', path: 'style.fontSize', label: '基準字級', min: 8, max: 120, suffix: 'px', hint: '區塊內的標題與內文會依此比例縮放' },
      {
        kind: 'select',
        path: 'style.fontWeight',
        label: '字重',
        options: [
          { value: '', label: '預設' },
          { value: '300', label: '細 300' },
          { value: '400', label: '一般 400' },
          { value: '500', label: '中等 500' },
          { value: '600', label: '半粗 600' },
          { value: '700', label: '粗 700' },
          { value: '800', label: '特粗 800' },
        ],
      },
      { kind: 'number', path: 'style.lineHeight', label: '行高', min: 0.8, max: 3, step: 0.05 },
      { kind: 'number', path: 'style.letterSpacing', label: '字距', min: -5, max: 20, step: 0.5, suffix: 'px' },
      { kind: 'align', path: 'style.align', label: '文字對齊' },
    ],
  },
  {
    kind: 'group',
    label: '間距',
    fields: [
      { kind: 'respNumber', path: 'style.paddingTop', label: '上內距', min: 0, max: 400, suffix: 'px' },
      { kind: 'respNumber', path: 'style.paddingBottom', label: '下內距', min: 0, max: 400, suffix: 'px' },
      { kind: 'respNumber', path: 'style.paddingLeft', label: '左內距', min: 0, max: 200, suffix: 'px' },
      { kind: 'respNumber', path: 'style.paddingRight', label: '右內距', min: 0, max: 200, suffix: 'px' },
      { kind: 'respNumber', path: 'style.marginTop', label: '上外距', min: -200, max: 400, suffix: 'px' },
      { kind: 'respNumber', path: 'style.marginBottom', label: '下外距', min: -200, max: 400, suffix: 'px' },
    ],
  },
  {
    kind: 'group',
    label: '尺寸與外框',
    fields: [
      { kind: 'number', path: 'style.maxWidth', label: '內容最大寬度', min: 0, max: 3000, suffix: 'px' },
      { kind: 'respNumber', path: 'style.minHeight', label: '最小高度', min: 0, max: 2000, suffix: 'px' },
      { kind: 'select', path: 'style.borderStyle', label: '邊框樣式', options: BORDER_OPTS },
      { kind: 'number', path: 'style.borderWidth', label: '邊框粗細', min: 0, max: 40, suffix: 'px' },
      { kind: 'color', path: 'style.borderColor', label: '邊框顏色' },
      { kind: 'number', path: 'style.radius', label: '圓角', min: 0, max: 400, suffix: 'px' },
      { kind: 'select', path: 'style.shadow', label: '陰影', options: SHADOW_OPTS },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* 各區塊的內容欄位                                                    */
/* ------------------------------------------------------------------ */

export const BLOCK_FIELDS: Record<BlockType, Field[]> = {
  header: [
    {
      kind: 'group',
      label: 'Logo',
      fields: [
        { kind: 'text', path: 'logoText', label: '文字 Logo' },
        { kind: 'image', path: 'logoImage', label: '圖片 Logo', hint: '設定圖片後會取代文字' },
        { kind: 'number', path: 'logoHeight', label: 'Logo 高度', min: 16, max: 120, suffix: 'px' },
      ],
    },
    {
      kind: 'group',
      label: '公告列',
      fields: [
        { kind: 'bool', path: 'announcement.enabled', label: '顯示公告列' },
        { kind: 'text', path: 'announcement.text', label: '公告文字' },
        { kind: 'color', path: 'announcement.bgColor', label: '公告背景色' },
        { kind: 'color', path: 'announcement.textColor', label: '公告文字色' },
      ],
    },
    {
      kind: 'list',
      path: 'items',
      label: '導覽項目',
      titleKey: 'label',
      enabledKey: 'visible',
      newItem: navItem,
      fields: navItemFields,
      addLabel: '新增導覽項目',
    },
    {
      kind: 'group',
      label: '其他',
      fields: [
        { kind: 'bool', path: 'sticky', label: '捲動時固定在頂部' },
        { kind: 'bool', path: 'showSearch', label: '顯示搜尋圖示', hint: '搜尋功能尚未開發，預設關閉以避免無作用的按鈕' },
        { kind: 'bool', path: 'showCart', label: '顯示購物車圖示', hint: '購物車為未來電商擴充功能，預設關閉' },
        { kind: 'buttonCfg', path: 'cta', label: '右側行動按鈕' },
      ],
    },
  ],

  nav: [
    {
      kind: 'list',
      path: 'items',
      label: '連結項目',
      titleKey: 'label',
      enabledKey: 'visible',
      newItem: navItem,
      fields: navItemFields,
      addLabel: '新增連結',
    },
    { kind: 'align', path: 'align', label: '對齊方式' },
    { kind: 'number', path: 'gap', label: '項目間距', min: 0, max: 100, suffix: 'px' },
    { kind: 'bool', path: 'uppercase', label: '英文轉大寫' },
  ],

  hero: [
    {
      kind: 'list',
      path: 'slides',
      label: '輪播內容',
      titleKey: 'headline',
      newItem: () => ({
        id: uid('sl'),
        image: null,
        eyebrow: '',
        headline: '新的主標題',
        subheadline: '',
        button: { enabled: true, label: '按鈕', href: '#products', target: '_self' },
        button2: { enabled: false, label: '', href: '', target: '_self' },
        align: 'left',
        textColor: '#FFFFFF',
      }),
      addLabel: '新增一張輪播',
      fields: [
        { kind: 'image', path: 'image', label: '背景圖片' },
        { kind: 'text', path: 'eyebrow', label: '小標' },
        { kind: 'text', path: 'headline', label: '主標題' },
        { kind: 'textarea', path: 'subheadline', label: '副標題', rows: 3 },
        { kind: 'select', path: 'align', label: '文字位置', options: [
          { value: 'left', label: '靠左' },
          { value: 'center', label: '置中' },
          { value: 'right', label: '靠右' },
        ] },
        { kind: 'color', path: 'textColor', label: '文字顏色' },
        { kind: 'buttonCfg', path: 'button', label: '主要按鈕' },
        { kind: 'buttonCfg', path: 'button2', label: '次要按鈕' },
      ],
    },
    {
      kind: 'group',
      label: '版面',
      fields: [
        { kind: 'respNumber', path: 'ratio', label: '寬高比', min: 0.5, max: 5, hint: '2.4 代表 2.4:1，數字越小越高' },
        { kind: 'bool', path: 'showArrows', label: '顯示左右箭頭' },
        { kind: 'bool', path: 'showDots', label: '顯示圓點指示' },
        { kind: 'bool', path: 'autoplay', label: '自動輪播' },
        { kind: 'number', path: 'intervalMs', label: '輪播間隔', min: 2000, max: 20000, step: 500, suffix: 'ms' },
      ],
    },
  ],

  brandIntro: [
    { kind: 'text', path: 'eyebrow', label: '小標' },
    { kind: 'text', path: 'title', label: '標題' },
    { kind: 'textarea', path: 'body', label: '內文', rows: 6 },
    { kind: 'image', path: 'image', label: '圖片' },
    { kind: 'select', path: 'imageSide', label: '圖片位置', options: SIDE_OPTS },
    { kind: 'number', path: 'imageRatio', label: '圖片寬高比', min: 0.3, max: 4, step: 0.01 },
    {
      kind: 'list',
      path: 'bullets',
      label: '特色條列',
      titleKey: 'text',
      newItem: () => ({ id: uid('bl'), text: '新的特色' }),
      fields: [{ kind: 'text', path: 'text', label: '文字' }],
      addLabel: '新增一條',
    },
    { kind: 'buttonCfg', path: 'button', label: '按鈕' },
  ],

  products: [
    {
      kind: 'select',
      path: 'source',
      label: '資料來源',
      options: [
        { value: 'catalog', label: '後台商品管理（建議）' },
        { value: 'manual', label: '區塊內自行維護' },
      ],
      hint: '選「後台商品管理」時，商品與價格一律由商品管理產生，前台不會寫死任何商品資訊。',
    },
    { kind: 'categoryRef', path: 'categoryId', label: '只顯示分類' },
    { kind: 'number', path: 'limit', label: '最多顯示幾項', min: 1, max: 48 },
    { kind: 'text', path: 'title', label: '區塊標題' },
    { kind: 'textarea', path: 'subtitle', label: '區塊說明', rows: 2 },
    {
      kind: 'group',
      label: '版面',
      fields: [
        { kind: 'respNumber', path: 'columns', label: '每列幾欄', min: 1, max: 6 },
        { kind: 'number', path: 'gap', label: '卡片間距', min: 0, max: 80, suffix: 'px' },
        { kind: 'number', path: 'imageRatio', label: '圖片寬高比', min: 0.3, max: 3, step: 0.01 },
        { kind: 'color', path: 'cardBg', label: '卡片背景' },
        { kind: 'number', path: 'cardRadius', label: '卡片圓角', min: 0, max: 60, suffix: 'px' },
        { kind: 'select', path: 'cardShadow', label: '卡片陰影', options: SHADOW_OPTS },
      ],
    },
    {
      kind: 'group',
      label: '顯示內容',
      fields: [
        { kind: 'bool', path: 'showPrice', label: '顯示價格' },
        { kind: 'text', path: 'priceFallback', label: '價格未設定時顯示', hint: '系統不會自行填入價格，未設定價格的商品會顯示這段文字' },
        { kind: 'bool', path: 'showBadge', label: '顯示角標' },
        { kind: 'bool', path: 'showButton', label: '顯示按鈕' },
        { kind: 'text', path: 'buttonLabel', label: '按鈕文字' },
      ],
    },
    {
      kind: 'list',
      path: 'items',
      label: '手動商品卡片',
      titleKey: 'title',
      enabledKey: 'visible',
      hint: '只有在資料來源選擇「區塊內自行維護」時才會顯示在前台。',
      newItem: () => ({
        id: uid('pc'),
        image: null,
        title: '新商品',
        subtitle: '',
        price: null,
        comparePrice: null,
        badge: '',
        href: '#products',
        target: '_self',
        visible: true,
      }),
      addLabel: '新增商品卡片',
      fields: [
        { kind: 'image', path: 'image', label: '商品圖片' },
        { kind: 'text', path: 'title', label: '商品名稱' },
        { kind: 'text', path: 'subtitle', label: '規格說明' },
        { kind: 'number', path: 'price', label: '價格（留空＝未設定）', min: 0, max: 1000000, suffix: '元' },
        { kind: 'number', path: 'comparePrice', label: '原價（留空＝不顯示）', min: 0, max: 1000000, suffix: '元' },
        { kind: 'text', path: 'badge', label: '角標文字' },
        { kind: 'link', path: '', label: '連結' },
        { kind: 'bool', path: 'visible', label: '顯示此卡片' },
      ],
    },
  ],

  imageText: [
    { kind: 'image', path: 'image', label: '圖片' },
    { kind: 'select', path: 'imageSide', label: '圖片位置', options: SIDE_OPTS },
    { kind: 'number', path: 'imageWidthPct', label: '圖片寬度佔比', min: 20, max: 80, suffix: '%' },
    { kind: 'number', path: 'imageRatio', label: '圖片寬高比', min: 0.3, max: 4, step: 0.01 },
    { kind: 'text', path: 'eyebrow', label: '小標' },
    { kind: 'text', path: 'title', label: '標題' },
    { kind: 'textarea', path: 'body', label: '內文', rows: 6 },
    {
      kind: 'select',
      path: 'verticalAlign',
      label: '垂直對齊',
      options: [
        { value: 'top', label: '置頂' },
        { value: 'center', label: '置中' },
        { value: 'bottom', label: '置底' },
      ],
    },
    { kind: 'buttonCfg', path: 'button', label: '按鈕' },
  ],

  news: [
    {
      kind: 'select',
      path: 'source',
      label: '資料來源',
      options: [
        { value: 'cms', label: '後台最新消息（建議）' },
        { value: 'manual', label: '區塊內自行維護' },
      ],
    },
    { kind: 'number', path: 'limit', label: '最多顯示幾則', min: 1, max: 24 },
    { kind: 'text', path: 'title', label: '區塊標題' },
    { kind: 'textarea', path: 'subtitle', label: '區塊說明', rows: 2 },
    {
      kind: 'select',
      path: 'layout',
      label: '版面',
      options: [
        { value: 'card', label: '卡片' },
        { value: 'list', label: '清單' },
      ],
    },
    { kind: 'respNumber', path: 'columns', label: '每列幾欄', min: 1, max: 4 },
    { kind: 'number', path: 'gap', label: '間距', min: 0, max: 80, suffix: 'px' },
    { kind: 'bool', path: 'showImage', label: '顯示圖片' },
    { kind: 'bool', path: 'showDate', label: '顯示日期' },
    { kind: 'buttonCfg', path: 'moreButton', label: '看更多按鈕' },
    {
      kind: 'list',
      path: 'items',
      label: '手動消息',
      titleKey: 'title',
      enabledKey: 'visible',
      hint: '只有在資料來源選擇「區塊內自行維護」時才會顯示在前台。',
      newItem: () => ({
        id: uid('nw'),
        date: '',
        title: '新消息',
        excerpt: '',
        image: null,
        href: '#news',
        target: '_self',
        visible: true,
      }),
      addLabel: '新增消息',
      fields: [
        { kind: 'text', path: 'date', label: '日期文字' },
        { kind: 'text', path: 'title', label: '標題' },
        { kind: 'textarea', path: 'excerpt', label: '摘要', rows: 3 },
        { kind: 'image', path: 'image', label: '圖片' },
        { kind: 'link', path: '', label: '連結' },
        { kind: 'bool', path: 'visible', label: '顯示此則' },
      ],
    },
  ],

  /* ---------------- 快速連結：本階段的重點模組 ---------------- */
  quickLinks: [
    {
      kind: 'note',
      tone: 'info',
      text: '每顆按鈕都有獨立的顯示開關，關閉後正式網站就不會顯示。若某個裝置上所有按鈕都關閉，整個區塊會在該裝置自動隱藏，不會留下空白。',
    },
    {
      kind: 'list',
      path: 'buttons',
      label: '快速連結按鈕',
      titleKey: 'label',
      enabledKey: 'enabled',
      newItem: () => defaultQuickLink({ label: '新按鈕', icon: 'arrowRight', href: '#' }),
      addLabel: '新增快速連結按鈕',
      max: 24,
      fields: [
        { kind: 'text', path: 'label', label: '按鈕名稱' },
        { kind: 'text', path: 'description', label: '副標（可留空）' },
        { kind: 'icon', path: 'icon', label: '按鈕圖示' },
        { kind: 'bool', path: 'iconVisible', label: '顯示圖示' },
        { kind: 'link', path: '', label: '連結設定' },
        {
          kind: 'group',
          label: '顯示設定',
          fields: [
            { kind: 'bool', path: 'enabled', label: '啟用此按鈕', hint: '關閉後正式網站完全不顯示這顆按鈕' },
            { kind: 'bool', path: 'showDesktop', label: '桌機版顯示' },
            { kind: 'bool', path: 'showTablet', label: '平板版顯示' },
            { kind: 'bool', path: 'showMobile', label: '手機版顯示' },
          ],
        },
        {
          kind: 'group',
          label: '外觀設定',
          fields: [
            { kind: 'color', path: 'bgColor', label: '背景顏色' },
            { kind: 'color', path: 'textColor', label: '文字顏色' },
            { kind: 'select', path: 'size', label: '按鈕大小', options: SIZE_OPTS },
            { kind: 'number', path: 'radius', label: '圓角', min: 0, max: 100, suffix: 'px' },
            { kind: 'select', path: 'borderStyle', label: '邊框樣式', options: BORDER_OPTS },
            { kind: 'number', path: 'borderWidth', label: '邊框粗細', min: 0, max: 12, suffix: 'px' },
            { kind: 'color', path: 'borderColor', label: '邊框顏色' },
            { kind: 'select', path: 'shadow', label: '陰影', options: SHADOW_OPTS },
            { kind: 'bool', path: 'fullWidth', label: '佔滿整欄寬度' },
          ],
        },
      ],
    },
    {
      kind: 'group',
      label: '區塊標題',
      fields: [
        { kind: 'bool', path: 'showTitle', label: '顯示標題與說明' },
        { kind: 'text', path: 'title', label: '標題' },
        { kind: 'textarea', path: 'subtitle', label: '說明', rows: 2 },
      ],
    },
    {
      kind: 'group',
      label: '排列方式',
      fields: [
        {
          kind: 'select',
          path: 'layout',
          label: '版面',
          options: [
            { value: 'grid', label: '網格（固定欄數）' },
            { value: 'row', label: '橫排（自動換行）' },
            { value: 'floating', label: '浮動按鈕（固定在畫面邊緣）' },
          ],
        },
        {
          kind: 'select',
          path: 'floatingPosition',
          label: '浮動位置',
          options: [
            { value: 'right', label: '右側' },
            { value: 'left', label: '左側' },
            { value: 'bottom', label: '底部' },
          ],
        },
        { kind: 'respNumber', path: 'columns', label: '每列幾欄', min: 1, max: 8 },
        { kind: 'respNumber', path: 'gap', label: '按鈕間距', min: 0, max: 60, suffix: 'px' },
        { kind: 'align', path: 'align', label: '對齊方式' },
      ],
    },
  ],

  shipping: [
    { kind: 'text', path: 'title', label: '區塊標題' },
    { kind: 'textarea', path: 'subtitle', label: '區塊說明', rows: 2 },
    {
      kind: 'list',
      path: 'items',
      label: '說明項目',
      titleKey: 'title',
      enabledKey: 'visible',
      newItem: () => ({ id: uid('ft'), icon: 'snowflake', title: '新項目', body: '', visible: true }),
      addLabel: '新增項目',
      fields: [
        { kind: 'icon', path: 'icon', label: '圖示' },
        { kind: 'text', path: 'title', label: '項目標題' },
        { kind: 'textarea', path: 'body', label: '說明文字', rows: 3 },
        { kind: 'bool', path: 'visible', label: '顯示此項目' },
      ],
    },
    {
      kind: 'group',
      label: '版面',
      fields: [
        { kind: 'respNumber', path: 'columns', label: '每列幾欄', min: 1, max: 6 },
        { kind: 'number', path: 'gap', label: '間距', min: 0, max: 60, suffix: 'px' },
        { kind: 'number', path: 'iconSize', label: '圖示大小', min: 14, max: 64, suffix: 'px' },
        { kind: 'color', path: 'iconColor', label: '圖示顏色' },
        { kind: 'color', path: 'cardBg', label: '卡片背景' },
        { kind: 'number', path: 'cardRadius', label: '卡片圓角', min: 0, max: 48, suffix: 'px' },
        { kind: 'select', path: 'cardShadow', label: '卡片陰影', options: SHADOW_OPTS },
      ],
    },
    { kind: 'textarea', path: 'note', label: '補充說明', rows: 3 },
  ],

  wholesale: [
    { kind: 'text', path: 'eyebrow', label: '小標' },
    { kind: 'text', path: 'title', label: '標題' },
    { kind: 'textarea', path: 'body', label: '內文', rows: 6 },
    { kind: 'image', path: 'image', label: '圖片' },
    { kind: 'select', path: 'imageSide', label: '圖片位置', options: SIDE_OPTS },
    {
      kind: 'list',
      path: 'bullets',
      label: '合作方式條列',
      titleKey: 'text',
      newItem: () => ({ id: uid('bl'), text: '新的項目' }),
      fields: [{ kind: 'text', path: 'text', label: '文字' }],
      addLabel: '新增一條',
    },
    { kind: 'buttonCfg', path: 'button', label: '主要按鈕' },
    { kind: 'buttonCfg', path: 'button2', label: '次要按鈕' },
  ],

  contact: [
    { kind: 'text', path: 'title', label: '區塊標題' },
    { kind: 'textarea', path: 'subtitle', label: '區塊說明', rows: 2 },
    {
      kind: 'list',
      path: 'rows',
      label: '聯絡項目',
      titleKey: 'label',
      enabledKey: 'visible',
      newItem: () => ({ id: uid('ct'), icon: 'phone', label: '新項目', value: '', href: '', target: '_self', visible: true }),
      addLabel: '新增聯絡項目',
      fields: [
        { kind: 'icon', path: 'icon', label: '圖示' },
        { kind: 'text', path: 'label', label: '標籤（例如：電話）' },
        { kind: 'textarea', path: 'value', label: '內容', rows: 2 },
        { kind: 'link', path: '', label: '點擊連結（可留空）' },
        { kind: 'bool', path: 'visible', label: '顯示此項目' },
      ],
    },
    { kind: 'respNumber', path: 'columns', label: '每列幾欄', min: 1, max: 4 },
    { kind: 'number', path: 'gap', label: '間距', min: 0, max: 60, suffix: 'px' },
    { kind: 'color', path: 'iconColor', label: '圖示顏色' },
    {
      kind: 'group',
      label: '地圖',
      fields: [
        { kind: 'bool', path: 'showMap', label: '顯示地圖', hint: '需要填入地圖嵌入網址才會顯示' },
        { kind: 'text', path: 'mapEmbedUrl', label: '地圖嵌入網址' },
      ],
    },
  ],

  footer: [
    { kind: 'text', path: 'logoText', label: '文字 Logo' },
    { kind: 'image', path: 'logoImage', label: '圖片 Logo' },
    { kind: 'textarea', path: 'description', label: '簡介文字', rows: 4 },
    {
      kind: 'list',
      path: 'columns',
      label: '連結欄位',
      titleKey: 'title',
      enabledKey: 'visible',
      max: 5,
      newItem: () => ({ id: uid('fc'), title: '新欄位', links: [navItem()], visible: true }),
      addLabel: '新增一欄',
      fields: [
        { kind: 'text', path: 'title', label: '欄位標題' },
        {
          kind: 'list',
          path: 'links',
          label: '欄位內的連結',
          titleKey: 'label',
          enabledKey: 'visible',
          newItem: navItem,
          fields: navItemFields,
          addLabel: '新增連結',
        },
        { kind: 'bool', path: 'visible', label: '顯示此欄' },
      ],
    },
    {
      kind: 'list',
      path: 'socials',
      label: '社群圖示',
      titleKey: 'label',
      enabledKey: 'visible',
      newItem: () => ({ id: uid('so'), icon: 'globe', href: '', label: '社群', visible: true }),
      addLabel: '新增社群圖示',
      fields: [
        { kind: 'icon', path: 'icon', label: '圖示' },
        { kind: 'text', path: 'label', label: '名稱（無障礙用）' },
        { kind: 'text', path: 'href', label: '網址' },
        { kind: 'bool', path: 'visible', label: '顯示' },
      ],
    },
    { kind: 'textarea', path: 'bottomText', label: '底部文字', rows: 2 },
    { kind: 'bool', path: 'showBackToTop', label: '顯示「回到頂端」' },
  ],

  text: [
    {
      kind: 'select',
      path: 'tag',
      label: '標題層級',
      options: [
        { value: 'h1', label: 'H1' },
        { value: 'h2', label: 'H2' },
        { value: 'h3', label: 'H3' },
        { value: 'h4', label: 'H4' },
        { value: 'p', label: '一般段落' },
      ],
      hint: '一個頁面建議只使用一個 H1，有助於 SEO',
    },
    { kind: 'text', path: 'text', label: '標題文字' },
    { kind: 'textarea', path: 'body', label: '內文', rows: 8 },
    { kind: 'number', path: 'maxWidth', label: '文字最大寬度', min: 0, max: 1600, suffix: 'px' },
  ],

  image: [
    { kind: 'image', path: 'image', label: '圖片' },
    { kind: 'number', path: 'ratio', label: '寬高比（0＝原始比例）', min: 0, max: 5, step: 0.01 },
    { kind: 'respNumber', path: 'widthPct', label: '寬度佔比', min: 10, max: 100, suffix: '%' },
    {
      kind: 'select',
      path: 'objectFit',
      label: '裁切方式',
      options: [
        { value: 'cover', label: '填滿裁切' },
        { value: 'contain', label: '完整顯示' },
        { value: 'fill', label: '拉伸填滿' },
        { value: 'none', label: '原始大小' },
      ],
    },
    { kind: 'text', path: 'caption', label: '圖片說明' },
    { kind: 'bool', path: 'lazy', label: '延遲載入（建議開啟）' },
    {
      kind: 'group',
      label: '連結',
      fields: [
        { kind: 'bool', path: 'link.enabled', label: '圖片可點擊' },
        { kind: 'text', path: 'link.href', label: '連結網址' },
        { kind: 'select', path: 'link.target', label: '開啟方式', options: TARGET_OPTS },
      ],
    },
  ],

  buttons: [
    {
      kind: 'list',
      path: 'buttons',
      label: '按鈕',
      titleKey: 'label',
      enabledKey: 'visible',
      newItem: () => ({
        id: uid('bt'),
        label: '新按鈕',
        href: '#',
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
      }),
      addLabel: '新增按鈕',
      fields: [
        { kind: 'text', path: 'label', label: '按鈕文字' },
        { kind: 'link', path: '', label: '連結' },
        { kind: 'icon', path: 'icon', label: '圖示' },
        { kind: 'bool', path: 'iconVisible', label: '顯示圖示' },
        { kind: 'color', path: 'bgColor', label: '背景顏色' },
        { kind: 'color', path: 'textColor', label: '文字顏色' },
        { kind: 'select', path: 'size', label: '大小', options: SIZE_OPTS },
        { kind: 'number', path: 'radius', label: '圓角', min: 0, max: 100, suffix: 'px' },
        { kind: 'number', path: 'borderWidth', label: '邊框粗細', min: 0, max: 12, suffix: 'px' },
        { kind: 'color', path: 'borderColor', label: '邊框顏色' },
        { kind: 'bool', path: 'visible', label: '顯示此按鈕' },
      ],
    },
    { kind: 'number', path: 'gap', label: '按鈕間距', min: 0, max: 60, suffix: 'px' },
    { kind: 'align', path: 'align', label: '對齊方式' },
    { kind: 'bool', path: 'stackOnMobile', label: '手機版垂直排列' },
  ],
};

export const TARGET_OPTIONS = TARGET_OPTS;
