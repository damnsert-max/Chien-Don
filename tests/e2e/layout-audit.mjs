/**
 * 版面稽核：在多個裝置寬度下量測
 *   1. 水平溢位（整頁會不會左右捲、哪個元素撐破）
 *   2. 版面位移 CLS（載入過程元素會不會「跑掉」）
 *   3. 文字重疊
 *   4. 點擊目標太小、字太小
 *   5. 圖片沒有固定長寬比（造成 reflow）
 *
 * 執行：node tests/e2e/layout-audit.mjs [BASE_URL]
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:8787';

const WIDTHS = [
  { w: 1680, name: '寬螢幕' },
  { w: 1440, name: '筆電' },
  { w: 1280, name: '桌機基準' },
  { w: 1100, name: '小筆電' },
  { w: 1024, name: '平板橫向' },
  { w: 834, name: '平板直向' },
  { w: 768, name: '小平板' },
  { w: 640, name: '斷點邊緣' },
  { w: 414, name: '大手機' },
  { w: 390, name: '手機基準' },
  { w: 360, name: '小手機' },
  { w: 320, name: '最窄手機' },
];

const audit = async (page, vw) =>
  page.evaluate((vw) => {
    const out = { overflowX: 0, offenders: [], overlaps: [], tinyTap: [], tinyText: [], noRatio: [] };

    const doc = document.documentElement;
    out.overflowX = Math.max(0, doc.scrollWidth - vw);

    const describe = (el) => {
      const b = el.getBoundingClientRect();
      const cls = typeof el.className === 'string' ? el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : '';
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}[${Math.round(b.left)}→${Math.round(b.right)}]`;
    };

    // --- 誰撐破了畫面 ---
    for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      const s = getComputedStyle(el);
      if (s.position === 'fixed') continue;
      if (b.right > vw + 1 || b.left < -1) {
        // 只記最外層的元凶，不要把所有子孫都列出來
        if (!out.offenders.some((o) => o.el.contains(el))) out.offenders.push({ el, text: describe(el) });
      }
    }
    out.offenders = out.offenders.slice(0, 8).map((o) => o.text);

    // --- 文字重疊：同層級的文字節點互相覆蓋 ---
    const textEls = [...document.querySelectorAll('h1,h2,h3,h4,p,span,a,li,time')].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 8 && b.height > 8 && el.textContent.trim() && !el.querySelector('h1,h2,h3,h4,p,span,a,li,time');
    });
    for (let i = 0; i < textEls.length; i++) {
      for (let j = i + 1; j < textEls.length; j++) {
        const a = textEls[i], b = textEls[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ox > 12 && oy > 12) {
          const pair = `${describe(a)} ✕ ${describe(b)}`;
          if (!out.overlaps.includes(pair)) out.overlaps.push(pair);
        }
      }
    }
    out.overlaps = out.overlaps.slice(0, 6);

    // --- 點擊目標與字級 ---
    for (const el of document.querySelectorAll('a,button')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height === 0) continue;
      if (b.height < 32 || b.width < 32) out.tinyTap.push(`${describe(el)} ${Math.round(b.width)}×${Math.round(b.height)}`);
    }
    out.tinyTap = [...new Set(out.tinyTap)].slice(0, 6);

    for (const el of document.querySelectorAll('p,span,li,a,time,h1,h2,h3,h4')) {
      if (!el.textContent.trim() || el.children.length) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs && fs < 12) out.tinyText.push(`${describe(el)} ${fs}px`);
    }
    out.tinyText = [...new Set(out.tinyText)].slice(0, 6);

    // --- 圖片有沒有固定比例（沒有就會在載入時把下面的內容推走）---
    for (const img of document.querySelectorAll('img')) {
      const s = getComputedStyle(img);
      const parent = img.parentElement;
      const ps = parent ? getComputedStyle(parent) : null;
      const hasRatio =
        s.aspectRatio !== 'auto' ||
        (ps && ps.aspectRatio !== 'auto') ||
        (img.getAttribute('width') && img.getAttribute('height')) ||
        (ps && ps.position === 'absolute') ||
        s.position === 'absolute';
      if (!hasRatio) out.noRatio.push(describe(img));
    }
    out.noRatio = [...new Set(out.noRatio)].slice(0, 6);

    return out;
  }, vw);

async function measureCls(browser, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const cls = await page.evaluate(() => window.__cls ?? 0);
  await ctx.close();
  return cls;
}

const main = async () => {
  const browser = await chromium.launch();
  let problems = 0;

  console.log(`受測：${BASE}\n`);
  console.log('寬度    裝置        溢位   重疊  小按鈕 小字  無比例圖');
  console.log('─'.repeat(62));

  const details = [];
  for (const { w, name } of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    // 捲到底再量一次，確保 lazy 的內容也算進去
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);

    const r = await audit(page, w);
    const bad = r.overflowX > 0 || r.overlaps.length || r.tinyTap.length || r.tinyText.length || r.noRatio.length;
    if (bad) problems++;

    console.log(
      `${String(w).padEnd(7)} ${name.padEnd(11)} ${(r.overflowX ? r.overflowX + 'px' : '—').padEnd(6)} ` +
        `${String(r.overlaps.length || '—').padEnd(5)} ${String(r.tinyTap.length || '—').padEnd(6)} ` +
        `${String(r.tinyText.length || '—').padEnd(5)} ${r.noRatio.length || '—'}`,
    );
    if (bad) details.push({ w, name, r });
    await ctx.close();
  }

  if (details.length) {
    console.log('\n' + '='.repeat(62));
    console.log('詳細');
    console.log('='.repeat(62));
    for (const { w, name, r } of details) {
      console.log(`\n▸ ${w}px（${name}）`);
      if (r.overflowX) {
        console.log(`  水平溢位 ${r.overflowX}px，元凶：`);
        r.offenders.forEach((o) => console.log(`    - ${o}`));
      }
      if (r.overlaps.length) {
        console.log('  文字重疊：');
        r.overlaps.forEach((o) => console.log(`    - ${o}`));
      }
      if (r.tinyTap.length) {
        console.log('  點擊目標過小（<32px）：');
        r.tinyTap.forEach((o) => console.log(`    - ${o}`));
      }
      if (r.tinyText.length) {
        console.log('  字太小（<12px）：');
        r.tinyText.forEach((o) => console.log(`    - ${o}`));
      }
      if (r.noRatio.length) {
        console.log('  圖片沒有固定比例（載入時會把下面內容推走）：');
        r.noRatio.forEach((o) => console.log(`    - ${o}`));
      }
    }
  }

  console.log('\n' + '='.repeat(62));
  console.log('版面位移 CLS（Google 標準：< 0.1 良好）');
  console.log('='.repeat(62));
  for (const w of [1280, 834, 390]) {
    const cls = await measureCls(browser, w);
    const verdict = cls < 0.1 ? '良好' : cls < 0.25 ? '待改善' : '差';
    console.log(`  ${String(w).padEnd(6)} CLS = ${cls.toFixed(4)}  ${verdict}`);
    if (cls >= 0.1) problems++;
  }

  await browser.close();
  console.log(`\n有問題的情境：${problems}`);
  process.exit(problems ? 1 : 0);
};

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
