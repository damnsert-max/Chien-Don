/** 區塊元件共用的小型 UI 片段 */
import type { CSSProperties } from 'react';
import { A, Ed } from './editable';
import { Icon } from '@shared/icons';
import { SIZE_PADDING, SHADOWS } from '@shared/style';
import type { BorderStyle, LinkTarget, QuickLinkSize, Shadow } from '@shared/types';

export interface BtnCfg {
  enabled: boolean;
  label: string;
  href: string;
  target: LinkTarget;
}

/** 區塊標題區（小標 + 標題 + 副標） */
export function SectionHead({
  base,
  eyebrow,
  title,
  subtitle,
  center = true,
  show = true,
}: {
  /** props 路徑前綴，'' 代表直接在 props 根 */
  base?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  center?: boolean;
  show?: boolean;
}) {
  if (!show) return null;
  const p = (k: string) => (base ? `${base}.${k}` : k);
  const empty = !eyebrow && !title && !subtitle;
  if (empty) return null;
  return (
    <div className={`cd-head ${center ? 'cd-head-center' : ''}`}>
      {eyebrow !== undefined && <Ed path={p('eyebrow')} value={eyebrow} as="span" className="cd-eyebrow" />}
      {title !== undefined && <Ed path={p('title')} value={title} as="h2" className="cd-h2" />}
      {subtitle !== undefined && <Ed path={p('subtitle')} value={subtitle} as="p" className="cd-sub" multiline />}
    </div>
  );
}

/** 可編輯標籤文字的按鈕 */
export function EdButton({
  path,
  cfg,
  variant = 'solid',
  className,
  style,
}: {
  path: string;
  cfg: BtnCfg | undefined;
  variant?: 'solid' | 'ghost';
  className?: string;
  style?: CSSProperties;
}) {
  if (!cfg?.enabled) return null;
  return (
    <A href={cfg.href} target={cfg.target} path={path} className={`cd-btn ${variant === 'ghost' ? 'cd-btn-ghost' : ''} ${className ?? ''}`} style={style}>
      <Ed path={`${path}.label`} value={cfg.label} as="span" placeholder="按鈕文字" hideWhenEmpty={false} />
    </A>
  );
}

/** 條列特色 */
export function Bullets({ path, items }: { path: string; items: { id: string; text: string }[] }) {
  if (!items?.length) return null;
  return (
    <ul className="cd-bullets">
      {items.map((b, i) => (
        <li className="cd-bullet" key={b.id}>
          <Icon name="check" size={18} />
          <Ed path={`${path}.${i}.text`} value={b.text} as="span" />
        </li>
      ))}
    </ul>
  );
}

/** 依 size / 外觀設定算出按鈕的行內樣式 */
export function buttonLook(o: {
  size: QuickLinkSize;
  bgColor: string;
  textColor: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: BorderStyle;
  radius: number;
  shadow?: Shadow;
  fullWidth?: boolean;
}): CSSProperties {
  const s = SIZE_PADDING[o.size] ?? SIZE_PADDING.md;
  return {
    background: o.bgColor,
    color: o.textColor,
    padding: `${s.py}px ${s.px}px`,
    fontSize: s.fs,
    borderRadius: o.radius,
    borderStyle: o.borderStyle && o.borderStyle !== 'none' ? o.borderStyle : undefined,
    borderWidth: o.borderWidth ? o.borderWidth : 0,
    borderColor: o.borderColor,
    boxShadow: o.shadow && o.shadow !== 'none' ? SHADOWS[o.shadow] : undefined,
    width: o.fullWidth ? '100%' : undefined,
  };
}

/** 價格顯示：price 為 null 時顯示「待設定」，絕不自動補數字 */
/**
 * 由後台資料（商品／消息）帶進來、但還沒設定圖片時的中性佔位。
 * 不使用任何外部圖庫或參考網站素材，純 CSS 繪製。
 */
export function NoImage({ label = '尚未設定圖片' }: { label?: string }) {
  return (
    <div className="cd-noimg">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="m4 16 4.5-4.5 3 3L15 11l5 5" />
        <circle cx="9" cy="9" r="1.3" />
      </svg>
      <span>{label}</span>
    </div>
  );
}

export function Price({
  price,
  comparePrice,
  fallback,
}: {
  price: number | null;
  comparePrice: number | null;
  fallback: string;
}) {
  if (price === null || price === undefined) {
    return <div className="cd-prod-price-tbd">{fallback}</div>;
  }
  return (
    <div className="cd-prod-price">
      NT$ {price.toLocaleString('zh-TW')}
      {comparePrice !== null && comparePrice > price && (
        <span className="cd-prod-compare">NT$ {comparePrice.toLocaleString('zh-TW')}</span>
      )}
    </div>
  );
}
