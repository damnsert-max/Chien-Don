/**
 * 快速連結區塊
 *
 * 需求重點：
 *  - 每顆按鈕都有「獨立顯示開關」，關掉後正式網站完全不顯示。
 *  - 可分別控制桌機 / 平板 / 手機是否顯示。
 *  - 若某個裝置上所有按鈕都被關閉，整個區塊在該裝置自動隱藏，不留空白
 *    （由 quickLinksAvailability() 回報給樣式引擎處理）。
 *  - 全部設定都存在資料庫，透過發布機制更新前台，不寫死在程式碼裡。
 */
import { A, Ed } from '../editable';
import { SectionHead, buttonLook } from '../ui';
import { useBlockEditor } from '../context';
import { Icon } from '@shared/icons';
import { useAnchors } from '../context';
import { isDeadAnchor } from '../links';
import type { Availability } from '@shared/style';
import type { Block, Device, QuickLinkButton, QuickLinksProps } from '@shared/types';

/** 單顆按鈕在某裝置上是否顯示 */
export function buttonVisibleOn(b: QuickLinkButton, device: Device): boolean {
  if (!b.enabled) return false;
  if (device === 'desktop') return b.showDesktop;
  if (device === 'tablet') return b.showTablet;
  return b.showMobile;
}

/** 整個區塊在三個裝置上是否有任何按鈕可顯示 */
export function quickLinksAvailability(props: QuickLinksProps): Availability {
  return {
    desktop: props.buttons.some((b) => buttonVisibleOn(b, 'desktop')),
    tablet: props.buttons.some((b) => buttonVisibleOn(b, 'tablet')),
    mobile: props.buttons.some((b) => buttonVisibleOn(b, 'mobile')),
  };
}

export function QuickLinksBlock({ block }: { block: Block<'quickLinks'> }) {
  const p: QuickLinksProps = block.props;
  const { editing, device, select, selectedPath } = useBlockEditor();

  const anchors = useAnchors();
  const shown = p.buttons.filter(
    (b) => buttonVisibleOn(b, device) && (editing || !isDeadAnchor(b.href, anchors)),
  );
  const hiddenCount = p.buttons.length - shown.length;

  if (shown.length === 0) {
    if (!editing) return null; // 正式網站：完全不留空白
    return (
      <div className="cd-container">
        <div className="cd-ql-allhidden">
          <Icon name="info" size={18} />
          <div>
            <strong>快速連結：此裝置目前沒有任何按鈕會顯示</strong>
            <span>
              共 {p.buttons.length} 顆按鈕都被關閉或在「{deviceLabel(device)}」隱藏，
              正式網站的這個裝置不會顯示此區塊（也不會留下空白）。可在右側面板開啟。
            </span>
          </div>
        </div>
      </div>
    );
  }

  const list = (
    <>
      {shown.map((b) => {
        const idx = p.buttons.indexOf(b);
        const path = `buttons.${idx}`;
        return (
          <A
            key={b.id}
            href={b.href}
            target={b.target}
            path={path}
            className={`cd-ql-btn ${selectedPath === path ? 'cd-ql-sel' : ''}`}
            style={buttonLook(b)}
            title={b.label}
          >
            {b.iconVisible && b.icon ? <Icon name={b.icon} size={b.size === 'lg' ? 22 : b.size === 'sm' ? 16 : 19} /> : null}
            <span className="cd-ql-label">
              <Ed path={`${path}.label`} value={b.label} as="span" hideWhenEmpty={false} placeholder="按鈕名稱" />
              {b.description ? <Ed path={`${path}.description`} value={b.description} as="span" className="cd-ql-desc" /> : null}
            </span>
          </A>
        );
      })}
    </>
  );

  if (p.layout === 'floating') {
    return (
      <div className="cd-container">
        <SectionHead title={p.title} subtitle={p.subtitle} show={p.showTitle} />
        <div
          className="cd-ql-float"
          data-pos={p.floatingPosition}
          onClick={() => editing && select(null)}
        >
          {list}
        </div>
        {editing && (
          <p className="cd-sub" style={{ textAlign: 'center', fontSize: 13 }}>
            此區塊為「浮動按鈕」版面，正式網站會固定在畫面
            {p.floatingPosition === 'bottom' ? '底部' : p.floatingPosition === 'left' ? '左側' : '右側'}。
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="cd-container">
      <SectionHead title={p.title} subtitle={p.subtitle} show={p.showTitle} />
      <div className={p.layout === 'row' ? 'cd-ql-row cd-ql-wrap' : 'cd-ql cd-ql-wrap'}>{list}</div>
      {editing && hiddenCount > 0 && (
        <p className="cd-ql-hiddennote">
          <Icon name="info" size={14} />
          另有 {hiddenCount} 顆按鈕在「{deviceLabel(device)}」不顯示（已關閉或該裝置隱藏）。
        </p>
      )}
    </div>
  );
}

function deviceLabel(d: Device): string {
  return d === 'desktop' ? '桌機版' : d === 'tablet' ? '平板版' : '手機版';
}
