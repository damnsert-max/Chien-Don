/**
 * 依欄位宣告產生設定介面。
 * 所有修改都走同一個 onChange（絕對路徑 + 新值），因此 Undo/Redo、
 * 自動儲存與即時預覽對每個欄位的行為都一致。
 */
import { useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToVerticalAxis, restrictToParentElement } from '@dnd-kit/modifiers';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { getAt } from '@shared/path';
import { Icon } from '@shared/icons';
import type { Align, Device, ImageRef, ProductCategory } from '@shared/types';
import {
  Alert,
  Button,
  ColorInput,
  Field,
  IconButton,
  NumberInput,
  Segmented,
  Select,
  TextArea,
  TextInput,
  Toggle,
} from '../ui';
import { usePickers } from './pickers';
import { TARGET_OPTIONS, type Field as FieldDef } from './fields';

export interface FieldContext {
  /** 欄位路徑的絕對前綴，例如 blocks.3.props */
  basePath: string;
  /** 整份文件（用來讀目前值） */
  root: unknown;
  onChange(absolutePath: string, value: unknown, coalesceKey?: string): void;
  /** 陣列操作 */
  onListAdd(absolutePath: string, item: unknown): void;
  onListRemove(absolutePath: string, index: number): void;
  onListDuplicate(absolutePath: string, index: number): void;
  onListMove(absolutePath: string, from: number, to: number): void;
  /** 目前編輯的裝置，響應式欄位預設編輯這一個 */
  device: Device;
  categories?: ProductCategory[];
  /** 畫布上目前選取的子元素路徑（相對 props），用於自動展開對應項目 */
  highlightPath?: string | null;
}

const join = (base: string, path: string): string => (path ? (base ? `${base}.${path}` : path) : base);

export function FieldList({ fields, ctx }: { fields: FieldDef[]; ctx: FieldContext }) {
  return (
    <div className="space-y-2.5">
      {fields.map((f, i) => (
        <FieldItem key={`${f.kind}-${'path' in f ? f.path : f.kind}-${i}`} field={f} ctx={ctx} />
      ))}
    </div>
  );
}

