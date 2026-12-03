/**
 * 可直接在畫布上編輯的基本元件。
 * 正式網站渲染成乾淨的語意化 HTML；編輯器中則變成可點擊編輯。
 */
import { useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useBlockEditor } from './context';
import { objectPosition } from '@shared/style';
import type { ImageRef, LinkTarget } from '@shared/types';
import { Icon } from '@shared/icons';

type Tag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'span' | 'div' | 'strong' | 'li' | 'time';

/* ------------------------------------------------------------------ */
/* 可編輯文字                                                          */
/* ------------------------------------------------------------------ */

export interface EdProps {
  /** props 內的路徑，例如 slides.0.headline */
  path: string;
  value: string;
  as?: Tag;
  className?: string;
  style?: CSSProperties;
  /** 允許換行（內文用） */
  multiline?: boolean;
  /** 空值時在編輯器中顯示的提示 */
  placeholder?: string;
  /** 值為空時正式網站是否整個不渲染 */
  hideWhenEmpty?: boolean;
  id?: string;
}

export function Ed({
  path,
  value,
  as = 'span',
  className,
  style,
  multiline = false,
  placeholder = '點擊輸入文字',
  hideWhenEmpty = true,
  id,
}: EdProps) {
  const { editing, patch, select } = useBlockEditor();
  const ref = useRef<HTMLElement | null>(null);
  const Tag = as as 'span';

  // 編輯模式下文字「不」交給 React 當 children 渲染。
  // React 若在每次輸入後重寫子節點，游標會被推回開頭（打出來的字會反序），
  // 所以這裡自己同步 textContent，並且絕不覆寫使用者正在輸入的元素。
  useEffect(() => {
    const el = ref.current;
    if (!el || !editing) return;
    if (document.activeElement === el) return;
    if (el.textContent !== value) el.textContent = value;
  }, [value, editing]);

  if (!editing) {
    if (!value && hideWhenEmpty) return null;
    return (
      <Tag id={id} className={className} style={multiline ? { whiteSpace: 'pre-wrap', ...style } : style}>
        {value}
      </Tag>
    );
  }

  return (
    <Tag
      id={id}
      ref={ref as never}
      className={`cd-ed ${className ?? ''}`}
      style={{ whiteSpace: multiline ? 'pre-wrap' : undefined, ...style }}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      data-cd-path={path}
      data-cd-empty={value ? undefined : 'true'}
      data-cd-placeholder={placeholder}
      onFocus={() => select(path)}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        select(path);
      }}
      onInput={(e) => patch(path, (e.currentTarget as HTMLElement).textContent ?? '')}
      onBlur={(e) => patch(path, (e.currentTarget as HTMLElement).textContent ?? '')}
      onPaste={(e) => {
        // 只貼純文字，避免把外部 HTML / 樣式帶進內容
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');
        const clean = multiline ? text : text.replace(/\s*\n+\s*/g, ' ');
        document.execCommand('insertText', false, clean);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          (e.currentTarget as HTMLElement).blur();
          return;
        }
        if (e.key === 'Enter' && !multiline) {
          e.preventDefault();
          (e.currentTarget as HTMLElement).blur();
        }
        // 不要讓編輯器的快捷鍵（刪除區塊等）在輸入文字時觸發
        e.stopPropagation();
      }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* 可更換圖片                                                          */
/* ------------------------------------------------------------------ */

export interface EdImgProps {
  path: string;
  image: ImageRef | null;
  className?: string;
  style?: CSSProperties;
  /** 容器寬高比 (w / h)；不給則依圖片原比例 */
  ratio?: number;
  objectFit?: 'cover' | 'contain' | 'fill' | 'none';
  lazy?: boolean;
  rounded?: number;
  label?: string;
}

export function EdImg({
  path,
  image,
  className,
  style,
  ratio,
  objectFit = 'cover',
  lazy = true,
  rounded,
  label = '圖片',
}: EdImgProps) {
  const { editing, pickImage, select } = useBlockEditor();

  const wrapStyle: CSSProperties = {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: rounded !== undefined ? rounded : undefined,
    aspectRatio: ratio ? String(ratio) : undefined,
    ...style,
  };

  const img = image?.url ? (
    <img
      src={image.url}
      alt={image.alt || ''}
      loading={lazy ? 'lazy' : 'eager'}
      decoding="async"
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      style={{
        width: '100%',
        height: '100%',
        objectFit,
        objectPosition: objectPosition(image.focalX, image.focalY),
        display: 'block',
      }}
    />
  ) : null;

  if (!editing) {
    if (!img) return null;
    return (
      <div className={className} style={wrapStyle}>
        {img}
      </div>
    );
  }

  return (
    <div
      className={`cd-edimg ${className ?? ''}`}
      style={{ ...wrapStyle, minHeight: img ? undefined : 140 }}
      data-cd-path={path}
      onClick={(e) => {
        e.stopPropagation();
        select(path);
        pickImage(path);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pickImage(path);
        }
      }}
      title={`點擊更換${label}`}
    >
      {img ?? (
        <div className="cd-edimg-empty">
          <Icon name="package" size={26} />
          <span>點擊選擇{label}</span>
        </div>
      )}
      <span className="cd-edimg-hint">
        <Icon name="package" size={14} />
        更換{label}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 連結：編輯器中不跳頁                                                 */
/* ------------------------------------------------------------------ */

export interface AProps {
  href: string;
  target?: LinkTarget;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  path?: string;
  ariaLabel?: string;
  title?: string;
}

/** 僅允許安全的連結協定，阻擋 javascript: / data: 等 XSS 向量 */
export function safeHref(href: string): string {
  const h = (href ?? '').trim();
  if (!h) return '#';
  if (/^(https?:|mailto:|tel:|\/|#|\.\/|\.\.\/)/i.test(h)) return h;
  return '#';
}

export function A({ href, target = '_self', className, style, children, path, ariaLabel, title }: AProps) {
  const { editing, select } = useBlockEditor();
  const safe = safeHref(href);
  return (
    <a
      className={className}
      style={style}
      href={safe}
      target={target === '_blank' ? '_blank' : undefined}
      rel={target === '_blank' ? 'noopener noreferrer' : undefined}
      aria-label={ariaLabel}
      title={title}
      data-cd-path={path}
      onClick={(e) => {
        if (editing) {
          e.preventDefault();
          e.stopPropagation();
          if (path) select(path);
        }
      }}
    >
      {children}
    </a>
  );
}
