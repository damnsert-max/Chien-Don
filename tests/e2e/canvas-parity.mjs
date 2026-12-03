/**
 * 畫布一致性測試：後台預覽看到的，必須真的等於訪客看到的。
 *
 * 為什麼需要這個測試：
 *   正式網站的響應式是靠 @media (max-width: …) 做的，
 *   但後台畫布是「固定寬度的方框」，媒體查詢量的是瀏覽器視窗而不是方框，
 *   所以畫布改用 .cv-tablet / .cv-mobile 類別前綴重現同一套規則。
 *   這代表每一條 media query 都必須在 .cv-* 那段有對應的鏡像；
 *   少寫一條，後台預覽就會騙人 —— 老闆以為排好了，訪客看到的卻是另一個樣子。
 *
 * 做法：對同一組選擇器，分別量
 *   (a) 後台畫布在桌機／平板／手機模式下的 computed style
 *   (b) 正式網站在 1280 / 834 / 390 視窗寬度下的 computed style
 * 兩者逐項比對。
 *
 * 執行：node tests/e2e/canvas-parity.mjs [BASE_URL]
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:8787';
const USER = process.env.E2E_USER || 'e2e';
const PASS = process.env.E2E_PASS || 'E2ePass123!';

/** 會被響應式規則改動的屬性，就是最容易漏掉鏡像的地方 */
const PROBES = [
  ['.cd-header-nav', ['display']],
  ['.cd-burger', ['display', 'marginLeft']],
  ['.cd-header-actions', ['marginLeft']],
  ['.cd-header-bar', ['gap']],
  ['.cd-header-cta', ['padding', 'fontSize', 'minHeight']],
  ['.cd-h2', ['fontSize']],
  ['.cd-split', ['gridTemplateColumns', 'gap']],
  ['.cd-footer-top', ['gridTemplateColumns', 'gap', 'padding']],
  ['.cd-hero-inner', ['padding']],
  ['.cd-hero-stage', ['gridTemplateColumns']],
  ['.cd-ql', ['justifyItems', 'gridTemplateColumns', 'gap']],
  ['.cd-ql-btn', ['justifyContent', 'minHeight', 'maxWidth']],
  ['.cd-ql-label', ['whiteSpace']],
  // 不量 width 的像素值：畫布方框與瀏覽器視窗的可用寬度本來就差一點點
  // （捲軸），比 px 會假性失敗。改量真正由響應式規則決定的屬性。
  ['.cd-btn-row', ['flexWrap']],
  ['.cd-btn-row > .cd-btn', ['flexGrow', 'justifyContent']],
];

/** 在指定的根元素底下量測 PROBES，回傳 { '選擇器.屬性': 值 } */
const measure = (page, rootSel) =>
  page.evaluate(
    ({ rootSel, probes }) => {
      const root = document.querySelector(rootSel);
      if (!root) throw new Error(`找不到根元素 ${rootSel}`);
      const out = {};
      for (const [sel, props] of probes) {
        // 根元素本身也可能就是目標（例如 .cd-canvas 上沒有 .cd-site）
        const el = root.querySelector(sel);
        if (!el) {
          out[sel] = '（不存在）';
          continue;
        }
        const cs = getComputedStyle(el);
        for (const prop of props) {
          let v = cs[prop];
          // gridTemplateColumns 會被算成實際像素，寬度相同才有意義，
          // 這裡只比「有幾個欄位」，避免被 1px 的捨入差異誤判
          if (prop === 'gridTemplateColumns' && v && v !== 'none') {
            v = `${v.split(' ').length} 欄`;
          }
          out[`${sel}.${prop}`] = v;
        }
      }
      return out;
    },
    { rootSel, probes: PROBES },
  );

async function siteSide(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const r = await measure(page, '.cd-site');
  await ctx.close();
  return r;
}

async function canvasSide(browser) {
  // 畫布方框固定寬度，所以瀏覽器視窗開大一點，避免方框被捲動區裁切
  const ctx = await browser.newContext({ viewport: { width: 1800, height: 1100 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
  await page.getByPlaceholder('管理員帳號').fill(USER);
  await page.getByPlaceholder('密碼').fill(PASS);
  await page.getByRole('button', { name: '登入' }).click();
  await page.waitForSelector('text=首頁視覺化編輯器', { timeout: 20000 });
  await page.getByText('首頁視覺化編輯器').first().click();
  await page.waitForSelector('.cd-canvas', { timeout: 20000 });

  // 進預覽模式：編輯用的框線與提示會消失，等同訪客視角
  await page.getByRole('button', { name: '預覽', exact: true }).click();
  await page.waitForTimeout(600);

  const out = {};
  for (const [label, key] of [['桌機', 'desktop'], ['平板', 'tablet'], ['手機', 'mobile']]) {
    await page.getByRole('button', { name: label }).first().click();
    await page.waitForTimeout(600);
    out[key] = await measure(page, `.cd-canvas.cv-${key}`);
  }
  await ctx.close();
  return out;
}

const main = async () => {
  const browser = await chromium.launch();
  const canvas = await canvasSide(browser);
  const site = {
    desktop: await siteSide(browser, 1280),
    tablet: await siteSide(browser, 834),
    mobile: await siteSide(browser, 390),
  };
  await browser.close();

  let diffs = 0;
  console.log(`受測：${BASE}\n`);
  for (const [key, label] of [['desktop', '桌機 1280'], ['tablet', '平板 834'], ['mobile', '手機 390']]) {
    const a = canvas[key];
    const b = site[key];
    const bad = Object.keys(b).filter((k) => a[k] !== b[k]);
    console.log(`▸ ${label}  ${bad.length ? `✗ ${bad.length} 項不一致` : `✓ ${Object.keys(b).length} 項全部一致`}`);
    for (const k of bad) {
      console.log(`    ${k}`);
      console.log(`      後台畫布：${a[k]}`);
      console.log(`      正式網站：${b[k]}`);
    }
    diffs += bad.length;
  }

  console.log(
    diffs
      ? `\n不一致 ${diffs} 項：後台預覽會騙人，請把 site.css 的 media query 同步到 .cv-* 鏡像那一段。`
      : '\n後台預覽與正式網站完全一致。',
  );
  process.exit(diffs ? 1 : 0);
};

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