function FieldItem({ field, ctx }: { field: FieldDef; ctx: FieldContext }) {
  const pickers = usePickers();
  const abs = 'path' in field ? join(ctx.basePath, field.path) : ctx.basePath;
  const value = 'path' in field ? getAt(ctx.root, abs) : undefined;

  switch (field.kind) {
    case 'note':
      return <Alert tone={field.tone ?? 'info'}>{field.text}</Alert>;

    case 'group':
      return <GroupField field={field} ctx={ctx} />;

    case 'text':
      return (
        <Field label={field.label} hint={field.hint}>
          <TextInput
            value={typeof value === 'string' ? value : ''}
            placeholder={field.placeholder}
            onChange={(v) => ctx.onChange(abs, v, `f:${abs}`)}
          />
        </Field>
      );

    case 'textarea':
      return (
        <Field label={field.label} hint={field.hint}>
          <TextArea
            value={typeof value === 'string' ? value : ''}
            rows={field.rows}
            onChange={(v) => ctx.onChange(abs, v, `f:${abs}`)}
          />
        </Field>
      );

    case 'number':
      return (
        <Field label={field.label}>
          <NumberInput
            value={typeof value === 'number' ? value : undefined}
            min={field.min ?? 0}
            max={field.max ?? 9999}
            step={field.step ?? 1}
            suffix={field.suffix}
            onChange={(v) => ctx.onChange(abs, v === undefined ? null : v, `f:${abs}`)}
          />
        </Field>
      );

    case 'respNumber':
      return <RespNumberField field={field} ctx={ctx} abs={abs} />;

    case 'bool':
      return (
        <Toggle
          label={field.label}
          hint={field.hint}
          checked={value === true}
          onChange={(v) => ctx.onChange(abs, v)}
        />
      );

    case 'color':
      return (
        <Field label={field.label}>
          <ColorInput value={typeof value === 'string' ? value : ''} onChange={(v) => ctx.onChange(abs, v, `f:${abs}`)} />
        </Field>
      );

    case 'select':
      return (
        <Field label={field.label} hint={field.hint}>
          <Select
            value={value === undefined || value === null ? '' : String(value)}
            options={field.options}
            onChange={(v) => {
              // 數字型選項（例如字重）要還原成數字
              const numeric = field.options.every((o) => o.value === '' || /^\d+$/.test(o.value));
              ctx.onChange(abs, numeric && v !== '' ? Number(v) : v);
            }}
          />
        </Field>
      );

    case 'align':
      return <AlignField field={field} ctx={ctx} abs={abs} />;

    case 'image': {
      const img = value as ImageRef | null;
      return (
        <Field label={field.label} hint={field.hint}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => pickers.pickImage((ref) => ctx.onChange(abs, ref), img)}
              className="relative h-14 w-20 flex-none overflow-hidden rounded-lg border border-slate-300 bg-slate-100 transition hover:border-brand-500"
              title="選擇圖片"
            >
              {img?.url ? (
                <img src={img.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full items-center justify-center text-slate-400">
                  <Icon name="package" size={18} />
                </span>
              )}
            </button>
            <div className="min-w-0 flex-1 space-y-1">
              <Button size="xs" full onClick={() => pickers.pickImage((ref) => ctx.onChange(abs, ref), img)}>
                {img?.url ? '更換圖片' : '選擇圖片'}
              </Button>
              {img?.url && (
                <>
                  <TextInput
                    value={img.alt ?? ''}
                    placeholder="替代文字 (ALT)"
                    onChange={(v) => ctx.onChange(join(abs, 'alt'), v, `f:${abs}.alt`)}
                  />
                  <Button size="xs" variant="ghost" full onClick={() => ctx.onChange(abs, null)}>
                    移除圖片
                  </Button>
                </>
              )}
            </div>
          </div>
        </Field>
      );
    }

    case 'icon': {
      const name = typeof value === 'string' ? value : '';
      return (
        <Field label={field.label}>
          <button
            type="button"
            onClick={() => pickers.pickIcon((n) => ctx.onChange(abs, n), name)}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700 transition hover:border-brand-500"
          >
            {name ? <Icon name={name} size={17} /> : <span className="text-slate-400">無圖示</span>}
            <span className="flex-1 text-left text-xs text-slate-500">{name || '點擊選擇'}</span>
            <Icon name="arrowRight" size={13} />
          </button>
        </Field>
      );
    }

    case 'link':
      return <LinkField field={field} ctx={ctx} abs={abs} />;

    case 'buttonCfg':
      return <ButtonCfgField field={field} ctx={ctx} abs={abs} />;

    case 'categoryRef':
      return (
        <Field label={field.label}>
          <Select
            value={typeof value === 'string' && value ? value : ''}
            options={[
              { value: '', label: '全部分類' },
              ...(ctx.categories ?? []).map((c) => ({ value: c.id, label: c.name })),
            ]}
            onChange={(v) => ctx.onChange(abs, v || null)}
          />
        </Field>
      );

    case 'list':
      return <ListField field={field} ctx={ctx} abs={abs} />;

    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* 複合欄位                                                            */
/* ------------------------------------------------------------------ */

function GroupField({ field, ctx }: { field: Extract<FieldDef, { kind: 'group' }>; ctx: FieldContext }) {
  const [open, setOpen] = useState(field.open ?? false);
  return (
    <div className="rounded-lg border border-slate-200">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 px-2.5 py-2 text-left text-[11px] font-bold tracking-wide text-slate-600"
      >
        <Icon name="arrowRight" size={11} style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }} />
        {field.label}
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-slate-100 px-2.5 py-2.5">
          <FieldList fields={field.fields} ctx={ctx} />
        </div>
      )}
    </div>
  );
}

const DEVICE_TABS: { value: Device; icon: string; title: string }[] = [
  { value: 'desktop', icon: 'grid', title: '桌機版' },
  { value: 'tablet', icon: 'file', title: '平板版' },
  { value: 'mobile', icon: 'phone', title: '手機版' },
];

function RespNumberField({
  field,
  ctx,
  abs,
}: {
  field: Extract<FieldDef, { kind: 'respNumber' }>;
  ctx: FieldContext;
  abs: string;
}) {
  const [tab, setTab] = useState<Device>(ctx.device);
  const current = getAt<Record<string, number | undefined>>(ctx.root, abs) ?? {};
  const inherited =
    tab === 'desktop'
      ? undefined
      : tab === 'tablet'
        ? current.desktop
        : (current.tablet ?? current.desktop);

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-slate-500">{field.label}</span>
        <div className="w-[108px]">
          <Segmented value={tab} onChange={setTab} options={DEVICE_TABS} size="sm" />
        </div>
      </div>
      <NumberInput
        value={current[tab]}
        min={field.min ?? 0}
        max={field.max ?? 9999}
        step={field.max !== undefined && field.max <= 5 ? 0.05 : 1}
        suffix={field.suffix}
        placeholder={inherited !== undefined ? `繼承 ${inherited}` : '未設定'}
        onChange={(v) => ctx.onChange(`${abs}.${tab}`, v, `f:${abs}.${tab}`)}
      />
      {field.hint && <p className="mt-1 text-[11px] leading-snug text-slate-400">{field.hint}</p>}
      {tab !== 'desktop' && current[tab] === undefined && (
        <p className="mt-1 text-[11px] text-slate-400">未設定時會沿用較大裝置的數值。</p>
      )}
    </div>
  );
}

