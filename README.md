# 簡水餃官方網站 + 內容管理系統

一個「網站本身就是後台」的官網專案：首頁完全由資料驅動，老闆登入後台就能像用 Canva 一樣
直接在首頁上編輯文字、換圖片、拖曳區塊、增減快速連結，預覽、存草稿、再發布。
前台**沒有任何寫死的內容**。

## 現在可以做什麼

| 功能 | 狀態 |
| --- | --- |
| 帳號密碼登入後台（無公開註冊） | ✅ |
| 首頁視覺化編輯器（左：區塊樹／中：畫布／右：設定） | ✅ |
| 15 種可增刪、拖曳、複製、隱藏的首頁區塊 | ✅ |
| 畫布上直接改文字、換圖片、改按鈕 | ✅ |
| 快速連結模組（每顆按鈕獨立開關＋分裝置顯示＋全關自動隱藏） | ✅ |
| 桌機／平板／手機即時預覽、縮放 | ✅ |
| 草稿 / 預覽 / 正式版本分離，草稿不影響正式網站 | ✅ |
| 版本紀錄、還原舊版（還原進草稿） | ✅ |
| Undo / Redo、自動儲存 | ✅ |
| 圖片素材庫（上傳、分類、搜尋、ALT、焦點） | ✅ |
| 商品 / 分類 / 最新消息管理，前台自動帶入 | ✅ |
| SEO 設定、sitemap.xml、robots.txt、JSON-LD | ✅ |
| 管理員帳號管理、角色權限、操作紀錄 | ✅ |
| 資安：PBKDF2、Session、CSRF、CSP、上傳驗證、登入次數限制 | ✅ |
| 購物車 / 金流 / 物流 / 會員 / 團購 | ⬜ 尚未開發，資料結構已預留 |

## 文件

| 文件 | 內容 |
| --- | --- |
| [docs/getting-started.md](docs/getting-started.md) | 本機開發、建立管理員帳號、執行測試 |
| [docs/architecture.md](docs/architecture.md) | 系統架構、資料模型、區塊與樣式引擎 |
| [docs/security.md](docs/security.md) | 資安設計與已驗證項目 |
| [docs/data-confirmation.md](docs/data-confirmation.md) | **已確認 / 待確認 / 不可自行填寫** 的資料清單 |
| [docs/deployment.md](docs/deployment.md) | 上線前你需要提供的 Cloudflare 資源與步驟 |
| [docs/editing-guide.md](docs/editing-guide.md) | 給網站管理者的操作說明（不需任何程式知識） |
| [docs/data-sources.md](docs/data-sources.md) | 網站內容的資料來源，以及哪些欄位刻意留空 |
| [tests/e2e/REPORT.md](tests/e2e/REPORT.md) | 最近一次驗收測試報告 |

## 快速開始

```bash
npm install
npm run build
npm run db:migrate:local          # 建立本機資料庫
npm run seed:local                # （選用）放入佔位示範資料
npm run admin:create -- --username owner --generate   # 建立第一個管理員
npx wrangler dev                  # http://127.0.0.1:8787
```

前台 <http://127.0.0.1:8787/>，後台 <http://127.0.0.1:8787/admin>。

## 測試

```bash
npm run typecheck   # TypeScript 全專案
npm test            # 單元測試（64 項）
npm run test:e2e    # 瀏覽器驗收測試（27 項，需先啟動 wrangler dev）
npm run test:layout # 12 種裝置寬度的版面稽核 + CLS 版面位移
npm run test:stress # 塞入極端長度的內容，確認版面不會被撐破
npm run test:parity # 後台畫布與正式網站的 computed style 逐項比對
```

後面三支都需要先啟動 `wrangler dev`。

## 目錄結構

```
src/shared/     前後台與 Worker 共用：型別、預設值、樣式引擎、清洗層
src/blocks/     15 種首頁區塊的 React 元件 + 註冊表 + 渲染器（前台與畫布共用同一份）
src/site/       前台進入點
src/admin/      後台 SPA（editor/ 是視覺化編輯器）
worker/         Cloudflare Worker：API、SSR head 注入、媒體、資安
migrations/     D1 結構與示範資料
tests/          unit（vitest）與 e2e（Playwright）
legacy/         專案原本就存在、與本站無關的工具，原封不動保留
```

## 重要原則

- **不編造商業資訊。** 商品價格、運費、營業時間、統編、聯絡方式等尚未確認的欄位，
  一律是 `null` 或 `［待確認］` 佔位文字，系統不會自行填入任何數字。
  詳見 [docs/data-confirmation.md](docs/data-confirmation.md)。
- **沒有參考網站的任何素材。** 版面與 UX 是重新實作的，所有圖片都是 Worker 即時產生的
  中性灰色佔位圖，沒有複製任何原始碼、圖片、文案或品牌資產。
- **所有後端 API 都驗證權限**，不依賴前端隱藏按鈕。
- **祕密不進程式碼。** 密碼、Token、資料庫憑證都不在前端或版本控制中。
