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
  const s = p.slides[idx];

  // aspect-ratio 由樣式引擎產生的 CSS 控制（見 registry 的 extraRules），
  // 正式網站才能純靠 media query 做響應式，不依賴 JS 偵測裝置。
  return (
    <div className="cd-hero-stage">
      <div className="cd-hero-slide" key={s.id}>
        {s.image?.url ? (
          <img
            src={s.image.url}
            alt={s.image.alt || ''}
            loading={idx === 0 ? 'eager' : 'lazy'}
            fetchPriority={idx === 0 ? 'high' : undefined}
            decoding="async"
            style={{
              objectPosition: `${Math.round((s.image.focalX ?? 0.5) * 100)}% ${Math.round((s.image.focalY ?? 0.5) * 100)}%`,
            }}
          />
        ) : null}
        <div className="cd-hero-shade" />
        {editing && (
          <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 4, width: 148 }}>
            <EdImg path={`slides.${idx}.image`} image={s.image} label="主視覺" ratio={16 / 9} rounded={8} />
          </div>
        )}
        <div className="cd-hero-inner" data-align={s.align} style={{ color: s.textColor }}>
          <Ed path={`slides.${idx}.eyebrow`} value={s.eyebrow} as="span" className="cd-hero-eyebrow" />
          <Ed path={`slides.${idx}.headline`} value={s.headline} as="h1" className="cd-hero-h1" placeholder="主標題" />
          <Ed path={`slides.${idx}.subheadline`} value={s.subheadline} as="p" className="cd-hero-sub" multiline />
          <div className="cd-btn-row" style={{ marginTop: 10 }}>
            <EdButton path={`slides.${idx}.button`} cfg={s.button} />
            <EdButton path={`slides.${idx}.button2`} cfg={s.button2} variant="ghost" />
          </div>
        </div>
      </div>

      {/* 高度保留：輪播一次只渲染一張，若各張文字長度不同，換頁時整個主視覺
          會忽然變高變矮（版面位移）。這裡把其他張的文字用隱藏的方式一起排版，
          讓高度永遠等於「最長那一張」，換頁時完全不動。
          visibility: hidden 仍會佔位，aria-hidden 讓螢幕閱讀器與搜尋引擎忽略它。 */}
      {count > 1 &&
        p.slides.map((g, gi) =>
          gi === idx ? null : (
            <div
              key={`ghost_${g.id}`}
              className="cd-hero-slide"
              aria-hidden="true"
              style={{ visibility: 'hidden', pointerEvents: 'none' }}
            >
              <div className="cd-hero-inner" data-align={g.align}>
                {g.eyebrow ? <span className="cd-hero-eyebrow">{g.eyebrow}</span> : null}
                {g.headline ? <h1 className="cd-hero-h1">{g.headline}</h1> : null}
                {g.subheadline ? <p className="cd-hero-sub">{g.subheadline}</p> : null}
                <div className="cd-btn-row" style={{ marginTop: 10 }}>
                  {g.button?.enabled ? <span className="cd-btn">{g.button.label}</span> : null}
                  {g.button2?.enabled ? <span className="cd-btn">{g.button2.label}</span> : null}
                </div>
              </div>
            </div>
          ),
        )}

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