function AlignField({
  field,
  ctx,
  abs,
}: {
  field: Extract<FieldDef, { kind: 'align' }>;
  ctx: FieldContext;
  abs: string;
}) {
  const [tab, setTab] = useState<Device>(ctx.device);
  const current = getAt<Record<string, Align | undefined>>(ctx.root, abs) ?? {};
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-slate-500">{field.label}</span>
        <div className="w-[108px]">
          <Segmented value={tab} onChange={setTab} options={DEVICE_TABS} size="sm" />
        </div>
      </div>
      <Segmented
        value={current[tab]}
        onChange={(v) => ctx.onChange(`${abs}.${tab}`, v)}
        options={[
          { value: 'left' as Align, label: '靠左' },
          { value: 'center' as Align, label: '置中' },
          { value: 'right' as Align, label: '靠右' },
        ]}
      />
    </div>
  );
}

function LinkField({
  field,
  ctx,
  abs,
}: {
  field: Extract<FieldDef, { kind: 'link' }>;
  ctx: FieldContext;
  abs: string;
}) {
  const href = getAt<string>(ctx.root, join(abs, 'href')) ?? '';
  const linkType = getAt<string>(ctx.root, join(abs, 'linkType')) ?? 'internal';
  const target = getAt<string>(ctx.root, join(abs, 'target')) ?? '_self';

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-2.5">
      <span className="block text-[11px] font-semibold tracking-wide text-slate-500">{field.label}</span>
      <Segmented
        value={linkType}
        onChange={(v) => {
          ctx.onChange(join(abs, 'linkType'), v);
          // 切換到外部連結時預設開新分頁，比較符合使用習慣
          if (v === 'external') ctx.onChange(join(abs, 'target'), '_blank');
        }}
        options={[
          { value: 'internal', label: '站內頁面' },
          { value: 'external', label: '外部網址' },
        ]}
        size="sm"
      />
      <TextInput
        value={href}
        placeholder={linkType === 'external' ? 'https://example.com' : '/products 或 #products'}
        onChange={(v) => ctx.onChange(join(abs, 'href'), v, `f:${abs}.href`)}
      />
      <Select
        value={target}
        options={TARGET_OPTIONS}
        onChange={(v) => ctx.onChange(join(abs, 'target'), v)}
      />
      {linkType === 'internal' && (
        <p className="text-[11px] leading-snug text-slate-400">
          站內可用 <code className="rounded bg-slate-100 px-1">#products</code> 這類錨點直接跳到首頁的區塊。
        </p>
      )}
    </div>
  );
}

