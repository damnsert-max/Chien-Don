/** 後台通用 UI 元件 */
import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, CSSProperties, ReactNode } from 'react';
import { Icon } from '@shared/icons';

/* ------------------------------ 按鈕 ------------------------------ */

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

const BTN: Record<BtnVariant, string> = {
  primary: 'bg-brand-500 text-white hover:bg-brand-600 border-transparent',
  secondary: 'bg-white text-slate-700 hover:bg-slate-50 border-slate-300',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-100 border-transparent',
  danger: 'bg-white text-red-600 hover:bg-red-50 border-red-300',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 border-transparent',
};

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  onClick,
  disabled,
  type = 'button',
  title,
  full,
  className,
}: {
  children?: ReactNode;
  variant?: BtnVariant;
  size?: 'xs' | 'sm' | 'md';
  icon?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  title?: string;
  full?: boolean;
  className?: string;
}) {
  const pad = size === 'xs' ? 'px-2 py-1 text-xs' : size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2 text-sm';
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${pad} ${BTN[variant]} ${full ? 'w-full' : ''} ${className ?? ''}`}
    >
      {icon && <Icon name={icon} size={size === 'xs' ? 13 : 15} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  onClick,
  active,
  disabled,
  tone = 'default',
}: {
  icon: string;
  label: string;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors disabled:opacity-35 ${
        active
          ? 'bg-brand-100 text-brand-700'
          : tone === 'danger'
            ? 'text-slate-400 hover:bg-red-50 hover:text-red-600'
            : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
      }`}
    >
      <Icon name={icon} size={15} />
    </button>
  );
}

/* ------------------------------ 表單 ------------------------------ */

export function Field({
  label,
  hint,
  children,
  inline,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  inline?: boolean;
}) {
  return (
    <label className={`block ${inline ? 'flex items-center justify-between gap-3' : ''}`}>
      <span className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-500">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-snug text-slate-400">{hint}</span>}
    </label>
  );
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50';

export function TextInput({
  value,
  onChange,
  placeholder,
  type = 'text',
  disabled,
  autoFocus,
  onEnter,
  name,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  onEnter?: () => void;
  name?: string;
  autoComplete?: string;
}) {
  return (
    <input
      className={inputCls}
      type={type}
      name={name}
      autoComplete={autoComplete}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      autoFocus={autoFocus}
      onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onEnter) onEnter();
      }}
    />
  );
}

