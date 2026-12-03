/**
 * 版面抗壓測試：把後台可能輸入的「極端但合理」內容塞進去，確認版面不會跑掉。
 *
 * 網站是 CMS，內容會被老闆改成任何樣子。版面必須在下列情況都不破：
 *   - 很長的標題 / 很長的按鈕名稱 / 沒有空格的長網址
 *   - 快速連結放到上限 24 顆
 *   - 商品名稱很長、沒有圖片
 *   - 導覽列項目很多
 *
 * 做法：攔截首頁回應，改掉內嵌的 bootstrap 資料再送回瀏覽器，
 * 不需要真的寫進資料庫，也不會污染正式內容。
 *
 * 執行：node tests/e2e/layout-stress.mjs [BASE_URL]
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:8787';
const WIDTHS = [1280, 834, 390, 320];

const LONG_ZH =
  '手工現包冷凍水餃超大份量家庭號組合包限時優惠加購專區歡迎團購與通路合作洽詢詳情請來電';
const LONG_URL = 'https://example.com/a-very-long-path-without-any-spaces-at-all/that-keeps-going/forever';

/** 把 bootstrap payload 改成壓力測試版本 */
function stress(payload) {
  const doc = payload.page;
  for (const b of doc.blocks) {
    if (b.type === 'hero') {
      for (const s of b.props.slides) {
        s.headline = LONG_ZH;
        s.subheadline = LONG_ZH + LONG_ZH;
        s.button.label = '立即前往線上訂購頁面了解更多';
      }
    }
    if (b.type === 'header') {
      b.props.logoText = '簡水餃手工現包冷凍食品';
      b.props.cta.label = '立即線上訂購冷凍宅配';
      b.props.announcement.text = LONG_ZH;
      // 導覽項目加倍
      b.props.items = [...b.props.items, ...b.props.items.map((n, i) => ({ ...n, id: n.id + '_x' + i }))];
    }
    if (b.type === 'quickLinks') {
      const base = b.props.buttons[0];
      b.props.buttons = Array.from({ length: 24 }, (_, i) => ({
        ...base,
        id: 'ql_stress_' + i,
        label: i % 3 === 0 ? '非常長的快速連結按鈕名稱測試' : i % 3 === 1 ? '短' : '中等長度名稱',
        href: i % 4 === 0 ? LONG_URL : base.href,
      }));
      b.props.title = LONG_ZH;
    }
    if (b.type === 'products') {
      b.props.source = 'manual';
      b.props.items = b.props.items.map((it, i) => ({
        ...it,
        title: i % 2 ? LONG_ZH : it.title,
        subtitle: LONG_URL,
        image: null,
      }));
    }
    if (b.type === 'contact') {
      b.props.rows = b.props.rows.map((r) => ({ ...r, value: LONG_URL }));
    }
    if (b.type === 'footer') {
      b.props.description = LONG_ZH + LONG_ZH;
      b.props.bottomText = LONG_ZH;
    }
    if (b.type === 'brandIntro' || b.type === 'imageText' || b.type === 'wholesale') {
      b.props.title = LONG_ZH;
      if ('body' in b.props) b.props.body = LONG_ZH + '\n' + LONG_URL;
    }
  }
  return payload;
}

async function run(browser, width, mutate) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();

  if (mutate) {
    await page.route(BASE + '/**', async (route) => {
      const req = route.request();
      if (req.resourceType() !== 'document') return route.continue();
      const res = await route.fetch();
      let html = await res.text();
      const m = html.match(/(<script type="application\/json" id="cd-bootstrap"[^>]*>)([\s\S]*?)(<\/script>)/);
      if (m) {
        const payload = stress(JSON.parse(m[2]));
        html = html.replace(m[0], m[1] + JSON.stringify(payload) + m[3]);
      }
      await route.fulfill({ response: res, body: html, headers: { ...res.headers(), 'content-length': undefined } });
    });
  }

  await page.goto(`${BASE}/?cb=${Date.now()}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);

  const r = await page.evaluate((vw) => {
    const out = { overflow: Math.max(0, document.documentElement.scrollWidth - vw), offenders: [], clipped: [] };
    const name = (el) => {
      const b = el.getBoundingClientRect();
      const cls = typeof el.className === 'string' ? el.className.split(' ').filter(Boolean)[0] : '';
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}(${Math.round(b.width)}×${Math.round(b.height)})`;
    };

    for (const el of document.querySelectorAll('body *')) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (getComputedStyle(el).position === 'fixed') continue;
      if (b.right > vw + 1 || b.left < -1) {
        if (!out.offenders.some((o) => o.el.contains(el))) out.offenders.push({ el, t: name(el) });
      }
    }
    out.offenders = out.offenders.slice(0, 6).map((o) => o.t);

    // 內容被容器切掉（overflow:hidden 吃掉文字）
    for (const el of document.querySelectorAll('body *')) {
      const s = getComputedStyle(el);
      if (s.overflow !== 'hidden' && s.overflowY !== 'hidden') continue;
      if (el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0) {
        if (!out.clipped.some((c) => c.el.contains(el))) {
          out.clipped.push({ el, t: `${name(el)} 內容高 ${el.scrollHeight} > 容器 ${el.clientHeight}` });
        }
      }
    }
    out.clipped = out.clipped.slice(0, 6).map((c) => c.t);
    return out;
  }, width);

  await ctx.close();
  return r;
}

const main = async () => {
  const browser = await chromium.launch();
  let bad = 0;

  for (const label of ['一般內容', '極端內容']) {
    const mutate = label === '極端內容';
    console.log(`\n${'='.repeat(58)}\n${label}\n${'='.repeat(58)}`);
    for (const w of WIDTHS) {
      const r = await run(browser, w, mutate);
      const ok = !r.overflow && !r.clipped.length;
      if (!ok) bad++;
      console.log(`\n▸ ${w}px  ${ok ? '✓ 版面穩定' : '✗ 有問題'}`);
      if (r.overflow) {
        console.log(`  水平溢位 ${r.overflow}px：`);
        r.offenders.forEach((o) => console.log(`    - ${o}`));
      }
      if (r.clipped.length) {
        console.log('  內容被容器切掉：');
        r.clipped.forEach((c) => console.log(`    - ${c}`));
      }
    }
  }

  await browser.close();
  console.log(`\n有問題的情境：${bad}`);
  process.exit(bad ? 1 : 0);
};

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