function ButtonCfgField({
  field,
  ctx,
  abs,
}: {
  field: Extract<FieldDef, { kind: 'buttonCfg' }>;
  ctx: FieldContext;
  abs: string;
}) {
  const enabled = getAt<boolean>(ctx.root, join(abs, 'enabled')) === true;
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-2.5">
      <Toggle label={field.label} checked={enabled} onChange={(v) => ctx.onChange(join(abs, 'enabled'), v)} />
      {enabled && (
        <>
          <TextInput
            value={getAt<string>(ctx.root, join(abs, 'label')) ?? ''}
            placeholder="按鈕文字"
            onChange={(v) => ctx.onChange(join(abs, 'label'), v, `f:${abs}.label`)}
          />
          <TextInput
            value={getAt<string>(ctx.root, join(abs, 'href')) ?? ''}
            placeholder="連結網址"
            onChange={(v) => ctx.onChange(join(abs, 'href'), v, `f:${abs}.href`)}
          />
          <Select
            value={getAt<string>(ctx.root, join(abs, 'target')) ?? '_self'}
            options={TARGET_OPTIONS}
            onChange={(v) => ctx.onChange(join(abs, 'target'), v)}
          />
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 可拖曳排序的清單欄位                                                */
/* ------------------------------------------------------------------ */

function ListField({
  field,
  ctx,
  abs,
}: {
  field: Extract<FieldDef, { kind: 'list' }>;
  ctx: FieldContext;
  abs: string;
}) {
  const items = getAt<Record<string, unknown>[]>(ctx.root, abs) ?? [];
  const highlightIndex = (() => {
    if (!ctx.highlightPath) return -1;
    const prefix = `${field.path}.`;
    if (!ctx.highlightPath.startsWith(prefix)) return -1;
    const n = Number(ctx.highlightPath.slice(prefix.length).split('.')[0]);
    return Number.isInteger(n) ? n : -1;
  })();

  const [open, setOpen] = useState<number | null>(highlightIndex >= 0 ? highlightIndex : null);
  const [lastHighlight, setLastHighlight] = useState(highlightIndex);
  if (highlightIndex !== lastHighlight) {
    setLastHighlight(highlightIndex);
    if (highlightIndex >= 0) setOpen(highlightIndex);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const ids = items.map((_, i) => `${abs}#${i}`);

  const onDragEnd = (e: DragEndEvent) => {
    const from = ids.indexOf(String(e.active.id));
    const to = e.over ? ids.indexOf(String(e.over.id)) : -1;
    if (from < 0 || to < 0 || from === to) return;
    ctx.onListMove(abs, from, to);
    setOpen((cur) => (cur === from ? to : cur));
  };

  const atMax = field.max !== undefined && items.length >= field.max;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-slate-500">
          {field.label}
          <span className="ml-1 font-normal text-slate-400">（{items.length}）</span>
        </span>
        <Button
          size="xs"
          variant="primary"
          icon="plus"
          disabled={atMax}
          title={atMax ? `最多 ${field.max} 項` : undefined}
          onClick={() => {
            ctx.onListAdd(abs, field.newItem());
            setOpen(items.length);
          }}
        >
          新增
        </Button>
      </div>

      {field.hint && <p className="text-[11px] leading-snug text-slate-400">{field.hint}</p>}

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-400">
          尚無項目，點「新增」開始建立。
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis, restrictToParentElement]}
          onDragEnd={onDragEnd}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <div className="space-y-1.5">
              {items.map((item, i) => (
                <ListRow
                  key={ids[i]}
                  id={ids[i]}
                  index={i}
                  item={item}
                  field={field}
                  ctx={ctx}
                  abs={abs}
                  open={open === i}
                  onToggle={() => setOpen((v) => (v === i ? null : i))}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {atMax && <p className="text-[11px] text-amber-600">已達數量上限（{field.max}）。</p>}
    </div>
  );
}

function ListRow({
  id,
  index,
  item,
  field,
  ctx,
  abs,
  open,
  onToggle,
}: {
  id: string;
  index: number;
  item: Record<string, unknown>;
  field: Extract<FieldDef, { kind: 'list' }>;
  ctx: FieldContext;
  abs: string;
  open: boolean;
  onToggle: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const title = String(item[field.titleKey] ?? '') || `項目 ${index + 1}`;
  const enabledKey = field.enabledKey;
  const enabled = enabledKey ? item[enabledKey] !== false : true;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-dragging={isDragging}
      className={`cd-tree-item overflow-hidden rounded-lg border bg-white ${
        open ? 'border-brand-300' : 'border-slate-200'
      } ${isDragging ? 'opacity-60' : ''}`}
    >
      <div className="flex items-center gap-1 px-1.5 py-1.5">
        <button
          type="button"
          className="cursor-grab px-1 text-slate-300 hover:text-slate-500 active:cursor-grabbing"
          title="拖曳調整順序"
          {...attributes}
          {...listeners}
        >
          <Icon name="menu" size={13} />
        </button>

        <button type="button" onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
          <Icon
            name="arrowRight"
            size={11}
            style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform .15s' }}
          />
          <span className={`truncate text-xs ${enabled ? 'text-slate-700' : 'text-slate-400 line-through'}`}>
            {title}
          </span>
        </button>

        {enabledKey && (
          <IconButton
            icon={enabled ? 'check' : 'plus'}
            label={enabled ? '目前顯示，點擊隱藏' : '目前隱藏，點擊顯示'}
            active={enabled}
            onClick={() => ctx.onChange(`${abs}.${index}.${enabledKey}`, !enabled)}
          />
        )}
        <IconButton
          icon="file"
          label="複製此項目"
          onClick={() => ctx.onListDuplicate(abs, index)}
        />
        <IconButton icon="plus" label="刪除此項目" tone="danger" onClick={() => ctx.onListRemove(abs, index)} />
      </div>

      {open && (
        <div className="space-y-2.5 border-t border-slate-100 bg-slate-50/60 px-2.5 py-2.5">
          <FieldList fields={field.fields} ctx={{ ...ctx, basePath: `${abs}.${index}` }} />
        </div>
      )}
    </div>
  );
}
