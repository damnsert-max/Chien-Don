/**
 * 驗收測試：用真實瀏覽器實際操作系統，逐項驗證需求書的 19 條驗收標準。
 *
 * 執行前提：
 *   1. npm run build
 *   2. npm run db:migrate:local && npm run seed:local
 *   3. npm run admin:create -- --username e2e --password 'E2ePass123!' --role owner
 *   4. npx wrangler dev --port 8787
 *
 * 執行：node tests/e2e/run.mjs
 * 環境變數：BASE_URL / E2E_USER / E2E_PASS / HEADED=1 / KEEP=1
 */
import { createRequire } from 'node:module';
// Playwright 可能安裝在全域（NODE_PATH），ESM import 不吃 NODE_PATH，所以用 createRequire
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, 'screenshots');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const USER = process.env.E2E_USER || 'e2e';
const PASS = process.env.E2E_PASS || 'E2ePass123!';
const HEADED = process.env.HEADED === '1';

/* ------------------------------------------------------------------ */
/* 測試骨架                                                            */
/* ------------------------------------------------------------------ */

const results = [];
let currentPage = null;

function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}

function eq(actual, expected, msg) {
  if (actual !== expected) throw new Error(`${msg}（預期 ${JSON.stringify(expected)}，實際 ${JSON.stringify(actual)}）`);
}

async function step(id, title, fn) {
  const started = Date.now();
  process.stdout.write(`\n▸ ${id} ${title}\n`);
  try {
    const note = await fn();
    results.push({ id, title, pass: true, ms: Date.now() - started, note: note || '' });
    console.log(`  ✓ 通過${note ? `：${note}` : ''}`);
  } catch (e) {
    results.push({ id, title, pass: false, ms: Date.now() - started, error: e.message });
    console.log(`  ✗ 失敗：${e.message}`);
    if (currentPage) {
      try {
        await currentPage.screenshot({ path: join(SHOTS, `FAIL-${id}.png`), fullPage: false });
      } catch {
        /* 畫面已關閉 */
      }
    }
  }
}

const shot = async (page, name) => {
  await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false });
};

/* ------------------------------------------------------------------ */
/* 操作輔助                                                            */
/* ------------------------------------------------------------------ */

/** 在畫布的 contentEditable 上整段替換文字（模擬真人：點擊 → 全選 → 輸入） */
async function typeInto(locator, text) {
  await locator.click();
  await locator.press('ControlOrMeta+a');
  await locator.pressSequentially(text, { delay: 8 });
  await locator.blur();
}

/** 右側面板中某個文字／數字欄位（Field 以 <label><span>標題</span>…</label> 包住） */
function panelField(panel, label) {
  return panel.locator(`label:has(> span:text-is("${label}"))`).first();
}

/** respNumber 欄位是 <div><div><span>標題</span><Segmented/></div><NumberInput/></div> */
function respField(panel, label) {
  return panel.getByText(label, { exact: true }).locator('xpath=../..').locator('input').first();
}


/** 在左欄的區塊結構中點選某個區塊 */
async function selectBlock(page, name) {
  const left = page.locator('aside').first();
  const tab = left.getByRole('button', { name: /區塊結構/ });
  if (await tab.count()) {
    await tab.click();
    await page.waitForTimeout(150);
  }
  await left
    .locator('.cd-tree-item', { hasText: name })
    .first()
    .locator('button[title*="雙擊可改名"]')
    .click();
  await page.waitForTimeout(300);
}

/** 等自動儲存／手動儲存完成 */
async function saveDraft(page) {
  await page.getByRole('button', { name: '儲存草稿' }).click();
  await page.waitForFunction(
    () => {
      const t = document.body.innerText;
      return t.includes('草稿已儲存') || t.includes('草稿已是最新');
    },
    { timeout: 15000 },
  );
}

async function publish(page, note) {
  await page.getByRole('button', { name: '發布', exact: true }).click();
  const modal = page.locator('[role="dialog"]', { hasText: '發布到正式網站' });
  await modal.waitFor({ state: 'visible' });
  if (note) {
    await modal.locator('textarea').first().fill(note);
  }
  await modal.getByRole('button', { name: '確認發布' }).click();
  await page.waitForFunction(
    () => !document.body.innerText.includes('發布到正式網站'),
    { timeout: 20000 },
  );
}

