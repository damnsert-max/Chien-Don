# 本機開發

## 需求

- Node.js 20 以上
- 不需要 Cloudflare 帳號。D1 與 R2 在本機由 wrangler 模擬，資料存在 `.wrangler/`。

## 第一次設定

```bash
npm install
npm run build                 # 必須先 build，Worker 會從 dist/client 提供前端檔案
npm run db:migrate:local      # 建立資料表
npm run seed:local            # （選用）放入佔位示範商品與消息
```

### 建立管理員帳號

系統**沒有公開註冊**，第一個帳號要在本機用指令建立：

```bash
# 自動產生強密碼（只會顯示這一次）
npm run admin:create -- --username owner --generate

# 或自己指定
npm run admin:create -- --username owner --password 'YourStrongPass1!' --role owner
```

密碼在本機就雜湊完才寫進資料庫，不會以明文存在任何地方。

其他選項：

```
-r, --role    owner | admin | editor（預設 owner）
-e, --email   Email
    --reset   帳號已存在時重設密碼
    --remote  對正式環境的 D1 執行（預設是本機）
```

## 啟動

```bash
npx wrangler dev        # 或 npm run dev（會先 build 再啟動）
```

- 前台 <http://127.0.0.1:8787/>
- 後台 <http://127.0.0.1:8787/admin>

> `npx wrangler dev` 不會自動重新 build 前端。改了 `src/` 之後要再跑一次 `npm run build`
> （或用 `npm run dev`）。改 `worker/` 則會自動重載。

## 常用指令

| 指令 | 作用 |
| --- | --- |
| `npm run build` | TypeScript 檢查 + Vite 打包到 `dist/client` |
| `npm run typecheck` | 只做型別檢查（前台 / Worker / 建置設定三個專案） |
| `npm test` | 單元測試（vitest） |
| `npm run test:e2e` | 瀏覽器驗收測試（需要 wrangler dev 已啟動） |
| `npm run test:layout` | 12 種裝置寬度的版面稽核與 CLS 版面位移量測 |
| `npm run test:stress` | 把極端長度的內容塞進 CMS，確認版面不會被撐破 |
| `npm run test:parity` | 比對後台畫布與正式網站的 computed style 是否一致 |
| `npm run db:migrate:local` | 套用 migration 到本機 D1 |
| `npm run seed:local` | 放入佔位示範資料（可重複執行） |
| `npm run admin:create` | 建立 / 重設管理員帳號 |

## 測試

### 單元測試

```bash
npm test
```

涵蓋清洗層、樣式引擎（site 與 editor 兩種模式一致性）、快速連結的顯示邏輯、
編輯器 reducer（Undo/Redo、複製重新產生 id）、密碼雜湊，以及「預設資料裡不得出現
任何編造的價格或聯絡資訊」。

### 驗收測試

```bash
npx wrangler dev &                                          # 另開一個終端機也行
npm run admin:create -- --username e2e --password 'E2ePass123!'
npm run test:e2e
```

會用真實 Chromium 實際操作系統，逐項驗證需求書的驗收標準：登入、進編輯器、
改文字換圖、新增／拖曳／隱藏／刪除區塊、調樣式、快速連結的獨立開關與分裝置顯示、
全部關閉自動隱藏、三種裝置預覽、存草稿、草稿不影響正式網站、發布後正式網站更新、
還原舊版本、未登入無法使用後台 API。

- 報告：`tests/e2e/REPORT.md`
- 截圖：`tests/e2e/screenshots/`（含失敗時的畫面）
- 環境變數：`BASE_URL`、`E2E_USER`、`E2E_PASS`、`HEADED=1`（顯示瀏覽器）、`KEEP=1`（跑完不關）

測試會改動本機資料庫。想從乾淨狀態重跑：

```bash
npx wrangler d1 execute chien-don-db --local \
  --command "DELETE FROM page_versions; DELETE FROM pages; DELETE FROM login_attempts;"
```

（刪掉 `pages` 之後，Worker 下次啟動會用程式裡的預設首頁重新建立。）

## 疑難排解

| 狀況 | 原因 / 解法 |
| --- | --- |
| 前台空白 | 還沒 `npm run build`，`dist/client` 不存在 |
| 登入一直說「登入嘗試次數過多」 | 觸發次數限制。`DELETE FROM login_attempts;` 或等 15 分鐘 |
| 改了 `src/` 沒反應 | 重新 `npm run build` |
| 改了首頁但網站沒變 | 正常。草稿不影響正式網站，要按「發布」 |
| `npm audit` 有警告 | 在 `miniflare` 的 `ws`，只影響本機 dev server，不會部署，見 [security.md](security.md) |
