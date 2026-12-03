-- ===================================================================
-- 簡水餃官網 — 初始資料庫結構 (Cloudflare D1 / SQLite)
--
-- 設計原則：
--  * 價格、成本等商業數字一律可為 NULL，表示「尚未確認」，
--    系統絕不自動填入推測值。
--  * 預留電商擴充（商品、分類、庫存、SKU），但本階段不建立訂單流程，
--    避免首頁編輯器與訂單系統耦合。
-- ===================================================================

-- ---------- 管理員與登入安全 ----------
CREATE TABLE IF NOT EXISTS admins (
  id                   TEXT PRIMARY KEY,
  username             TEXT NOT NULL UNIQUE,
  email                TEXT NOT NULL DEFAULT '',
  -- 格式：pbkdf2$<iterations>$<salt_b64>$<hash_b64>
  password_hash        TEXT NOT NULL,
  role                 TEXT NOT NULL DEFAULT 'admin'   CHECK (role IN ('owner','admin','editor')),
  status               TEXT NOT NULL DEFAULT 'active'  CHECK (status IN ('active','disabled')),
  must_change_password INTEGER NOT NULL DEFAULT 0,
  last_login_at        TEXT,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  -- 主鍵存的是 session token 的 SHA-256，資料庫被讀取也無法反推 token
  id            TEXT PRIMARY KEY,
  admin_id      TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  csrf_hash     TEXT NOT NULL,
  ip            TEXT NOT NULL DEFAULT '',
  user_agent    TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  last_seen_at  TEXT NOT NULL,
  expires_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_admin ON sessions(admin_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  bucket     TEXT NOT NULL,          -- 限制單位：使用者名稱 或 IP
  username   TEXT NOT NULL DEFAULT '',
  ip         TEXT NOT NULL DEFAULT '',
  success    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_bucket ON login_attempts(bucket, created_at);

-- 忘記密碼：先建好安全的擴充介面，寄信服務接上後即可啟用
CREATE TABLE IF NOT EXISTS password_resets (
  id         TEXT PRIMARY KEY,
  admin_id   TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_resets_admin ON password_resets(admin_id);

-- ---------- 頁面與版本 ----------
CREATE TABLE IF NOT EXISTS pages (
  id                   TEXT PRIMARY KEY,
  slug                 TEXT NOT NULL UNIQUE,
  title                TEXT NOT NULL,
  kind                 TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('home','page')),
  -- 草稿：編輯器自動儲存的內容，絕不影響正式網站
  draft_doc            TEXT,
  -- 正式發布版本：前台唯一讀取的來源
  published_doc        TEXT,
  draft_updated_at     TEXT,
  published_at         TEXT,
  published_version_id TEXT,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS page_versions (
  id             TEXT PRIMARY KEY,
  page_id        TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  label          TEXT NOT NULL DEFAULT '',
  kind           TEXT NOT NULL DEFAULT 'publish' CHECK (kind IN ('publish','snapshot','restore')),
  doc            TEXT NOT NULL,
  note           TEXT NOT NULL DEFAULT '',
  created_by     TEXT REFERENCES admins(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_versions_page ON page_versions(page_id, created_at DESC);

-- ---------- 圖片素材 ----------
CREATE TABLE IF NOT EXISTS media (
  id         TEXT PRIMARY KEY,
  r2_key     TEXT NOT NULL UNIQUE,
  filename   TEXT NOT NULL,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  width      INTEGER,
  height     INTEGER,
  alt        TEXT NOT NULL DEFAULT '',
  category   TEXT NOT NULL DEFAULT '未分類',
  focal_x    REAL NOT NULL DEFAULT 0.5,
  focal_y    REAL NOT NULL DEFAULT 0.5,
  created_by TEXT REFERENCES admins(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_created ON media(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_category ON media(category);

-- ---------- 商品（前台不得寫死，一律由此產生） ----------
CREATE TABLE IF NOT EXISTS product_categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  slug       TEXT NOT NULL UNIQUE,
  sort       INTEGER NOT NULL DEFAULT 0,
  visible    INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  slug          TEXT NOT NULL UNIQUE,
  category_id   TEXT REFERENCES product_categories(id) ON DELETE SET NULL,
  summary       TEXT NOT NULL DEFAULT '',
  description   TEXT NOT NULL DEFAULT '',
  -- NULL = 價格尚未確認。系統不會自行填入任何數字。
  price         INTEGER,
  compare_price INTEGER,
  unit          TEXT NOT NULL DEFAULT '',
  spec          TEXT NOT NULL DEFAULT '',
  image_id      TEXT REFERENCES media(id) ON DELETE SET NULL,
  gallery       TEXT NOT NULL DEFAULT '[]',
  badge         TEXT NOT NULL DEFAULT '',
  sku           TEXT NOT NULL DEFAULT '',
  stock         INTEGER,
  sort          INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_products_status ON products(status, sort);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);

-- ---------- 最新消息 ----------
CREATE TABLE IF NOT EXISTS news (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  slug       TEXT NOT NULL UNIQUE,
  date       TEXT NOT NULL DEFAULT '',
  excerpt    TEXT NOT NULL DEFAULT '',
  body       TEXT NOT NULL DEFAULT '',
  image_id   TEXT REFERENCES media(id) ON DELETE SET NULL,
  status     TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  sort       INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_news_status ON news(status, date DESC);

-- ---------- 全站設定（key / value JSON） ----------
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- ---------- 操作紀錄 ----------
CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id   TEXT REFERENCES admins(id) ON DELETE SET NULL,
  username   TEXT NOT NULL DEFAULT '',
  action     TEXT NOT NULL,
  target     TEXT NOT NULL DEFAULT '',
  detail     TEXT NOT NULL DEFAULT '',
  ip         TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log(created_at DESC);
