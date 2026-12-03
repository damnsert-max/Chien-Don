# 資安設計

需求要求「資安從一開始就要考慮」。以下每一項都已實作，並標註實際驗證方式。

## 帳號與密碼

| 項目 | 實作 | 驗證 |
| --- | --- | --- |
| 密碼雜湊 | PBKDF2-SHA256、210,000 次疊代、每筆獨立 16-byte salt，格式 `pbkdf2$iters$salt$hash` | `tests/unit/crypto.test.ts` |
| 密碼強度 | 至少 10 字，且大寫／小寫／數字／符號四類中至少三類 | 同上 |
| 沒有公開註冊 | 沒有任何註冊端點；只有已登入的 owner/admin 能在後台建帳號 | 登入頁明示；E2E `AC19b` |
| 第一個帳號 | 用 `npm run admin:create` 在本機建立，密碼在本機雜湊後才寫進資料庫，不經過網路、不留明文 | `scripts/create-admin.mjs` |
| 帳號列舉防護 | 帳號不存在時仍執行一次假的 PBKDF2 比對，回應時間與訊息（「帳號或密碼錯誤」）完全相同 | 實測兩種情況回應一致 |
| 登入次數限制 | 同帳號 8 次 / 同 IP 25 次 / 15 分鐘 | 實測第 9 次起回「登入嘗試次數過多」 |
| 忘記密碼 | 預留安全介面：產生 token、只存 SHA-256、30 分鐘過期、**永不回傳 token**，且無論帳號是否存在都回同一句話。未設定寄信服務時不會洩漏任何資訊 | 程式碼 `worker/routes/auth.ts` |

## Session 與 CSRF

| 項目 | 實作 |
| --- | --- |
| Session 儲存 | 資料庫只存 token 的 SHA-256；原始 token 只存在 cookie。資料庫外洩也無法直接冒用 |
| Session cookie | `cd_sess`：`HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800` |
| CSRF cookie | `cd_csrf`：`Secure; SameSite=Lax`（需要被 JS 讀取，所以不是 HttpOnly） |
| CSRF 機制 | Double-submit：所有非 GET 請求必須帶 `X-CSRF-Token`，且雜湊要對得上 session 紀錄 |
| 來源檢查 | 寫入請求額外檢查 `Origin` / `Referer` 同源 |
| 登出 | 立即刪除 session 紀錄並清 cookie |

實測結果：

```
已登入 GET                        → 200
已登入但沒帶 CSRF token 的 PUT    → 403「缺少 CSRF token」
已登入但 CSRF token 錯誤          → 403「CSRF token 不正確」
已登入、CSRF 正確，但 Origin 是外站 → 403「請求來源不被允許」
```

## API 權限

**所有 `/api/admin/*` 都在進入處理函式前先 `requireAuth()`**，不依賴前端隱藏按鈕。
角色分級：`owner` > `admin` > `editor`；帳號管理與操作紀錄只有 owner/admin 能用，
而且是後端擋，不只是前端不顯示選單。

E2E `AC19` 實測 7 個端點（含 `GET /api/auth/me`、`PUT …/draft`、`POST …/publish`、
`POST /api/admin/products`、`POST /api/admin/admins`）未登入一律回 401。

## 輸入清洗（XSS / CSS injection）

從瀏覽器送上來的整份頁面 JSON 都要先過 `sanitizePageDoc()`。做法是**白名單重建**：
以每種區塊的預設 props 當樣板，逐欄位比對型別後重新組一份，而不是「過濾掉壞的」。

| 檢查 | 規則 |
| --- | --- |
| 連結 | 只允許 `http(s):` `mailto:` `tel:` `/` `#` `./` `../`。`javascript:`、`data:text/html`、`vbscript:`、`file:` 全部清成空字串 |
| 圖片網址 | 只允許 `/`、`https://`、`data:image/<型別>;base64,`。**`data:image/svg+xml` 也擋**（SVG 可執行腳本） |
| 顏色 | 只允許 hex / rgb(a) / hsl(a) / 具名顏色。`url()`、`expression()`、含 `;` `{` `}` 的值一律清掉 |
| 其他 CSS 值 | `safeValue()` 移除 `; { } < >` |
| 未知區塊型別 | 直接丟棄 |
| 重複 / 非法 id | 重新產生 |
| JSON-LD 額外內容 | 必須 `JSON.parse` 得過，否則整段丟棄 |
| 自訂 head HTML | **後端強制寫成空字串**，任何人都無法存入任意 HTML / JS |
| 追蹤碼 ID | GA 只接受 `^(G\|UA\|AW\|GT)-[A-Za-z0-9-]{4,20}$`，Meta Pixel 只接受純數字 |
| 文件大小 | 草稿有大小上限，避免塞爆資料庫 |

