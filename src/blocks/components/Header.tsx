import { useState } from 'react';
import { A, Ed, EdImg } from '../editable';
import { useBlockEditor } from '../context';
import { Icon } from '@shared/icons';
import { useAnchors } from '../context';
import { isDeadAnchor } from '../links';
import type { Block, HeaderProps, NavProps } from '@shared/types';

export function HeaderBlock({ block }: { block: Block<'header'> }) {
  const p: HeaderProps = block.props;
  const { editing, device } = useBlockEditor();
  const [open, setOpen] = useState(false);
  // 正式網站上：指向已隱藏區塊的選單項目會點不動，直接不顯示。
  // 編輯器裡保留，才看得到、改得到（旁邊會有警告）。
  const anchors = useAnchors();
  const items = p.items.filter((i) => i.visible && (editing || !isDeadAnchor(i.href, anchors)));

  return (
    <header
      className={`cd-header ${p.sticky ? 'cd-header-sticky' : ''}`}
      data-open={open ? 'true' : 'false'}
    >
      {p.announcement.enabled && (
        <div
          className="cd-announce"
          style={{ background: p.announcement.bgColor, color: p.announcement.textColor }}
        >
          <Ed path="announcement.text" value={p.announcement.text} as="span" placeholder="公告文字" />
        </div>
      )}
      <div className="cd-container" style={{ paddingLeft: 20, paddingRight: 20 }}>
        <div className="cd-header-bar">
          <A href="#top" path="logoText" className="cd-logo">
            {p.logoImage?.url ? (
              <EdImg
                path="logoImage"
                image={p.logoImage}
                label="Logo"
                objectFit="contain"
                style={{ height: p.logoHeight, width: p.logoHeight * 3.2 }}
              />
            ) : (
              <Ed path="logoText" value={p.logoText} as="span" placeholder="網站名稱" hideWhenEmpty={false} />
            )}
          </A>

          <nav className="cd-header-nav" aria-label="主導覽">
            {items.map((it) => {
              const idx = p.items.indexOf(it);
              return (
                <A key={it.id} href={it.href} target={it.target} path={`items.${idx}`}>
                  <Ed path={`items.${idx}.label`} value={it.label} as="span" hideWhenEmpty={false} />
                </A>
              );
            })}
          </nav>

          <div className="cd-header-actions">
            {p.showSearch && (
              <button type="button" className="cd-header-icon" aria-label="搜尋">
                <Icon name="search" size={18} />
              </button>
            )}
            {p.showCart && (
              <button type="button" className="cd-header-icon" aria-label="購物車">
                <Icon name="cart" size={18} />
              </button>
            )}
            {p.cta.enabled && (
              <A href={p.cta.href} target={p.cta.target} path="cta" className="cd-btn cd-header-cta">
                <Ed path="cta.label" value={p.cta.label} as="span" hideWhenEmpty={false} />
              </A>
            )}
          </div>

          <button
            type="button"
            className="cd-header-icon cd-burger"
            aria-label="開啟選單"
            aria-expanded={open}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((v) => !v);
            }}
          >
            <Icon name={open ? 'plus' : 'menu'} size={20} style={open ? { transform: 'rotate(45deg)' } : undefined} />
          </button>
        </div>

        <div className="cd-header-drawer">
          {items.map((it) => {
            const idx = p.items.indexOf(it);
            return (
              <A key={it.id} href={it.href} target={it.target} path={`items.${idx}`}>
                <Ed path={`items.${idx}.label`} value={it.label} as="span" hideWhenEmpty={false} />
              </A>
            );
          })}
        </div>
      </div>
      {editing && device !== 'desktop' && !open && (
        <span style={{ display: 'none' }} aria-hidden>
          {/* 編輯器中可點漢堡選單展開抽屜檢視 */}
        </span>
      )}
    </header>
  );
}

export function NavBlock({ block }: { block: Block<'nav'> }) {
  const p: NavProps = block.props;
  const { editing } = useBlockEditor();
  const anchors = useAnchors();
  const items = p.items.filter((i) => i.visible && (editing || !isDeadAnchor(i.href, anchors)));
  return (
    <div className="cd-container">
      <nav
        className="cd-nav-row"
        style={{ gap: p.gap, textTransform: p.uppercase ? 'uppercase' : undefined }}
        aria-label="次導覽"
      >
        {items.map((it) => {
          const idx = p.items.indexOf(it);
          return (
            <A key={it.id} href={it.href} target={it.target} path={`items.${idx}`}>
              <Ed path={`items.${idx}.label`} value={it.label} as="span" hideWhenEmpty={false} />
            </A>
          );
        })}
      </nav>
    </div>
  );
}
