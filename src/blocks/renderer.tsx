/**
 * 頁面渲染器
 *
 * 正式網站與後台編輯器畫布都使用這一個渲染器，
 * 所以「編輯器看到的」就是「網站長出來的」。
 */
import { Fragment, type ReactNode } from 'react';
import { AnchorsProvider, BlockIdProvider } from './context';
import { blockAvailability, blockExtraRules, getDef } from './registry';
import {
  buildBlockCss,
  effectiveVisibility,
  isHiddenEverywhere,
  type Availability,
  type CssMode,
} from '@shared/style';
import type { Block, PageDoc, ThemeTokens } from '@shared/types';

const ALL_SHOWN: Availability = { desktop: true, tablet: true, mobile: true };

export interface BlockRenderInfo {
  /** 依使用者設定，此區塊實際的顯示狀態 */
  availability: Availability;
  /** 是否因為「內容為空」而被區塊自己判定為不顯示（例如快速連結全關） */
  autoHidden: boolean;
}

/**
 * 這份頁面在「正式網站上」真正會輸出的錨點。
 *
 * 刻意不看 renderHidden：編輯器會把隱藏的區塊也畫出來，
 * 但那些區塊在正式網站上並不存在，所以錨點清單必須以正式網站為準，
 * 編輯器才能在發布前就告訴你「這個連結上線後會點不動」。
 */
export function pageAnchors(doc: PageDoc): ReadonlySet<string> {
  const out = new Set<string>();
  for (const block of doc.blocks) {
    const avail = effectiveVisibility(block, blockAvailability(block));
    if (isHiddenEverywhere(avail)) continue;
    const anchor = getDef(block.type).anchor;
    if (anchor) out.add(anchor);
  }
  return out;
}

export interface PageRendererProps {
  doc: PageDoc;
  cssMode: CssMode;
  /** 伺服器端渲染時帶入 CSP nonce，讓內嵌的 <style> 通過政策檢查 */
  cssNonce?: string;
  /** 編輯器中即使隱藏也要渲染出來，才能重新選取 / 開啟 */
  renderHidden?: boolean;
  /** 編輯器用：在每個區塊外層加上選取框 */
  wrapBlock?: (block: Block, node: ReactNode, info: BlockRenderInfo) => ReactNode;
}

export function themeCss(theme: ThemeTokens, scope = '.cd-site'): string {
  const t = theme;
  const v: Record<string, string> = {
    '--cd-primary': t.primary,
    '--cd-primary-dark': t.primaryDark,
    '--cd-secondary': t.secondary,
    '--cd-accent': t.accent,
    '--cd-text': t.text,
    '--cd-muted': t.textMuted,
    '--cd-bg': t.bg,
    '--cd-bg-alt': t.bgAlt,
    '--cd-border': t.border,
    '--cd-radius': `${t.radius}px`,
    '--cd-container': `${t.containerWidth}px`,
    '--cd-font': t.fontFamily,
  };
  const body = Object.entries(v)
    .filter(([, val]) => val !== undefined && val !== null && String(val) !== '')
    .map(([k, val]) => `${k}:${String(val).replace(/[;{}<>]/g, '')}`)
    .join(';');
  return `${scope}{${body}}`;
}

/** 產生整份頁面的 CSS（主題變數 + 每個區塊的設定） */
export function buildPageCss(doc: PageDoc, cssMode: CssMode, renderHidden = false): string {
  const parts: string[] = [themeCss(doc.theme)];
  for (const block of doc.blocks) {
    const def = getDef(block.type);
    const avail = effectiveVisibility(block, blockAvailability(block));
    parts.push(
      buildBlockCss(
        {
          block,
          availability: renderHidden ? ALL_SHOWN : avail,
          extraRules: (level) => blockExtraRules(block, level),
          rootDisplay: def.rootDisplay ?? 'block',
        },
        cssMode,
      ),
    );
  }
  return parts.filter(Boolean).join('\n');
}

function BlockNode({ block }: { block: Block }) {
  const def = getDef(block.type);
  const Comp = def.Component as unknown as React.ComponentType<{ block: Block }>;
  const overlay =
    block.style.bgImage?.url && (block.style.bgOverlay ?? 0) > 0 ? (
      <div className="cd-overlay" style={{ opacity: block.style.bgOverlay }} />
    ) : null;

  return (
    <section
      id={def.anchor || undefined}
      data-b={block.id}
      data-bt={block.type}
      className={`cd-block cd-b-${block.type}`}
    >
      {overlay}
      <BlockIdProvider id={block.id}>
        {def.selfContainer === false ? (
          <div className="cd-container">
            <Comp block={block} />
          </div>
        ) : (
          <Comp block={block} />
        )}
      </BlockIdProvider>
    </section>
  );
}

export function PageRenderer({ doc, cssMode, cssNonce, renderHidden = false, wrapBlock }: PageRendererProps) {
  const css = buildPageCss(doc, cssMode, renderHidden);
  const anchors = pageAnchors(doc);
  return (
    <AnchorsProvider value={anchors}>
      <style data-cd-page-css nonce={cssNonce}>
        {css}
      </style>
      {doc.blocks.map((block) => {
        const auto = blockAvailability(block);
        const availability = effectiveVisibility(block, auto);
        // 正式網站：三個裝置都不顯示 → 整個區塊不輸出任何 DOM
        if (!renderHidden && isHiddenEverywhere(availability)) return null;
        const node = <BlockNode block={block} />;
        const info: BlockRenderInfo = {
          availability,
          autoHidden: Boolean(auto && isHiddenEverywhere({ ...availability })) && block.visible,
        };
        return (
          <Fragment key={block.id}>{wrapBlock ? wrapBlock(block, node, info) : node}</Fragment>
        );
      })}
    </AnchorsProvider>
  );
}