輸出端再防一次：渲染時 `safeHref()` 會再檢查一次協定，編輯中的連結不會真的跳轉。

單元測試：`tests/unit/sanitize.test.ts`（含 `javascript:`、`data:text/html`、
CSS 跳脫、prototype pollution、未知型別、完全無效輸入等情境）。

## 檔案上傳

| 項目 | 規則 |
| --- | --- |
| 大小 | 單檔 8 MB |
| 型別 | **讀檔頭 magic byte** 判斷，不信任副檔名或 `Content-Type` |
| 允許 | JPEG / PNG / GIF / WebP / AVIF |
| 拒絕 | **SVG 一律拒絕**（可內嵌 `<script>`） |
| 檔名 | 完全不用使用者給的檔名；伺服器產生 `uploads/YYYY-MM/<id>.<ext>` |
| 路徑穿越 | 讀取時拒絕含 `..` 的 key |
| 回應標頭 | 明確 `Content-Type`、`X-Content-Type-Options: nosniff`、`Content-Disposition: inline`、immutable 快取 |
| CSRF | multipart 請求用表單欄位 `csrfToken` 比對 session 紀錄 |

## HTTP 安全標頭

每個回應都帶（實測輸出）：

```
Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none';
  frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob:;
  font-src 'self' data:; style-src 'self' 'unsafe-inline';
  script-src 'self' 'nonce-<每次請求重新產生>'; connect-src 'self';
  frame-src https://challenges.cloudflare.com https://www.google.com https://maps.google.com;
  worker-src 'self' blob:
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()
```

每次請求產生新的 nonce，內嵌的 JSON-LD 與 bootstrap payload 都帶著它，
`unsafe-inline` 不出現在 `script-src`。

> `style-src` 目前含 `'unsafe-inline'`：區塊樣式是逐請求動態產生的，暫時需要。
> 要收緊的話可以改成對產生的 style 區塊也上 nonce，列為後續優化。

`frame-src` 只留 Turnstile 與 Google 地圖（聯絡資訊區塊的地圖嵌入會用到）。

## 錯誤訊息

Worker 最外層有 catch：
已知的 `HttpError` 回對應狀態碼與中性訊息；其餘一律回 500「系統發生錯誤」，
詳細內容只寫進 log，不回給瀏覽器。SQL 錯誤、堆疊、路徑都不會外流。

## 操作紀錄

`audit_log` 記錄登入、登出、改密碼、存草稿、發布、還原、上傳、刪除、帳號異動等，
包含帳號、動作、對象、IP 與時間。後台「操作紀錄」頁可查（owner/admin 限定）。
自動儲存草稿用 `silent` 旗標，不會把紀錄洗版。

## 祕密管理

- 程式碼、前端 bundle、版本控制中**沒有任何** API Token、資料庫憑證或密碼。
- `.gitignore` 排除 `.dev.vars`、`.env*`。
- 正式環境的祕密用 `wrangler secret put` 存在 Cloudflare，不進 repo。
- `scripts/create-admin.mjs` 透過暫存檔（0600）傳 SQL，避免雜湊出現在 process list，用完即刪。

## HTTPS

Cloudflare 自動提供。Cookie 都帶 `Secure`，本機 `127.0.0.1` 因為瀏覽器視為安全來源所以照常運作。

## 環境隔離

development / staging / production 各自獨立的 D1 與 R2，設定在 `wrangler.jsonc`。
非 production 的 `robots.txt` 一律 `Disallow: /`。

## 已知事項

| 項目 | 說明 |
| --- | --- |
| `npm audit` 3 筆 high | 全部在 `ws`，而 `ws` 是 `miniflare` 的相依，只存在於本機 `wrangler dev`，**不會部署到正式環境**。降版 wrangler 風險更大，因此記錄而不處理 |
| `style-src 'unsafe-inline'` | 如上，動態區塊樣式所需，可後續改為 nonce |
| Turnstile | 已在 CSP 與設定中預留，金鑰尚未提供，目前未啟用 |

## 想自己驗證

```bash
npm test             # 單元測試：雜湊、清洗、樣式
npm run test:e2e     # 瀏覽器驗收：未登入擋下、登出失效、無 console 錯誤
```

CSRF 與來源檢查可以直接用 curl 重現：

```bash
# 登入取得 cookie 與 csrfToken
curl -c cj.txt -X POST http://127.0.0.1:8787/api/auth/login \
  -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:8787' \
  -d '{"username":"owner","password":"<你的密碼>"}'

# 不帶 CSRF token → 403
curl -b cj.txt -X PUT http://127.0.0.1:8787/api/admin/pages/home/draft \
  -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:8787' -d '{"doc":{}}'
```