export function TextArea({
  value,
  onChange,
  rows = 4,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <textarea
      className={`${inputCls} resize-y leading-relaxed`}
      rows={rows}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function NumberInput({
  value,
  onChange,
  min = 0,
  max = 9999,
  step = 1,
  suffix,
  placeholder,
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  placeholder?: string;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const lastProp = useRef(value);
  useEffect(() => {
    if (lastProp.current !== value) {
      lastProp.current = value;
      setText(value === undefined ? '' : String(value));
    }
  }, [value]);

  return (
    <div className="relative">
      <input
        className={`${inputCls} ${suffix ? 'pr-8' : ''}`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={text}
        placeholder={placeholder ?? '自動'}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value === '') {
            lastProp.current = undefined;
            onChange(undefined);
            return;
          }
          const n = Number(e.target.value);
          if (Number.isFinite(n)) {
            const clamped = Math.max(min, Math.min(max, n));
            lastProp.current = clamped;
            onChange(clamped);
          }
        }}
      />
      {suffix && (
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
          {suffix}
        </span>
      )}
    </div>
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  disabled?: boolean;
}) {
  return (
    <select
      className={`${inputCls} cursor-pointer`}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value as T)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-700">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-5 w-9 flex-none rounded-full transition-colors disabled:opacity-40 ${
          checked ? 'bg-emerald-500' : 'bg-slate-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

export function ColorInput({
  value,
  onChange,
  allowEmpty = true,
}: {
  value: string;
  onChange: (v: string) => void;
  allowEmpty?: boolean;
}) {
  const id = useId();
  const normalized = /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff';
  return (
    <div className="flex items-center gap-1.5">
      <label
        htmlFor={id}
        className="h-8 w-8 flex-none cursor-pointer rounded-md border border-slate-300 bg-[linear-gradient(45deg,#eee_25%,transparent_25%,transparent_75%,#eee_75%),linear-gradient(45deg,#eee_25%,transparent_25%,transparent_75%,#eee_75%)] bg-[length:8px_8px] bg-[position:0_0,4px_4px]"
        style={{ background: value || undefined }}
        title="選擇顏色"
      />
      <input id={id} type="color" className="sr-only" value={normalized} onChange={(e) => onChange(e.target.value)} />
      <input
        className={`${inputCls} font-mono text-xs`}
        value={value}
        placeholder={allowEmpty ? '未設定' : '#FFFFFF'}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      {allowEmpty && value && (
        <IconButton icon="plus" label="清除顏色" onClick={() => onChange('')} />
      )}
    </div>
  );
}

/** 分段按鈕（對齊方式、裝置切換等） */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
}: {
  value: T | undefined;
  onChange: (v: T) => void;
  options: { value: T; label?: string; icon?: string; title?: string }[];
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex w-full rounded-lg border border-slate-300 bg-slate-50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title ?? o.label}
          onClick={() => onChange(o.value)}
          className={`flex flex-1 items-center justify-center gap-1 rounded-md transition-colors ${
            size === 'sm' ? 'px-1.5 py-1 text-[11px]' : 'px-2 py-1.5 text-xs'
          } ${value === o.value ? 'bg-white font-semibold text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          {o.icon && <Icon name={o.icon} size={13} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------ 版面 ------------------------------ */

export function Panel({
  title,
  children,
  right,
  defaultOpen = true,
  dense,
}: {
  title: string;
  children: ReactNode;
  right?: ReactNode;
  defaultOpen?: boolean;
  dense?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-slate-200">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex flex-1 items-center gap-1.5 text-left text-[12px] font-bold tracking-wide text-slate-700"
        >
          <Icon
            name="arrowRight"
            size={12}
            style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}
          />
          {title}
        </button>
        {right}
      </div>
      {open && <div className={`${dense ? 'px-3 pb-3' : 'space-y-2.5 px-3 pb-3'}`}>{children}</div>}
    </section>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${wide ? 'max-w-5xl' : 'max-w-lg'}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-base font-bold text-slate-800">{title}</h2>
          <IconButton icon="plus" label="關閉" onClick={onClose} />
        </header>
        <div className="cd-thin flex-1 overflow-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'blue' }) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-600',
    green: 'bg-emerald-100 text-emerald-700',
    amber: 'bg-amber-100 text-amber-700',
    red: 'bg-red-100 text-red-700',
    blue: 'bg-blue-100 text-blue-700',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Alert({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'success'; children: ReactNode }) {
  const tones = {
    info: 'bg-blue-50 text-blue-800 border-blue-200',
    warn: 'bg-amber-50 text-amber-800 border-amber-200',
    error: 'bg-red-50 text-red-700 border-red-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  };
  const icons = { info: 'info', warn: 'info', error: 'info', success: 'check' };
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[13px] leading-relaxed ${tones[tone]}`}>
      <span className="mt-0.5 flex-none">
        <Icon name={icons[tone]} size={15} />
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
      <span
        className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-500"
        aria-hidden
      />
      {label ?? '載入中…'}
    </div>
  );
}

export function EmptyState({ icon = 'package', title, hint, action }: { icon?: string; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <span className="text-slate-300">
        <Icon name={icon} size={34} />
      </span>
      <p className="text-sm font-semibold text-slate-700">{title}</p>
      {hint && <p className="max-w-sm text-xs leading-relaxed text-slate-400">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** 小標，用於右側設定面板的分組 */
export function SubLabel({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="mt-1 text-[11px] font-semibold tracking-wide text-slate-400" style={style}>
      {children}
    </div>
  );
}
