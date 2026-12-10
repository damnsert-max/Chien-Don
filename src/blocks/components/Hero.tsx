import { useEffect, useRef, useState } from 'react';
import { Ed, EdImg } from '../editable';
import { EdButton } from '../ui';
import { useBlockEditor } from '../context';
import { Icon } from '@shared/icons';
import type { Block, HeroProps } from '@shared/types';

export function HeroBlock({ block }: { block: Block<'hero'> }) {
  const p: HeroProps = block.props;
  const { editing } = useBlockEditor();
  const [i, setI] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const count = p.slides.length;
  const idx = Math.min(i, Math.max(0, count - 1));

  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (!p.autoplay || editing || count < 2) return;
    timer.current = setInterval(() => setI((v) => (v + 1) % count), Math.max(2000, p.intervalMs));
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [p.autoplay, p.intervalMs, count, editing]);

  if (!count) return null;

  // 所有輪播圖都放進 DOM，用 data-active 決定哪一張露出來（切換交給 CSS）。
  // 這樣做有三個好處：
  //   1. 正式網站不需要 React 就能換頁，原生 JS 改一個屬性即可。
  //   2. 區塊高度等於「最長的那一張」，換頁時版面不會忽然變高變矮。
  //   3. 伺服器端渲染出來的 HTML 本身就是完整的，JS 沒載入也看得到第一張。
  return (
    <div
      className="cd-hero-stage"
      data-count={count}
      data-interval={!editing && p.autoplay && count > 1 ? Math.max(2000, p.intervalMs) : undefined}
    >
      {p.slides.map((sl, n) => {
        const active = n === idx;
        return (
          <div
            key={sl.id}
            className="cd-hero-slide"
            data-active={active ? 'true' : 'false'}
            aria-hidden={active ? undefined : 'true'}
          >
            {sl.image?.url ? (
              <img
                src={sl.image.url}
                alt={sl.image.alt || ''}
                loading={n === 0 ? 'eager' : 'lazy'}
                fetchPriority={n === 0 ? 'high' : undefined}
                decoding="async"
                style={{
                  objectPosition: `${Math.round((sl.image.focalX ?? 0.5) * 100)}% ${Math.round((sl.image.focalY ?? 0.5) * 100)}%`,
                }}
              />
            ) : null}
            <div className="cd-hero-shade" />
            {editing && active && (
              <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 4, width: 148 }}>
                <EdImg path={`slides.${n}.image`} image={sl.image} label="主視覺" ratio={16 / 9} rounded={8} />
              </div>
            )}
            <div className="cd-hero-inner" data-align={sl.align} style={{ color: sl.textColor }}>
              {active ? (
                <>
                  <Ed path={`slides.${n}.eyebrow`} value={sl.eyebrow} as="span" className="cd-hero-eyebrow" />
                  <Ed path={`slides.${n}.headline`} value={sl.headline} as="h1" className="cd-hero-h1" placeholder="主標題" />
                  <Ed path={`slides.${n}.subheadline`} value={sl.subheadline} as="p" className="cd-hero-sub" multiline />
                  <div className="cd-btn-row" style={{ marginTop: 10 }}>
                    <EdButton path={`slides.${n}.button`} cfg={sl.button} />
                    <EdButton path={`slides.${n}.button2`} cfg={sl.button2} variant="ghost" />
                  </div>
                </>
              ) : (
                <>
                  {sl.eyebrow ? <span className="cd-hero-eyebrow">{sl.eyebrow}</span> : null}
                  {sl.headline ? <h1 className="cd-hero-h1">{sl.headline}</h1> : null}
                  {sl.subheadline ? <p className="cd-hero-sub">{sl.subheadline}</p> : null}
                  <div className="cd-btn-row" style={{ marginTop: 10 }}>
                    {sl.button?.enabled ? <span className="cd-btn">{sl.button.label}</span> : null}
                    {sl.button2?.enabled ? <span className="cd-btn">{sl.button2.label}</span> : null}
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}

      {p.showArrows && count > 1 && (
        <>
          <button
            type="button"
            className="cd-hero-arrow"
            data-dir="prev"
            aria-label="上一張"
            onClick={(e) => {
              e.stopPropagation();
              setI((v) => (v - 1 + count) % count);
            }}
          >
            <Icon name="arrowRight" size={18} />
          </button>
          <button
            type="button"
            className="cd-hero-arrow"
            data-dir="next"
            aria-label="下一張"
            onClick={(e) => {
              e.stopPropagation();
              setI((v) => (v + 1) % count);
            }}
          >
            <Icon name="arrowRight" size={18} />
          </button>
        </>
      )}

      {p.showDots && count > 1 && (
        <div className="cd-hero-dots">
          {p.slides.map((sl, n) => (
            <button
              key={sl.id}
              type="button"
              className="cd-hero-dot"
              aria-current={n === idx}
              aria-label={`第 ${n + 1} 張`}
              onClick={(e) => {
                e.stopPropagation();
                setI(n);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
