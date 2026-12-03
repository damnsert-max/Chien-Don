-- ---------------------------------------------------------------------------
-- 本機開發用的示範資料（不是正式內容）
--
-- 重要原則：
--   1. 這裡所有商品的 price / compare_price / stock 全部是 NULL，
--      代表「尚未確認」。系統不會、也不允許自行填入任何數字。
--   2. 所有文字都是中括號包起來的佔位內容，例如 ［商品名稱一］，
--      一眼就能看出還沒填寫，不會被誤認成正式文案。
--   3. 首頁本身不在這裡建立 —— Worker 第一次啟動時會用
--      src/shared/defaults.ts 的 defaultHomeDoc() 自動建好首頁草稿，
--      確保程式與資料庫的預設內容永遠一致。
--
-- 執行：npm run seed:local
-- 這個檔案可以重複執行（全部使用 INSERT OR IGNORE）。
-- ---------------------------------------------------------------------------

-- ---------- 商品分類 ----------
INSERT OR IGNORE INTO product_categories (id, name, slug, sort, visible, created_at) VALUES
  ('cat_demo_1', '［分類一］', 'category-1', 10, 1, datetime('now')),
  ('cat_demo_2', '［分類二］', 'category-2', 20, 1, datetime('now')),
  ('cat_demo_3', '［分類三］', 'category-3', 30, 1, datetime('now'));

-- ---------- 商品（價格一律 NULL＝待確認） ----------
INSERT OR IGNORE INTO products
  (id, name, slug, category_id, summary, description, price, compare_price,
   unit, spec, image_id, gallery, badge, sku, stock, sort, status, created_at, updated_at)
VALUES
  ('pr_demo_1', '［商品名稱一］', 'product-1', 'cat_demo_1',
   '［商品簡介待確認］', '［商品詳細說明待確認］', NULL, NULL,
   '［單位待確認］', '［規格待確認］', NULL, '[]', '', '', NULL, 10, 'published',
   datetime('now'), datetime('now')),
  ('pr_demo_2', '［商品名稱二］', 'product-2', 'cat_demo_1',
   '［商品簡介待確認］', '［商品詳細說明待確認］', NULL, NULL,
   '［單位待確認］', '［規格待確認］', NULL, '[]', '', '', NULL, 20, 'published',
   datetime('now'), datetime('now')),
  ('pr_demo_3', '［商品名稱三］', 'product-3', 'cat_demo_2',
   '［商品簡介待確認］', '［商品詳細說明待確認］', NULL, NULL,
   '［單位待確認］', '［規格待確認］', NULL, '[]', '', '', NULL, 30, 'published',
   datetime('now'), datetime('now')),
  ('pr_demo_4', '［商品名稱四］', 'product-4', 'cat_demo_2',
   '［商品簡介待確認］', '［商品詳細說明待確認］', NULL, NULL,
   '［單位待確認］', '［規格待確認］', NULL, '[]', '', '', NULL, 40, 'published',
   datetime('now'), datetime('now')),
  ('pr_demo_5', '［商品名稱五］', 'product-5', 'cat_demo_3',
   '［商品簡介待確認］', '［商品詳細說明待確認］', NULL, NULL,
   '［單位待確認］', '［規格待確認］', NULL, '[]', '', '', NULL, 50, 'published',
   datetime('now'), datetime('now')),
  ('pr_demo_6', '［商品名稱六］', 'product-6', 'cat_demo_3',
   '［商品簡介待確認］', '［商品詳細說明待確認］', NULL, NULL,
   '［單位待確認］', '［規格待確認］', NULL, '[]', '', '', NULL, 60, 'draft',
   datetime('now'), datetime('now'));

-- ---------- 最新消息 ----------
INSERT OR IGNORE INTO news
  (id, title, slug, date, excerpt, body, image_id, status, sort, created_at, updated_at)
VALUES
  ('nw_demo_1', '［消息標題一］', 'news-1', date('now'),
   '［消息摘要待確認］', '［消息內文待確認］', NULL, 'published', 10,
   datetime('now'), datetime('now')),
  ('nw_demo_2', '［消息標題二］', 'news-2', date('now', '-7 day'),
   '［消息摘要待確認］', '［消息內文待確認］', NULL, 'published', 20,
   datetime('now'), datetime('now')),
  ('nw_demo_3', '［消息標題三］', 'news-3', date('now', '-14 day'),
   '［消息摘要待確認］', '［消息內文待確認］', NULL, 'draft', 30,
   datetime('now'), datetime('now'));
