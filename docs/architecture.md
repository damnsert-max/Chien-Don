# 系統架構

## 一句話

首頁是一份存在資料庫裡的 JSON（`PageDoc`）。前台與編輯器畫布用**同一組 React 元件**渲染它，
差別只在於有沒有注入「編輯器橋接」context。所以畫布上看到的就是訪客會看到的。

```
            ┌──────────────── PageDoc (JSON) ────────────────┐
            │  blocks[] · theme · seo                        │
            └───────────────────┬────────────────────────────┘
                                │ 同一份資料、同一組元件
            ┌───────────────────┴────────────────────────────┐
            │                                                │
   前台 src/site（無 bridge）                   編輯器畫布 src/admin/editor
   → 乾淨語意化 HTML                            → 可點擊編輯、可拖曳、有選取框
   → CSS 用真正的 @media                        → CSS 用 .cv-tablet / .cv-mobile 前綴
```

## 技術堆疊

| 層 | 選用 | 理由 |
| --- | --- | --- |
| 前端 | React 19 + TypeScript（strict） | 需求指定 |
| 建置 | Vite 7（多頁：`index.html` 前台、`admin.html` 後台） | 前後台分開打包，訪客不必下載後台程式 |
| 樣式 | 前台手寫 CSS、後台 Tailwind v4 | 前台 CSS 要能被樣式引擎精準覆蓋；後台求開發速度 |
| 執行環境 | Cloudflare Workers | 需求指定 |
| 資料庫 | D1（SQLite） | 需求指定 |
| 檔案 | R2 | 需求指定 |
| 拖曳 | @dnd-kit | 無障礙支援好，鍵盤也能排序 |

## 資料模型

### PageDoc

```ts
interface PageDoc {
  schema: number;
  blocks: AnyBlock[];   // 有順序，就是首頁由上到下
  theme: ThemeTokens;   // 全站配色、字型、圓角、容器寬度
  seo: SeoMeta;
  updatedAt: string;
}

type Block<K extends BlockType> = {
  id: string;
  name: string;         // 使用者自訂的區塊名稱（左欄顯示）
  type: K;
  visible: boolean;     // 總開關
  locked: boolean;      // 防誤刪誤拖
  showOn: { desktop: boolean; tablet: boolean; mobile: boolean };
  style: BlockStyle;    // 背景、文字、間距、尺寸、外框（每項都可分裝置）
  props: BlockPropsMap[K];   // 該區塊專屬內容
};
```

`BlockPropsMap` 讓每種區塊的 `props` 都是精確型別——加欄位時 TypeScript 會強迫你補上
預設值、欄位定義與清洗規則，不會漏。

### 15 種區塊

`header` `nav` `hero` `brandIntro` `products` `imageText` `news` `quickLinks`
`shipping` `wholesale` `contact` `footer` `text` `image` `buttons`

每一種都在 `src/blocks/registry.tsx` 註冊：

```ts
interface BlockDef<K> {
  type: K;
  label: string;          // 元件庫顯示名稱
  group: '版面結構' | '首頁區塊' | '自訂元件';
  icon: string;
  singleton?: boolean;    // header / footer 每頁只能一個
  make(): BlockPropsMap[K];
  Component: (props: { block: Block<K> }) => JSX.Element | null;
  anchor?: string;        // 給 #products 這種站內跳轉用
  extraRules?(props, level): RespRules;   // 區塊自己的響應式 CSS
  availability?(props): Availability;      // 「這個區塊現在有東西可顯示嗎」
}
```

加一種新區塊 = 新增型別 + 預設值 + 元件 + 欄位定義 + 註冊一筆。前台不需要改任何程式。

### 資料庫

```
admins            管理員（PBKDF2 雜湊、角色、狀態）
sessions          以 token 的 SHA-256 當 key，原始 token 只存在 cookie
login_attempts    登入次數限制
password_resets   忘記密碼（存雜湊、30 分鐘過期）
pages             draft_doc / published_doc 兩欄分離
page_versions     每次發布、還原前快照
media             R2 物件的 metadata（ALT、焦點、分類）
product_categories / products    price、compare_price、stock 都允許 NULL
news
settings          key-value
audit_log         誰在什麼時候做了什麼
```

**`pages.draft_doc` 與 `pages.published_doc` 是兩個獨立欄位**，前台只讀 `published_doc`。
這就是「草稿不影響正式網站」的實作方式——不是靠旗標，是物理上兩份資料。

## 樣式引擎（`src/shared/style.ts`）

這是整個 WYSIWYG 的關鍵。同一份 `BlockStyle` 編譯成兩種 CSS：

```ts
function blockSelector(mode, level, id, suffix) {
  const base = `[data-b="${id}"]${suffix}`;
  if (mode === 'site' || level === 'desktop') return base;
  if (level === 'tablet') return `.cv-tablet ${base},.cv-mobile ${base}`;
  return `.cv-mobile ${base}`;
}
```

- `site` 模式 → `@media (max-width:1023px)` / `(max-width:639px)`
- `editor` 模式 → `.cv-tablet` / `.cv-mobile` class 前綴

兩者的**層疊順序完全一致**（平板規則同時套用在平板與手機，手機再覆蓋），
所以畫布縮成 390px 時看到的，就是手機訪客會看到的。前台**不需要任何 JS 判斷裝置**。

> 這一點有單元測試守著：`tests/unit/style.test.ts` 會比對兩種模式產生的宣告內容相同。

#### 寫死在 site.css 的響應式規則有一條鐵律

樣式引擎產生的 CSS 會自動處理兩種模式，但 `src/styles/site.css` 裡**手寫**的
`@media` 規則不會。每新增或修改一條 media query，都必須同步到檔案下方
「編輯器畫布鏡像」那一段的 `.cv-tablet` / `.cv-mobile` 選擇器，
而且**順序要一樣**（後面的覆寫前面的）。

