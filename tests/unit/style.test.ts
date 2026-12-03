/**
 * 響應式樣式引擎。
 *
 * 同一份資料要能編譯成兩種 CSS：
 *   site   → 真正的 @media，給訪客的瀏覽器用
 *   editor → .cv-tablet / .cv-mobile 前綴，給畫布模擬裝置用
 * 兩者的層疊順序必須一致，畫布看到的才會等於訪客看到的。
 */
import { describe, expect, it } from 'vitest';
import { buildBlockCss, effectiveVisibility, safeValue } from '@shared/style';
import { defaultHomeDoc } from '@shared/defaults';
import type { Block } from '@shared/types';

function makeBlock(): Block {
  const doc = defaultHomeDoc();
  const b = doc.blocks.find((x) => x.type === 'brandIntro')!;
  b.style = {
    ...b.style,
    bgColor: '#E6F4EA',
    textColor: '#123456',
    paddingTop: { desktop: 100, tablet: 60, mobile: 30 },
  };
  return b;
}

const VISIBLE = { desktop: true, tablet: true, mobile: true };

describe('buildBlockCss', () => {
  it('site 模式用真正的 @media', () => {
    const css = buildBlockCss({ block: makeBlock(), availability: VISIBLE }, 'site');
    expect(css).toContain('@media (max-width:1023px)');
    expect(css).toContain('@media (max-width:639px)');
    expect(css).not.toContain('.cv-tablet');
    expect(css).not.toContain('.cv-mobile');
  });

  it('editor 模式用 .cv-* 前綴，完全不產生 @media', () => {
    const css = buildBlockCss({ block: makeBlock(), availability: VISIBLE }, 'editor');
    expect(css).not.toContain('@media');
    expect(css).toContain('.cv-tablet');
    expect(css).toContain('.cv-mobile');
  });

  it('editor 的平板規則同時套用到平板與手機畫布（層疊順序與 @media 一致）', () => {
    const css = buildBlockCss({ block: makeBlock(), availability: VISIBLE }, 'editor');
    // 平板那一段要同時列出 .cv-tablet 與 .cv-mobile，手機段再覆蓋
    expect(css).toMatch(/\.cv-tablet \[data-b="[^"]+"\],\.cv-mobile \[data-b="[^"]+"\]/);
    const tabletIdx = css.indexOf('.cv-tablet');
    const mobileOnlyIdx = css.lastIndexOf('.cv-mobile [data-b=');
    expect(mobileOnlyIdx).toBeGreaterThan(tabletIdx);
  });

  it('兩種模式產生的實際樣式宣告內容相同', () => {
    const strip = (s: string) =>
      s
        .replace(/@media[^{]+\{/g, '')
        .replace(/\.cv-(tablet|mobile) /g, '')
        .replace(/[\s}]/g, '');
    const site = strip(buildBlockCss({ block: makeBlock(), availability: VISIBLE }, 'site'));
    const editor = strip(buildBlockCss({ block: makeBlock(), availability: VISIBLE }, 'editor'));
    for (const decl of ['padding-top:100px', 'padding-top:60px', 'padding-top:30px', 'background-color:#E6F4EA']) {
      expect(site).toContain(decl.replace(/\s/g, ''));
      expect(editor).toContain(decl.replace(/\s/g, ''));
    }
  });

  it('只在手機隱藏時，桌機規則不會被誤加 display:none', () => {
    const css = buildBlockCss(
      { block: makeBlock(), availability: { desktop: true, tablet: true, mobile: false } },
      'site',
    );
    const mobileStart = css.indexOf('max-width:639');
    expect(css.slice(0, mobileStart)).not.toContain('display:none');
    expect(css.slice(mobileStart)).toContain('display:none');
  });
});

describe('effectiveVisibility', () => {
  it('手動隱藏優先於 availability', () => {
    const b = makeBlock();
    b.visible = false;
    expect(effectiveVisibility(b, VISIBLE)).toEqual({ desktop: false, tablet: false, mobile: false });
  });

  it('showOn 與 availability 取交集', () => {
    const b = makeBlock();
    b.showOn = { desktop: true, tablet: false, mobile: true };
    expect(effectiveVisibility(b, { desktop: true, tablet: true, mobile: false })).toEqual({
      desktop: true,
      tablet: false,
      mobile: false,
    });
  });
});

describe('safeValue', () => {
  it('擋掉可以跳脫 CSS 宣告的字元', () => {
    expect(safeValue('red;}body{display:none')).not.toContain(';');
    expect(safeValue('a<script>')).not.toContain('<');
    expect(safeValue('x{y}')).not.toMatch(/[{}]/);
  });

  it('正常數值原樣保留', () => {
    expect(safeValue(16)).toBe('16');
    expect(safeValue('center')).toBe('center');
  });
});