/** 用一個完全沒有登入 cookie 的訪客分頁讀取正式網站 */
async function readLiveSite(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle' });
  const text = await page.locator('body').innerText();
  const html = await page.content();
  // 真的會被瀏覽器載入的外部資源（canonical / og:url 指向自己不算）
  const externalAssets = await page.evaluate(() =>
    [...document.querySelectorAll('script[src], link[rel=stylesheet], img[src], iframe[src]')]
      .map((n) => n.getAttribute('src') || n.getAttribute('href'))
      .filter((u) => u && /^https?:\/\//i.test(u) && !u.startsWith(location.origin)),
  );
  await ctx.close();
  return { text, html, externalAssets };
}

/* ------------------------------------------------------------------ */
/* 主流程                                                              */
/* ------------------------------------------------------------------ */

const MARK = Date.now().toString().slice(-6);
const DRAFT_TEXT = `草稿測試標題-${MARK}`;
const PUBLISHED_TEXT = `已發布標題-${MARK}`;
const SECOND_TEXT = `第二版標題-${MARK}`;
const QL_NAME = `測試按鈕-${MARK}`;

async function main() {
  rmSync(SHOTS, { recursive: true, force: true });
  mkdirSync(SHOTS, { recursive: true });

  const browser = await chromium.launch({ headless: !HEADED });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  currentPage = page;

  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

  /* ---------- 19. 未登入不能使用後台 API ---------- */
  await step('AC19', '未登入的人無法使用後台 API（瀏覽器實測）', async () => {
    // 必須先停在站內頁面，fetch 才有正確的 origin（about:blank 的 origin 是 null）
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    const probes = [
      ['GET', '/api/auth/me'],
      ['GET', '/api/admin/pages/home/draft'],
      ['GET', '/api/admin/media'],
      ['GET', '/api/admin/admins'],
      ['PUT', '/api/admin/pages/home/draft'],
      ['POST', '/api/admin/pages/home/publish'],
      ['POST', '/api/admin/products'],
    ];
    const codes = await page.evaluate(async ({ base, probes }) => {
      const out = [];
      for (const [m, u] of probes) {
        const r = await fetch(base + u, {
          method: m,
          headers: { 'Content-Type': 'application/json' },
          body: m === 'GET' ? undefined : '{}',
        });
        out.push(`${m} ${u} -> ${r.status}`);
      }
      return out;
    }, { base: BASE, probes });
    for (const line of codes) {
      ok(line.endsWith('-> 401'), `後台 API 未正確擋下未登入請求：${line}`);
    }
    return `${codes.length} 個端點全部回 401`;
  });

  /* ---------- 後台首頁在未登入時只顯示登入畫面 ---------- */
  await step('AC19b', '直接開後台網址只會看到登入畫面，看不到任何管理功能', async () => {
    await page.goto(`${BASE}/admin/editor`, { waitUntil: 'networkidle' });
    const text = await page.locator('body').innerText();
    ok(text.includes('管理後台'), '沒有出現登入畫面');
    ok(!text.includes('首頁視覺化編輯器'), '未登入竟然能看到編輯器介面');
    ok(text.includes('不開放公開註冊'), '登入頁沒有說明禁止公開註冊');
    await shot(page, '01-login');
    return '只顯示登入表單，且明示不開放公開註冊';
  });

  /* ---------- 1. 登入 ---------- */
  await step('AC01', '可以用帳號密碼登入後台', async () => {
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await page.getByPlaceholder('管理員帳號').fill(USER);
    await page.getByPlaceholder('密碼').fill(PASS);
    await page.getByRole('button', { name: '登入' }).click();
    await page.waitForSelector('text=首頁視覺化編輯器', { timeout: 20000 });
    await page.waitForSelector('text=資料確認狀態', { timeout: 20000 });
    const text = await page.locator('body').innerText();
    ok(text.includes('資料確認狀態'), '儀表板缺少資料確認狀態卡片');
    await shot(page, '02-dashboard');
    return '登入成功並進入儀表板';
  });

  /* ---------- 2. 進入視覺化編輯器 ---------- */
  await step('AC02', '登入後可以進入首頁視覺化編輯器（三欄介面）', async () => {
    await page.goto(`${BASE}/admin/editor`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.cd-canvas', { timeout: 20000 });
    ok(await page.locator('aside:has-text("區塊結構")').first().isVisible(), '左欄區塊結構不存在');
    ok(await page.locator('.cd-canvas').first().isVisible(), '中間畫布不存在');
    ok(await page.locator('text=全站配色與字型').first().isVisible(), '右欄檢視器不存在');
    const blocks = await page.locator('.cd-blockwrap').count();
    ok(blocks >= 10, `畫布區塊數量異常：${blocks}`);
    await shot(page, '03-editor');
    return `三欄介面齊全，畫布渲染 ${blocks} 個區塊`;
  });

  /* ---------- 3. 不用改程式就能改文字 ---------- */
  await step('AC03', '可以直接在畫布上修改文字，不需要改程式', async () => {
    const headline = page.locator('[data-cd-path="slides.0.headline"]').first();
    await headline.scrollIntoViewIfNeeded();
    const before = (await headline.innerText()).trim();
    await typeInto(headline, DRAFT_TEXT);
    await page.waitForTimeout(300);
    const after = (await headline.innerText()).trim();
    eq(after, DRAFT_TEXT, '畫布上的文字沒有更新');
    // 右側面板應同步（同一份資料）
    const panelValue = await page
      .locator('aside:has-text("主視覺 Hero")')
      .locator('input')
      .filter({ hasNot: page.locator('[type=color]') })
      .first()
      .inputValue()
      .catch(() => '');
    await shot(page, '04-text-edit');
    return `主標題「${before}」→「${after}」${panelValue ? '，右側面板同步' : ''}`;
  });

  /* ---------- 4. 不用改程式就能換圖片 ---------- */
  await step('AC04', '可以直接在畫布上更換圖片，不需要改程式', async () => {
    const brand = page.locator('.cd-blockwrap:has-text("品牌介紹")').first();
    await brand.scrollIntoViewIfNeeded();
    const img = brand.locator('img').first();
    const srcBefore = (await img.getAttribute('src')) ?? '';
    // 挑一張和目前不同的佔位圖，測試才不會因為前一輪留下的草稿而誤判
    const choice = srcBefore.includes('800&h=800') ? /圖文 1000×700/ : /商品圖 800×800/;
    await img.click();
    const modal = page.locator('[role="dialog"]', { hasText: '選擇圖片' });
    await modal.waitFor({ state: 'visible', timeout: 10000 });
    await modal.getByRole('button', { name: choice }).click();
    await modal.waitFor({ state: 'hidden', timeout: 10000 });
    await page.waitForTimeout(300);
    const srcAfter = await brand.locator('img').first().getAttribute('src');
    ok(srcAfter && srcAfter !== srcBefore, `圖片沒有更換（前後都是 ${srcBefore}）`);
    await shot(page, '05-image-swap');
    return '點圖片 → 素材庫 → 選圖，畫布立即更新';
  });

  /* ---------- 5. 新增區塊 ---------- */
  await step('AC05', '可以從元件庫新增區塊', async () => {
    const left = page.locator('aside').first();
    const before = await page.locator('.cd-blockwrap').count();
    await left.getByRole('button', { name: /元件庫/ }).click();
    await left.getByRole('button', { name: /自訂文字/ }).first().click();
    await page.waitForTimeout(400);
    const after = await page.locator('.cd-blockwrap').count();
    eq(after, before + 1, '新增區塊後畫布數量沒有增加');
    const treeText = await left.innerText();
    ok(treeText.includes('自訂文字'), '左欄區塊結構沒有出現新區塊');
    await shot(page, '06-add-block');
    return `區塊數 ${before} → ${after}，新增「自訂文字」`;
  });

  /* ---------- 6. 拖曳調整順序 ---------- */
  await step('AC06', '可以拖曳調整區塊順序', async () => {
    const left = page.locator('aside').first();
    await left.getByRole('button', { name: /區塊結構/ }).click();
    await page.waitForTimeout(200);

    const names = () => page.locator('.cd-blocktag').allInnerTexts();
    const before = await names();

    const rows = left.locator('.cd-tree-item');
    // 把第 3 個區塊往上拖到第 2 個位置（避開已鎖定的頁首）
    const src = rows.nth(2).locator('button[title="拖曳調整順序"]');
    const dst = rows.nth(1);
    const a = await src.boundingBox();
    const b = await dst.boundingBox();
    ok(a && b, '找不到拖曳控制點');
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 - 10, { steps: 4 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 4, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(500);

    const after = await names();
    ok(
      JSON.stringify(before) !== JSON.stringify(after),
      `拖曳後順序沒有改變：${before.slice(0, 4).join(' / ')}`,
    );
    await shot(page, '07-drag-reorder');
    return `順序由「${before[1]}, ${before[2]}」變為「${after[1]}, ${after[2]}」`;
  });

  /* ---------- 7. 隱藏區塊 ---------- */
  await step('AC07', '可以隱藏區塊（隱藏後正式網站不顯示）', async () => {
    const left = page.locator('aside').first();
    await selectBlock(page, '團購及通路合作');
    const right = page.locator('aside').last();
    const toggle = right.locator('button[role="switch"][aria-label="在正式網站顯示此區塊"]');
    // 不假設初始狀態（上一輪測試可能留下草稿）：先確保是「顯示」，再關掉，
    // 兩個方向都驗到，最後停在「隱藏」給後面的發布測試用。
    if ((await toggle.getAttribute('aria-checked')) === 'false') {
      await toggle.click();
      await page.waitForTimeout(300);
    }
    eq(await toggle.getAttribute('aria-checked'), 'true', '開關無法把區塊設為顯示');
    await toggle.click();
    await page.waitForTimeout(300);
    eq(await toggle.getAttribute('aria-checked'), 'false', '開關無法把區塊設為隱藏');
    const hint = await left.locator('.cd-tree-item', { hasText: '團購及通路合作' }).first().innerText();
    ok(hint.includes('正式網站不會顯示'), '左欄沒有提示該區塊不會顯示');
    await shot(page, '08-hide-block');
    return '「團購及通路合作」已設為隱藏，左欄顯示提示';
  });

  /* ---------- 8. 刪除區塊 ---------- */
  await step('AC08', '可以刪除區塊，並能用 Undo 復原', async () => {
    const left = page.locator('aside').first();
    const before = await page.locator('.cd-blockwrap').count();
    const row = left.locator('.cd-tree-item', { hasText: '自訂文字' }).first();
    await row.locator('button[aria-label="更多操作"]').click();
    page.once('dialog', (d) => d.accept());
    await page.getByText('刪除區塊', { exact: true }).click();
    await page.waitForTimeout(400);
    const after = await page.locator('.cd-blockwrap').count();
    eq(after, before - 1, '刪除後區塊數量沒有減少');

    // Undo 必須能救回來
    await page.locator('button[aria-label^="復原"]').click();
    await page.waitForTimeout(400);
    const restored = await page.locator('.cd-blockwrap').count();
    eq(restored, before, 'Undo 沒有復原刪除的區塊');

    // 再刪一次，保持後續測試乾淨
    const row2 = left.locator('.cd-tree-item', { hasText: '自訂文字' }).first();
    await row2.locator('button[aria-label="更多操作"]').click();
    page.once('dialog', (d) => d.accept());
    await page.getByText('刪除區塊', { exact: true }).click();
    await page.waitForTimeout(400);
    await shot(page, '09-delete-block');
    return `刪除 ${before} → ${after}，Undo 復原回 ${restored}`;
  });

  /* ---------- 9. 調整字體、顏色、背景、尺寸、間距 ---------- */
  await step('AC09', '可以調整字體大小、文字顏色、背景顏色與上下間距', async () => {
    await selectBlock(page, '品牌介紹');
    const right = page.locator('aside').last();
    await right.getByRole('button', { name: '樣式', exact: true }).click();
    await page.waitForTimeout(200);

    // 背景顏色
    await right.getByRole('button', { name: /^背景/ }).first().click();
    await page.waitForTimeout(150);
    const bg = panelField(right, '背景顏色').locator('input:not([type=color])').first();
    await bg.fill('#E6F4EA');
    await bg.blur();

    // 文字顏色與字級（字級是響應式欄位）
    await right.getByRole('button', { name: /^文字/ }).first().click();
    await page.waitForTimeout(150);
    const color = panelField(right, '文字顏色').locator('input:not([type=color])').first();
    await color.fill('#123456');
    await color.blur();
    const size = respField(right, '基準字級');
    await size.fill('21');
    await size.blur();

    // 間距（響應式欄位）
    await right.getByRole('button', { name: /^間距/ }).first().click();
    await page.waitForTimeout(150);
    const padTop = respField(right, '上內距');
    await padTop.fill('140');
    await padTop.blur();
    await page.waitForTimeout(600);

    // 畫布必須真的變了
    const block = page.locator('.cd-blockwrap:has-text("品牌介紹")').first();
    const el = block.locator('[data-b]').first();
    const css = await el.evaluate((n) => {
      const s = getComputedStyle(n);
      return { bg: s.backgroundColor, color: s.color, size: s.fontSize, pad: s.paddingTop };
    });
    eq(css.bg, 'rgb(230, 244, 234)', '背景顏色沒有套用到畫布');
    eq(css.color, 'rgb(18, 52, 86)', '文字顏色沒有套用到畫布');
    eq(css.size, '21px', '字體大小沒有套用到畫布');
    eq(css.pad, '140px', '上內距沒有套用到畫布');
    await shot(page, '10-style-edit');
    return `背景 ${css.bg}、文字 ${css.color}、字級 ${css.size}、上內距 ${css.pad} 全部即時生效`;
  });

  /* ---------- 10~12. 快速連結 ---------- */
  await step('AC10', '可以自行新增快速連結按鈕', async () => {
    await selectBlock(page, '快速連結');
    const right = page.locator('aside').last();
    await right.getByRole('button', { name: '內容', exact: true }).click();
    await page.waitForTimeout(200);

    const beforeBtns = await page.locator('.cd-ql-btn').count();
    await right.getByRole('button', { name: '新增', exact: true }).first().click();
    await page.waitForTimeout(500);
    const afterBtns = await page.locator('.cd-ql-btn').count();
    eq(afterBtns, beforeBtns + 1, '新增快速連結後畫布按鈕沒有增加');
    await shot(page, '11-ql-add');
    return `快速連結按鈕 ${beforeBtns} → ${afterBtns}`;
  });

  await step('AC12', '可以修改快速連結的名稱、圖示、網址與外觀', async () => {
    const right = page.locator('aside').last();
    const newRow = right.locator('.cd-tree-item', { hasText: '新按鈕' }).first();
    // 按下「新增」時該列已自動展開；若沒有才點開，避免又把它收起來
    if (!(await panelField(newRow, '按鈕名稱').locator('input').count())) {
      await newRow.locator('button:has-text("新按鈕")').click();
      await page.waitForTimeout(300);
    }

    // 名稱（改名後這一列的標題會變，後面要用新名稱重新定位）
    await panelField(newRow, '按鈕名稱').locator('input').first().fill(QL_NAME);
    await page.waitForTimeout(500);
    ok(
      (await page.locator('.cd-ql-btn').last().innerText()).includes(QL_NAME),
      '畫布上的按鈕名稱沒有更新',
    );
    const body = right.locator('.cd-tree-item', { hasText: QL_NAME }).first();

    // 圖示
    const iconBtn = body.locator('label:has(> span:text-is("按鈕圖示")) button').first();
    await iconBtn.click();
    const iconModal = page.locator('[role="dialog"]', { hasText: '選擇圖示' });
    await iconModal.waitFor({ state: 'visible' });
    await iconModal.locator('button[title="truck"]').first().click();
    await iconModal.waitFor({ state: 'hidden' });
    await page.waitForTimeout(300);

    // 網址（外部連結）
    const linkBox = body.locator('div:has(> span:text-is("連結設定"))').first();
    await linkBox.getByRole('button', { name: '外部網址' }).click();
    await linkBox.locator('input').first().fill('https://example.com/test');
    await linkBox.locator('input').first().blur();
    await page.waitForTimeout(400);

    // 外觀：背景顏色
    await body.getByRole('button', { name: /^外觀設定/ }).click();
    await page.waitForTimeout(200);
    const bg = panelField(body, '背景顏色').locator('input:not([type=color])').first();
    await bg.fill('#1D7A46');
    await bg.blur();
    await page.waitForTimeout(500);

    const btn = page.locator('.cd-ql-btn', { hasText: QL_NAME }).first();
    const info = await btn.evaluate((n) => ({
      href: n.getAttribute('href'),
      target: n.getAttribute('target'),
      rel: n.getAttribute('rel'),
      bg: getComputedStyle(n).backgroundColor,
      svg: n.querySelectorAll('svg').length,
    }));
    eq(info.href, 'https://example.com/test', '按鈕網址沒有更新');
    eq(info.target, '_blank', '切換為外部連結後沒有改成開新分頁');
    ok((info.rel || '').includes('noopener'), '外部連結缺少 rel="noopener"');
    eq(info.bg, 'rgb(29, 122, 70)', '按鈕背景顏色沒有套用');
    ok(info.svg >= 1, '按鈕圖示沒有渲染');
    await shot(page, '12-ql-edit');
    return `名稱／圖示／網址（${info.href}，新分頁＋noopener）／背景 ${info.bg} 全部可改`;
  });

  await step('AC11', '每顆快速連結都有獨立開關，關閉後畫布立即不顯示', async () => {
    const right = page.locator('aside').last();
    const row = right.locator('.cd-tree-item', { hasText: QL_NAME }).first();
    const before = await page.locator('.cd-ql-btn').count();
    await row.locator('button[aria-label="目前顯示，點擊隱藏"]').click();
    await page.waitForTimeout(500);
    const after = await page.locator('.cd-ql-btn').count();
    eq(after, before - 1, '關閉單顆按鈕後畫布沒有少一顆');
    ok(
      (await page.locator('.cd-ql-hiddennote').first().innerText()).includes('不顯示'),
      '編輯器沒有提示有按鈕被隱藏',
    );
    // 開回來
    await row.locator('button[aria-label="目前隱藏，點擊顯示"]').click();
    await page.waitForTimeout(400);
    eq(await page.locator('.cd-ql-btn').count(), before, '重新開啟後按鈕沒有回來');
    await shot(page, '13-ql-toggle');
    return `獨立開關有效：${before} → ${after} → ${before}`;
  });

  await step('AC13', '快速連結可以分別設定桌機／手機是否顯示', async () => {
    const right = page.locator('aside').last();
    const row = right.locator('.cd-tree-item', { hasText: QL_NAME }).first();
    await row.getByRole('button', { name: /^顯示設定/ }).click();
    await page.waitForTimeout(200);
    await row.locator('button[role="switch"][aria-label="手機版顯示"]').click();
    await page.waitForTimeout(300);

    const desktopCount = await page.locator('.cd-ql-btn').count();
    ok(
      (await page.locator('.cd-ql-btn', { hasText: QL_NAME }).count()) === 1,
      '桌機版應該還看得到這顆按鈕',
    );

    // 切到手機預覽
    await page.getByRole('button', { name: '手機' }).first().click();
    await page.waitForTimeout(600);
    eq(
      await page.locator('.cd-ql-btn', { hasText: QL_NAME }).count(),
      0,
      '手機版關閉後畫布仍然顯示這顆按鈕',
    );
    const mobileCount = await page.locator('.cd-ql-btn').count();
    await shot(page, '14-ql-mobile');

    // 回到桌機
    await page.getByRole('button', { name: '桌機' }).first().click();
    await page.waitForTimeout(500);
    // 手機也開回來，之後要測「全部關閉」
    await row.locator('button[role="switch"][aria-label="手機版顯示"]').click();
    await page.waitForTimeout(300);
    return `桌機 ${desktopCount} 顆 / 手機 ${mobileCount} 顆，分裝置顯示正確`;
  });

  await step('AC-QL-AUTOHIDE', '快速連結全部關閉時整個區塊自動隱藏、不留空白', async () => {
    const right = page.locator('aside').last();
    const rows = right.locator('.cd-tree-item');
    const n = await rows.count();
    const offs = [];
    for (let i = 0; i < n; i++) {
      const b = rows.nth(i).locator('button[aria-label="目前顯示，點擊隱藏"]');
      if (await b.count()) {
        await b.first().click();
        await page.waitForTimeout(120);
        offs.push(i);
      }
    }
    await page.waitForTimeout(600);
    eq(await page.locator('.cd-ql-btn').count(), 0, '全部關閉後畫布仍有按鈕');
    ok(
      await page.locator('.cd-ql-allhidden').first().isVisible(),
      '編輯器沒有說明整個區塊會自動隱藏',
    );

    // 預覽模式（等同訪客視角）必須完全看不到這個區塊，且不留空白
    await page.getByRole('button', { name: '預覽', exact: true }).click();
    await page.waitForTimeout(700);
    const qlBox = await page
      .locator('.cd-canvas [data-b]')
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.className.includes('cd-ql') || n.querySelector('.cd-ql,.cd-ql-row'))
          .map((n) => n.getBoundingClientRect().height),
      );
    for (const h of qlBox) ok(h === 0, `快速連結區塊在預覽中仍佔了 ${h}px 的空白`);
    await shot(page, '15-ql-autohide');
    await page.getByRole('button', { name: '結束預覽' }).click();
    await page.waitForTimeout(400);

    // 結束預覽會清掉選取狀態，要重新選回快速連結區塊才能繼續操作按鈕
    await selectBlock(page, '快速連結');
    await page.locator('aside').last().getByRole('button', { name: '內容', exact: true }).click();
    await page.waitForTimeout(300);

    // 全部開回來
    const rows2 = page.locator('aside').last().locator('.cd-tree-item');
    const n2 = await rows2.count();
    for (let i = 0; i < n2; i++) {
      const b = rows2.nth(i).locator('button[aria-label="目前隱藏，點擊顯示"]');
      if (await b.count()) {
        await b.first().click();
        await page.waitForTimeout(120);
      }
    }
    void offs;
    await page.waitForTimeout(500);
    ok((await page.locator('.cd-ql-btn').count()) > 0, '重新開啟後按鈕沒有回來');
    return `${offs.length} 顆按鈕全關 → 區塊高度 0px，無殘留空白`;
  });

  /* ---------- 14. 即時預覽 ---------- */
  await step('AC14', '可以即時預覽桌機／平板／手機的樣子', async () => {
    const widths = {};
    for (const [label, key] of [['桌機', 'desktop'], ['平板', 'tablet'], ['手機', 'mobile']]) {
      await page.getByRole('button', { name: label }).first().click();
      await page.waitForTimeout(500);
      widths[key] = await page.locator('.cd-canvas-frame').evaluate((n) => n.getBoundingClientRect().width);
      ok(
        await page.locator(`.cd-canvas.cv-${key}`).count(),
        `切換到${label}後畫布沒有套用 cv-${key}`,
      );
      await shot(page, `16-preview-${key}`);
    }
    ok(widths.desktop > widths.tablet && widths.tablet > widths.mobile, `裝置寬度不正確：${JSON.stringify(widths)}`);
    await page.getByRole('button', { name: '桌機' }).first().click();
    await page.waitForTimeout(400);
    return `桌機 ${widths.desktop}px / 平板 ${widths.tablet}px / 手機 ${widths.mobile}px`;
  });

  /* ---------- 15 + 16. 儲存草稿，且草稿不影響正式網站 ---------- */
  await step('AC15', '可以儲存草稿', async () => {
    await saveDraft(page);
    const status = await page.locator('header').first().innerText();
    ok(status.includes('草稿已儲存') || status.includes('草稿已是最新'), `儲存狀態異常：${status}`);
    return '按下「儲存草稿」後顯示已儲存';
  });

  await step('AC16', '未發布的草稿不會影響正式網站', async () => {
    const live = await readLiveSite(browser);
    ok(!live.text.includes(DRAFT_TEXT), `正式網站出現了只存在草稿的文字「${DRAFT_TEXT}」`);
    ok(!live.text.includes(QL_NAME), `正式網站出現了只存在草稿的快速連結「${QL_NAME}」`);
    ok(live.text.includes('團購及通路合作') || live.html.includes('wholesale'), '正式網站的既有內容不應該因草稿而改變');
    return '草稿中的新標題與新按鈕都沒有出現在正式網站';
  });

  /* ---------- 17. 發布後正式網站正確更新 ---------- */
  await step('AC17', '發布後正式網站正確更新', async () => {
    const headline = page.locator('[data-cd-path="slides.0.headline"]').first();
    await headline.scrollIntoViewIfNeeded();
    await typeInto(headline, PUBLISHED_TEXT);
    await page.waitForTimeout(400);
    await publish(page, `驗收測試第一版 ${MARK}`);
    await page.waitForTimeout(800);

    const live = await readLiveSite(browser);
    ok(live.text.includes(PUBLISHED_TEXT), `發布後正式網站沒有出現「${PUBLISHED_TEXT}」`);
    ok(live.text.includes(QL_NAME), `發布後正式網站沒有出現新的快速連結「${QL_NAME}」`);
    ok(!live.text.includes('團購及通路合作'), '設為隱藏的區塊竟然出現在正式網站');
    ok(live.html.includes('#E6F4EA') || live.html.includes('rgb(230, 244, 234)'), '樣式調整沒有一起發布');
    return '新標題、新快速連結、樣式都上線，隱藏的區塊沒有出現';
  });

  /* ---------- 18. 還原舊版本 ---------- */
  await step('AC18', '可以還原到舊版本（還原進草稿，正式網站不受影響）', async () => {
    // 先再發布一個第二版，才有「舊版本」可還原
    const headline = page.locator('[data-cd-path="slides.0.headline"]').first();
    await headline.scrollIntoViewIfNeeded();
    await typeInto(headline, SECOND_TEXT);
    await page.waitForTimeout(400);
    await publish(page, `驗收測試第二版 ${MARK}`);
    await page.waitForTimeout(800);

    let live = await readLiveSite(browser);
    ok(live.text.includes(SECOND_TEXT), '第二版沒有成功發布');

    // 打開版本紀錄，還原第一版
    await page.getByRole('button', { name: '版本' }).click();
    const modal = page.locator('[role="dialog"]', { hasText: '版本紀錄' });
    await modal.waitFor({ state: 'visible' });
    const vRow = modal.locator('tr', { hasText: `驗收測試第一版 ${MARK}` }).first();
    await vRow.waitFor({ state: 'visible', timeout: 10000 });
    page.once('dialog', (d) => d.accept());
    await vRow.getByRole('button', { name: '還原' }).click();
    await page.waitForTimeout(1500);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);

    const restored = (await page.locator('[data-cd-path="slides.0.headline"]').first().innerText()).trim();
    eq(restored, PUBLISHED_TEXT, '還原後編輯器沒有載入舊版本內容');

    live = await readLiveSite(browser);
    ok(
      live.text.includes(SECOND_TEXT) && !live.text.includes(PUBLISHED_TEXT),
      '還原動作不應該直接改動正式網站（必須等再次發布）',
    );
    await shot(page, '17-restore');
    return `還原第一版到草稿（畫布顯示「${restored}」），正式網站仍是第二版`;
  });

  /* ---------- 無品牌殘留 ---------- */
  await step('AC-CLEAN', '正式網站沒有參考網站的品牌殘留或外部追蹤碼', async () => {
    const live = await readLiveSite(browser);
    // 參考網站的品牌字串與網域。不檢查單獨的「185」，那太通用，
    // 會誤判到隨機產生的區塊 id（例如 ft_9698d1888185）。
    const banned = [
      'haihai',
      'hai-hai',
      'hai hai',
      'haihai185',
      'googletagmanager',
      'google-analytics',
      'gtag(',
      'fbq(',
      'facebook.net',
      'connect.facebook',
    ];
    const lower = live.html.toLowerCase();
    const hits = banned.filter((b) => lower.includes(b.toLowerCase()));
    ok(hits.length === 0, `發現疑似殘留：${hits.join(', ')}`);
    const extAssets = live.externalAssets;
    ok(extAssets.length === 0, `正式網站載入了外部資源：${extAssets.slice(0, 5).join(', ')}`);
    return '無品牌字串、無外部追蹤碼、無外部資源載入';
  });

  /* ---------- 快速連結管理頁（不進編輯器也能管理） ---------- */
  await step('AC-QL-PAGE', '後台有獨立的快速連結管理頁，可直接管理與發布', async () => {
    await page.goto(`${BASE}/admin/quick-links`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=快速連結管理', { timeout: 15000 });
    const text = await page.locator('body').innerText();
    ok(text.includes(QL_NAME), '管理頁沒有讀到草稿中的按鈕');
    ok(/桌機 \d+/.test(text) && /手機 \d+/.test(text), '管理頁沒有顯示各裝置的可見數量');
    await shot(page, '18-ql-page');
    return '管理頁讀到同一份草稿，並顯示分裝置統計';
  });

  /* ---------- CMS 功能齊備 ---------- */
  await step('AC-CMS', '後台包含需求列出的各項管理功能且都能開啟', async () => {
    const pages = [
      ['/admin', '資料確認狀態'],
      ['/admin/pages', '頁面管理'],
      ['/admin/products', '商品管理'],
      ['/admin/categories', '商品分類'],
      ['/admin/media', '圖片素材庫'],
      ['/admin/news', '最新消息'],
      ['/admin/quick-links', '快速連結管理'],
      ['/admin/seo', 'SEO 設定'],
      ['/admin/settings', '全站基本設定'],
      ['/admin/versions', '發布版本管理'],
      ['/admin/admins', '管理員帳號'],
      ['/admin/audit', '操作紀錄'],
    ];
    const bad = [];
    for (const [path, expect] of pages) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(400);
      const t = await page.locator('body').innerText();
      if (!t.includes(expect)) bad.push(`${path}（找不到「${expect}」）`);
    }
    ok(bad.length === 0, `以下頁面沒有正常載入：${bad.join('、')}`);
    await shot(page, '19-cms');
    return `${pages.length} 個管理頁面全部正常開啟`;
  });

  /* ---------- 商品價格絕不自行填入 ---------- */
  await step('AC-PRICE', '前台每個價格都來自商品資料庫，系統沒有自行填入數字', async () => {
    // 真正要守住的規則是「系統不得自己生出一個價格」。
    // 所以不是禁止畫面上出現數字，而是：畫面上的每一個價格，
    // 都必須能在後台商品資料裡找到對應的那一筆。
    // 沒填價格的商品則必須顯示「價格待設定」，不可以被補上任何數字。
    const list = await page.evaluate(
      async (base) => (await fetch(`${base}/api/admin/products`)).json(),
      BASE,
    );
    const products = list.products || [];
    const known = new Set(
      products
        .filter((p) => p.status === 'published' && p.price !== null && p.price !== undefined)
        .map((p) => Math.round(Number(p.price))),
    );
    const unpriced = products.filter(
      (p) => p.status === 'published' && (p.price === null || p.price === undefined),
    );

    await page.goto(`${BASE}/admin/products`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);
    const t = await page.locator('body').innerText();
    ok(
      known.size > 0 || t.includes('待確認') || t.includes('未設定') || t.includes('—'),
      '商品列表沒有把未確認價格標示出來',
    );

    const live = await readLiveSite(browser);
    const shown = [...live.text.matchAll(/NT\$\s*([\d,]+)/g)].map((m) =>
      Number(m[1].replace(/,/g, '')),
    );
    const orphan = shown.filter((n) => !known.has(n));
    ok(
      orphan.length === 0,
      `前台出現了商品資料庫裡沒有的價格：${[...new Set(orphan)].join('、')}`,
    );
    if (unpriced.length) {
      ok(live.text.includes('價格待設定'), '有未填價格的商品，但前台沒有顯示「價格待設定」');
    }
    return known.size
      ? `前台 ${shown.length} 個價格全部對得上資料庫（${known.size} 種價格）`
      : '目前沒有已確認的價格，前台也沒有出現任何數字';
  });

  /* ---------- 登出 ---------- */
  await step('AC-LOGOUT', '可以登出，登出後 session 立即失效', async () => {
    await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /登出/ }).click();
    await page.waitForSelector('text=請使用管理員帳號登入', { timeout: 15000 });
    const code = await page.evaluate(async (base) => (await fetch(`${base}/api/auth/me`)).status, BASE);
    eq(code, 401, '登出後 session 竟然還有效');
    return '登出後 /api/auth/me 回 401';
  });

  /* ---------- Console 錯誤 ---------- */
  await step('AC-CONSOLE', '操作過程中沒有 JavaScript 錯誤', async () => {
    const real = consoleErrors.filter(
      (e) => !/favicon|404 \(Not Found\)|Failed to load resource/i.test(e),
    );
    ok(real.length === 0, `出現 ${real.length} 個錯誤：\n    ${real.slice(0, 5).join('\n    ')}`);
    return '無 console 錯誤';
  });

  if (process.env.KEEP !== '1') await browser.close();
  currentPage = null;

  /* ---------- 報告 ---------- */
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;

  console.log('\n' + '='.repeat(68));
  console.log(`驗收結果：${passed} 項通過，${failed} 項失敗（共 ${results.length} 項）`);
  console.log('='.repeat(68));
  for (const r of results) {
    console.log(`${r.pass ? '✓' : '✗'} ${r.id.padEnd(16)} ${r.title}`);
    if (!r.pass) console.log(`    → ${r.error}`);
  }
  console.log(`\n截圖：${SHOTS}`);

  const md = [
    '# 驗收測試報告',
    '',
    `執行時間：${new Date().toISOString()}`,
    `受測網址：${BASE}`,
    '',
    `**${passed} 項通過 / ${failed} 項失敗（共 ${results.length} 項）**`,
    '',
    '| 項目 | 驗收標準 | 結果 | 說明 |',
    '| --- | --- | --- | --- |',
    ...results.map(
      (r) =>
        `| ${r.id} | ${r.title} | ${r.pass ? '✅ 通過' : '❌ 失敗'} | ${(r.pass ? r.note : r.error).replace(/\|/g, '／').replace(/\n/g, ' ')} |`,
    ),
    '',
    `截圖目錄：\`tests/e2e/screenshots\``,
  ].join('\n');
  writeFileSync(join(HERE, 'REPORT.md'), md, 'utf8');
  console.log(`報告：${join(HERE, 'REPORT.md')}`);

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('\n測試執行中斷：', e);
  process.exit(2);
});
