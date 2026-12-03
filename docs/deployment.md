# 上線準備

> **目前狀態：尚未部署，也尚未取得任何部署權限。**
> 本文件列出需要你提供什麼、以及之後要執行哪些步驟。
> 在你明確同意之前，不會對任何正式環境執行操作。

## 需要你提供的東西

| 項目 | 現況 | 用途 |
| --- | --- | --- |
| Cloudflare 帳號 / Account ID | ❌ 未提供 | 部署 Worker |
| Cloudflare API Token | ❌ 未提供 | CI 或本機部署。權限：Workers Scripts 編輯、D1 編輯、R2 編輯、Workers KV 讀取 |
| D1 `database_id`（production） | ❌ 佔位中（`00000000-…`） | 正式資料庫 |
| D1 `database_id`（staging） | ❌ 佔位中 | 測試資料庫 |
| R2 bucket | ❌ 未建立 | 圖片素材 |
| 正式網域 | ❌ 未提供（`wrangler.jsonc` 內是 `example.invalid`） | 網站網址、canonical、OG、sitemap |
| DNS 管理權 | ❌ 未確認 | 綁定自訂網域 |
| Turnstile Site Key / Secret | ❌ 未提供（選用） | 登入頁人機驗證 |
| 寄信服務（選用） | ❌ 未提供 | 忘記密碼寄信。目前介面已預留但未啟用 |

**API Token 和任何祕密都不要貼在對話或寫進程式碼**，請用 `wrangler secret put` 存進 Cloudflare。

## 環境

`wrangler.jsonc` 已經分成三組，彼此的資料庫與儲存桶完全獨立：

| 環境 | Worker 名稱 | D1 | R2 | robots.txt |
| --- | --- | --- | --- | --- |
| development | 本機 | 本機模擬 | 本機模擬 | `Disallow: /` |
| staging | `chien-don-site-staging` | `chien-don-db-staging` | `chien-don-media-staging` | `Disallow: /` |
| production | `chien-don-site-production` | `chien-don-db` | `chien-don-media` | 允許索引 |

## 步驟（取得你同意後執行）

### 1. 建立資源

```bash
npx wrangler login

npx wrangler d1 create chien-don-db
npx wrangler d1 create chien-don-db-staging
npx wrangler r2 bucket create chien-don-media
npx wrangler r2 bucket create chien-don-media-staging
```

把回傳的 `database_id` 填進 `wrangler.jsonc` 對應位置（這不是祕密，可以進版控）。

### 2. 設定網域

把 `wrangler.jsonc` 兩處 `SITE_URL` 的 `example.invalid` 換成實際網域，
並在 Cloudflare 的 Workers Routes 或 Custom Domains 綁定。

### 3. 先上 staging

```bash
npm run build
npx wrangler d1 migrations apply chien-don-db-staging --remote
npx wrangler deploy --env staging
```

在 staging 上建立管理員、跑一次驗收測試、確認一切正常：

```bash
node scripts/create-admin.mjs --username owner --generate --remote --db chien-don-db-staging
BASE_URL=https://staging.<你的網域> E2E_USER=owner E2E_PASS='<密碼>' npm run test:e2e
```

### 4. 再上 production

```bash
npx wrangler d1 migrations apply chien-don-db --remote
npx wrangler deploy --env production
node scripts/create-admin.mjs --username owner --generate --remote --db chien-don-db
```

### 5. 上線後檢查

- [ ] 前台能開，版面正常
- [ ] `/admin` 能登入，登入後能進編輯器
- [ ] 改一段文字 → 存草稿 → 確認正式網站**沒變** → 發布 → 確認**變了**
- [ ] `/sitemap.xml` 與 `/robots.txt` 內容正確（production 要允許索引）
- [ ] 手機實機看一次
- [ ] 回應標頭有 CSP、`X-Frame-Options`、`nosniff`
- [ ] 未登入打 `/api/admin/pages` 回 401
- [ ] 上傳一張圖片成功，且能在編輯器選用

## 選用設定

### Turnstile（登入頁人機驗證）

```bash
npx wrangler secret put TURNSTILE_SECRET --env production
```

Site Key 填進 `wrangler.jsonc` 的 `vars`。CSP 的 `frame-src` 已經允許 `challenges.cloudflare.com`。

### 分析追蹤

後台「全站基本設定」可填 GA 或 Meta Pixel ID。
格式會被後端驗證（GA 只收 `G-/UA-/AW-/GT-` 開頭，Pixel 只收純數字），
**不接受任意 HTML 或 JS**，避免後台變成注入管道。

## 備份

D1 可以匯出：

```bash
npx wrangler d1 export chien-don-db --remote --output backup-$(date +%F).sql
```

建議在每次大改版發布前先匯出一次。
另外系統本身每次發布都會自動留一筆版本紀錄，可在後台「發布版本管理」還原。

## 回滾

1. 內容出問題 → 後台「發布版本管理」→ 還原舊版本 → 檢查 → 發布。
   （還原只會載入草稿，不會直接動到正式網站。）
2. 程式出問題 → `npx wrangler rollback --env production`，或重新部署上一個 commit。

## 不會自動做的事

- 不會在未經你同意的情況下部署到正式環境。
- 不會對正式資料庫執行破壞性操作（`DROP`、`DELETE FROM`、覆寫資料）。
- 不會自行申請網域、開通付費方案或修改 DNS。