對應關係（畫布模擬寬度：桌機 1280 / 平板 834 / 手機 390）：

| media query | 平板畫布 | 手機畫布 |
| --- | --- | --- |
| `max-width: 1023px` | ✓ | ✓ |
| `max-width: 860px` | ✓ | ✓ |
| `max-width: 639px` | — | ✓ |
| `max-width: 420px` | — | ✓ |

漏掉一條，後台預覽就會騙人。`npm run test:parity` 會逐項比對後台畫布與
正式網站的 computed style，漏寫會直接測出來。

### 自動隱藏

`availability(props)` 讓區塊自己回報「我現在有東西可顯示嗎」。
快速連結就是靠這個達成「所有按鈕都關掉時整個區塊消失、不留空白」：

```ts
quickLinksAvailability(props) = {
  desktop: props.buttons.some(b => b.enabled && b.showDesktop),
  tablet:  props.buttons.some(b => b.enabled && b.showTablet),
  mobile:  props.buttons.some(b => b.enabled && b.showMobile),
}
```

`effectiveVisibility()` 把它和使用者的手動開關取交集，產生 `display:none`；
元件本身在前台也直接 `return null`，所以連 DOM 都不存在。

## 編輯器

```
src/admin/editor/
  Editor.tsx        工具列、載入、快捷鍵、發布流程、版本視窗
  LeftPanel.tsx     區塊樹（拖曳、改名、顯示開關、鎖定）＋ 元件庫
  Canvas.tsx        畫布，注入 EditorBridge，包上選取框
  RightPanel.tsx    依選取對象動態產生設定面板（內容 / 樣式）
  FieldRenderer.tsx 把欄位宣告渲染成 UI（通用，不為任何區塊寫死）
  fields.ts         每種區塊有哪些欄位（宣告式）
  pickers.tsx       圖片選擇器、圖示選擇器
  store.ts          reducer：Undo/Redo、拖曳、複製、自動儲存
```

### 設定面板是宣告式的

`fields.ts` 用一個 union 型別描述欄位，`FieldRenderer` 通用渲染：

```ts
type Field =
  | { kind: 'text' | 'textarea' | 'number' | 'color' | 'bool' | 'icon' | 'image'; path; label }
  | { kind: 'respNumber'; path; label }        // 分裝置的數值
  | { kind: 'select'; path; label; options }
  | { kind: 'link'; path; label }              // 站內/站外 + 網址 + 開新分頁
  | { kind: 'list'; path; fields; titleKey; enabledKey }  // 可拖曳的子項目清單
  | { kind: 'group'; label; fields }
  | { kind: 'note'; text };
```

要給某個區塊加一個可調整的屬性，只要在 `fields.ts` 加一行，UI 自動出現，
Undo/Redo、自動儲存、即時預覽全部自動支援。**使用者永遠不需要碰 JSON 或程式碼。**

### 行內編輯不會跳游標

`src/blocks/editable.tsx` 的 `Ed` 元件在編輯模式下**不把文字交給 React 當 children**。
React 若在每次輸入後重寫子節點，游標會被推回開頭（打出來的字會反序）。
改由 `useEffect` 自己同步 `textContent`，而且：

```ts
if (document.activeElement === el) return;   // 絕不覆寫正在輸入的元素
```

外部變更（Undo/Redo、右側面板輸入）照樣會同步進來。

### 歷史紀錄

整份文件快照 + 600ms 合併視窗（連續打字算一步），上限 80 步。
簡單、不會有部分更新的 bug，文件大小在這個規模完全吃得消。

## Worker

```
worker/index.ts            路由表、安全標頭、SPA 分流
worker/routes/auth.ts      登入、登出、改密碼、忘記密碼
worker/routes/pages.ts     草稿、發布、版本、還原
worker/routes/media.ts     上傳（magic byte 驗證）、R2 讀取
worker/routes/catalog.ts   商品、分類、消息
worker/routes/admins.ts    帳號、設定、操作紀錄
worker/routes/site.ts      首頁 HTML（注入 SEO head）、sitemap、robots、佔位圖、404
```

### SEO 由 Worker 注入

`index.html` 裡有一個 `<!--cd-head-->` 標記，Worker 在回應時換成：
title、description、canonical、robots、OG、Twitter、帶 nonce 的 JSON-LD，
以及一份內嵌的 bootstrap payload（首頁資料 + 商品 + 消息 + 設定），
讓前台不需要再打一次 API 就能首屏渲染。

`/sitemap.xml` 動態產生；`/robots.txt` 會看環境——非 production 一律 `Disallow: /`，
避免測試站被索引。

## 環境分離

`wrangler.jsonc` 有三組設定：

| 環境 | Worker | D1 | R2 | robots |
| --- | --- | --- | --- | --- |
| development | 本機 | 本機 SQLite | 本機 | `Disallow: /` |
| staging | `chien-don-site-staging` | `chien-don-db-staging` | `chien-don-media-staging` | `Disallow: /` |
| production | `chien-don-site-production` | `chien-don-db` | `chien-don-media` | 允許索引 |

## 未來電商的擴充點

資料結構已經預留，但**刻意不和首頁編輯器耦合**：

- `products` 已有 `sku`、`stock`、`compare_price`、`gallery`、`spec` 欄位
- 商品展示區塊的 `source` 可以是 `catalog`（自動帶入）或 `manual`（手動排版）
- 加購物車 / 訂單 / 會員時，新增資料表與 `/api/shop/*` 路由即可，
  不需要動 `PageDoc`、區塊註冊表或編輯器
