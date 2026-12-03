/**
 * 後端清洗層：所有從瀏覽器送上來的頁面 JSON 都必須先通過 sanitizePageDoc()。
 * 這一層是防 XSS / CSS injection / 任意連結協定的主要防線，必須有測試保護。
 */
import { describe, expect, it } from 'vitest';
import {
  sanitizeColor,
  sanitizeHref,
  sanitizeImageUrl,
  sanitizePageDoc,
  sanitizeSeo,
  sanitizeStyle,
} from '@shared/sanitize';
import { sanitizeDeps } from '@shared/blockTemplates';
import { defaultHomeDoc } from '@shared/defaults';

describe('sanitizeHref', () => {
  it('允許正常的站內與站外連結', () => {
    for (const u of ['/products', '#news', './a', '../b', 'https://example.com', 'http://example.com', 'mailto:a@b.c', 'tel:0212345678']) {
      expect(sanitizeHref(u)).toBe(u);
    }
  });

  it('擋掉 javascript: 與 data: 等可執行協定', () => {
    for (const u of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      '  javascript:alert(1)',
      'java\tscript:alert(1)',
      'vbscript:msgbox(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      'file:///etc/passwd',
    ]) {
      expect(sanitizeHref(u)).toBe('');
    }
  });

  it('非字串一律回空字串', () => {
    for (const v of [null, undefined, 123, {}, []]) expect(sanitizeHref(v)).toBe('');
  });
});

describe('sanitizeImageUrl', () => {
  it('允許站內路徑、https 與 base64 圖片', () => {
    expect(sanitizeImageUrl('/media/uploads/2026-01/x.jpg')).toBe('/media/uploads/2026-01/x.jpg');
    expect(sanitizeImageUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(sanitizeImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe('data:image/png;base64,iVBORw0KGgo=');
  });

  it('擋掉 data:text/html 與 javascript:', () => {
    expect(sanitizeImageUrl('data:text/html;base64,PHN2Zz4=')).toBe('');
    expect(sanitizeImageUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
  });
});

describe('sanitizeColor', () => {
  it('允許合法顏色', () => {
    expect(sanitizeColor('#C2462F')).toBe('#C2462F');
    expect(sanitizeColor('rgba(0,0,0,.5)')).toBe('rgba(0,0,0,.5)');
    expect(sanitizeColor('transparent')).toBe('transparent');
  });

  it('擋掉可注入 CSS 的值', () => {
    expect(sanitizeColor('red;}body{display:none')).toBe('');
    expect(sanitizeColor('url(https://evil.example/x)')).toBe('');
    expect(sanitizeColor('expression(alert(1))')).toBe('');
  });
});

describe('sanitizeStyle', () => {
  it('丟掉不在白名單內的樣式屬性', () => {
    const out = sanitizeStyle({ bgColor: '#fff', position: 'fixed', zIndex: 99999, onclick: 'x' }) as Record<string, unknown>;
    expect(out.bgColor).toBe('#fff');
    expect(out.position).toBeUndefined();
    expect(out.onclick).toBeUndefined();
  });
});

describe('sanitizeSeo', () => {
  it('jsonLdExtra 不是合法 JSON 時整個丟掉', () => {
    expect(sanitizeSeo({ jsonLdExtra: '<script>alert(1)</script>' }).jsonLdExtra).toBe('');
    expect(sanitizeSeo({ jsonLdExtra: '{"@type":"Thing"}' }).jsonLdExtra).toBe('{"@type":"Thing"}');
  });
});

describe('sanitizePageDoc', () => {
  it('預設首頁可以原樣通過（不會被自己的清洗層弄壞）', () => {
    const doc = defaultHomeDoc();
    const clean = sanitizePageDoc(doc, sanitizeDeps);
    expect(clean.blocks.length).toBe(doc.blocks.length);
    expect(clean.blocks.map((b) => b.type)).toEqual(doc.blocks.map((b) => b.type));
    const ql = clean.blocks.find((b) => b.type === 'quickLinks');
    expect(ql).toBeTruthy();
    expect((ql as { props: { buttons: unknown[] } }).props.buttons.length).toBe(6);
  });

  it('丟掉未知的區塊型別', () => {
    const doc = defaultHomeDoc() as unknown as { blocks: unknown[] };
    doc.blocks.push({ id: 'evil', type: 'script', name: 'x', visible: true, props: {} });
    const clean = sanitizePageDoc(doc, sanitizeDeps);
    expect(clean.blocks.some((b) => (b as { type: string }).type === 'script')).toBe(false);
  });

  it('重複或非法的 block id 會重新產生', () => {
    const doc = defaultHomeDoc();
    doc.blocks[1].id = doc.blocks[0].id;
    const clean = sanitizePageDoc(doc, sanitizeDeps);
    const ids = clean.blocks.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('區塊 props 內被塞進來的額外欄位會被丟掉', () => {
    const doc = defaultHomeDoc();
    (doc.blocks[0].props as unknown as Record<string, unknown>).__proto__polluted = 'x';
    (doc.blocks[0].props as unknown as Record<string, unknown>).dangerouslySetInnerHTML = '<script>';
    const clean = sanitizePageDoc(doc, sanitizeDeps);
    const props = clean.blocks[0].props as unknown as Record<string, unknown>;
    expect(props.dangerouslySetInnerHTML).toBeUndefined();
    expect(props.__proto__polluted).toBeUndefined();
  });

  it('快速連結中的 javascript: 連結會被清成空字串', () => {
    const doc = defaultHomeDoc();
    const ql = doc.blocks.find((b) => b.type === 'quickLinks') as { props: { buttons: { href: string }[] } };
    ql.props.buttons[0].href = 'javascript:alert(document.cookie)';
    const clean = sanitizePageDoc(doc, sanitizeDeps);
    const cleanQl = clean.blocks.find((b) => b.type === 'quickLinks') as { props: { buttons: { href: string }[] } };
    expect(cleanQl.props.buttons[0].href).toBe('');
  });

  it('完全無效的輸入會回傳一份安全的空文件而不是丟例外', () => {
    for (const bad of [null, undefined, 42, 'nope', [], { blocks: 'nope' }]) {
      const clean = sanitizePageDoc(bad, sanitizeDeps);
      expect(Array.isArray(clean.blocks)).toBe(true);
      expect(clean.theme).toBeTruthy();
      expect(clean.seo).toBeTruthy();
    }
  });
});
