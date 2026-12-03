/**
 * 快速連結是需求書特別點名的模組，重點在：
 *  - 每顆按鈕都有獨立開關
 *  - 可以分別設定桌機／平板／手機
 *  - 某個裝置上所有按鈕都關閉時，整個區塊在該裝置自動隱藏，而且不留空白
 */
import { describe, expect, it } from 'vitest';
import { buttonVisibleOn, quickLinksAvailability } from '../../src/blocks/components/QuickLinks';
import { blockAvailability } from '../../src/blocks/registry';
import { defaultHomeDoc, defaultQuickLink, defaultQuickLinks } from '@shared/defaults';
import { buildBlockCss, effectiveVisibility, isHiddenEverywhere } from '@shared/style';
import type { Block, QuickLinkButton } from '@shared/types';

const btn = (over: Partial<QuickLinkButton> = {}): QuickLinkButton => ({
  ...defaultQuickLink({ label: 'x', icon: 'cart', href: '#x' }),
  ...over,
});

describe('buttonVisibleOn', () => {
  it('enabled = false 時，三個裝置一律不顯示', () => {
    const b = btn({ enabled: false, showDesktop: true, showTablet: true, showMobile: true });
    expect(buttonVisibleOn(b, 'desktop')).toBe(false);
    expect(buttonVisibleOn(b, 'tablet')).toBe(false);
    expect(buttonVisibleOn(b, 'mobile')).toBe(false);
  });

  it('各裝置開關彼此獨立', () => {
    const b = btn({ enabled: true, showDesktop: true, showTablet: false, showMobile: false });
    expect(buttonVisibleOn(b, 'desktop')).toBe(true);
    expect(buttonVisibleOn(b, 'tablet')).toBe(false);
    expect(buttonVisibleOn(b, 'mobile')).toBe(false);
  });
});

describe('quickLinksAvailability', () => {
  it('沒有任何按鈕時三個裝置都不可顯示', () => {
    const props = { ...defaultQuickLinks(), buttons: [] };
    expect(quickLinksAvailability(props)).toEqual({ desktop: false, tablet: false, mobile: false });
  });

  it('全部關閉時三個裝置都不可顯示', () => {
    const props = { ...defaultQuickLinks(), buttons: [btn({ enabled: false }), btn({ enabled: false })] };
    expect(isHiddenEverywhere(quickLinksAvailability(props))).toBe(true);
  });

  it('只在手機關閉時，只有手機不顯示', () => {
    const props = {
      ...defaultQuickLinks(),
      buttons: [btn({ showMobile: false }), btn({ showMobile: false })],
    };
    expect(quickLinksAvailability(props)).toEqual({ desktop: true, tablet: true, mobile: false });
  });

  it('只要還有一顆開著，該裝置就要顯示整個區塊', () => {
    const props = {
      ...defaultQuickLinks(),
      buttons: [btn({ enabled: false }), btn({ enabled: true, showMobile: true })],
    };
    expect(quickLinksAvailability(props).mobile).toBe(true);
  });
});

describe('registry 的 availability 掛勾', () => {
  it('blockAvailability 會把快速連結的狀態回報給樣式引擎', () => {
    const doc = defaultHomeDoc();
    const block = doc.blocks.find((b) => b.type === 'quickLinks') as Block<'quickLinks'>;
    expect(blockAvailability(block)).toEqual({ desktop: true, tablet: true, mobile: true });

    block.props.buttons.forEach((b) => {
      b.enabled = false;
    });
    expect(blockAvailability(block)).toEqual({ desktop: false, tablet: false, mobile: false });
  });
});

describe('全部關閉時不留空白', () => {
  it('effectiveVisibility 會把該裝置標成不顯示', () => {
    const doc = defaultHomeDoc();
    const block = doc.blocks.find((b) => b.type === 'quickLinks') as Block<'quickLinks'>;
    block.props.buttons.forEach((b) => {
      b.showMobile = false;
    });
    const vis = effectiveVisibility(block, blockAvailability(block));
    expect(vis.desktop).toBe(true);
    expect(vis.mobile).toBe(false);
  });

  it('產生的正式網站 CSS 會在該裝置下 display:none（而不是留一塊空的 padding）', () => {
    const doc = defaultHomeDoc();
    const block = doc.blocks.find((b) => b.type === 'quickLinks') as Block<'quickLinks'>;
    block.props.buttons.forEach((b) => {
      b.showMobile = false;
    });
    const css = buildBlockCss(
      { block, availability: effectiveVisibility(block, blockAvailability(block)) },
      'site',
    );
    // 桌機不能被藏掉，但手機斷點內必須 display:none
    const mobileStart = css.indexOf('max-width:639');
    expect(mobileStart).toBeGreaterThan(-1);
    expect(css.slice(0, mobileStart)).not.toContain('display:none');
    expect(css.slice(mobileStart)).toContain('display:none');
  });

  it('區塊本身被設為隱藏時，三個裝置都不顯示', () => {
    const doc = defaultHomeDoc();
    const block = doc.blocks.find((b) => b.type === 'quickLinks') as Block<'quickLinks'>;
    block.visible = false;
    expect(isHiddenEverywhere(effectiveVisibility(block, blockAvailability(block)))).toBe(true);
  });
});
