/**
 * 編輯器右欄：元件設定
 * 依目前選取的區塊動態顯示「內容」與「樣式」兩組設定。
 */
import { useState } from 'react';
import { getAt, deepClone, insertAt, moveAt, removeAt } from '@shared/path';
import { uid } from '@shared/id';
import { Icon } from '@shared/icons';
import { getDef } from '../../blocks/registry';
import { Alert, Button, EmptyState, Field, Panel, Segmented, TextInput, Toggle } from '../ui';
import { FieldList, type FieldContext } from './FieldRenderer';
import { BLOCK_FIELDS, STYLE_FIELDS } from './fields';
import type { Action } from './store';
import type { Block, Device, PageDoc, ProductCategory } from '@shared/types';

export function RightPanel({
  doc,
  block,
  blockIndex,
  selectedPath,
  device,
  categories,
  dispatch,
}: {
  doc: PageDoc;
  block: Block | null;
  blockIndex: number;
  selectedPath: string | null;
  device: Device;
  categories: ProductCategory[];
  dispatch: (a: Action) => void;
}) {
  const [tab, setTab] = useState<'content' | 'style'>('content');

  if (!block || blockIndex < 0) {
    return (
      <aside className="flex h-full w-[330px] flex-none flex-col border-l border-slate-200 bg-white">
        <div className="cd-thin flex-1 overflow-auto p-3">
          <EmptyState
            icon="settings"
            title="未選取任何元件"
            hint="在畫布上點一下區塊，或從左欄的「區塊結構」選擇，右側就會顯示該區塊的所有設定。也可以直接在畫布上點文字編輯、點圖片更換。"
          />
          <div className="mt-3">
            <ThemePanel doc={doc} dispatch={dispatch} />
          </div>
        </div>
      </aside>
    );
  }

  const def = getDef(block.type);
  const basePath = `blocks.${blockIndex}.props`;

  const makeCtx = (base: string): FieldContext => ({
    basePath: base,
    root: doc,
    device,
    categories,
    highlightPath: selectedPath,
    onChange: (abs, value, coalesceKey) => dispatch({ type: 'patchDoc', path: abs, value, coalesceKey }),
    onListAdd: (abs, item) => {
      const arr = getAt<unknown[]>(doc, abs) ?? [];
      dispatch({ type: 'patchDoc', path: abs, value: [...arr, item] });
    },
    onListRemove: (abs, index) => {
      const next = removeAt(doc, abs, index);
      dispatch({ type: 'patchDoc', path: abs, value: getAt(next, abs) });
    },
    onListDuplicate: (abs, index) => {
      const arr = getAt<Record<string, unknown>[]>(doc, abs) ?? [];
      const copy = deepClone(arr[index]);
      if (copy && typeof copy === 'object' && 'id' in copy) {
        copy.id = `${String(copy.id).split('_')[0] || 'x'}_${uid()}`;
      }
      if (copy && typeof copy === 'object' && typeof copy.label === 'string') {
        copy.label = `${copy.label} 複本`;
      }
      const next = insertAt(doc, abs, index + 1, copy);
      dispatch({ type: 'patchDoc', path: abs, value: getAt(next, abs) });
    },
    onListMove: (abs, from, to) => {
      const next = moveAt(doc, abs, from, to);
      dispatch({ type: 'patchDoc', path: abs, value: getAt(next, abs) });
    },
  });

  return (
    <aside className="flex h-full w-[330px] flex-none flex-col border-l border-slate-200 bg-white">
      {/* 區塊標頭 */}
      <header className="border-b border-slate-200 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="text-brand-500">
            <Icon name={def.icon} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <TextInput
              value={block.name}
              onChange={(v) => dispatch({ type: 'rename', blockId: block.id, name: v })}
            />
          </div>
        </div>
        <p className="mt-1 text-[11px] text-slate-400">{def.label}</p>
      </header>

      {/* 顯示設定 */}
      <div className="border-b border-slate-200 px-3 py-2">
        <Toggle
          label="在正式網站顯示此區塊"
          checked={block.visible}
          onChange={() => dispatch({ type: 'toggleVisible', blockId: block.id })}
        />
        <p className="mb-1 mt-2 text-[11px] font-semibold tracking-wide text-slate-500">分裝置顯示</p>
        <div className="flex gap-1">
          {(
            [
              { d: 'desktop' as Device, label: '桌機', icon: 'grid' },
              { d: 'tablet' as Device, label: '平板', icon: 'file' },
              { d: 'mobile' as Device, label: '手機', icon: 'phone' },
            ]
          ).map((o) => (
            <button
              key={o.d}
              type="button"
              onClick={() => dispatch({ type: 'toggleDevice', blockId: block.id, device: o.d })}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                block.showOn[o.d]
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-400'
              }`}
              title={`${o.label}版${block.showOn[o.d] ? '顯示中，點擊隱藏' : '已隱藏，點擊顯示'}`}
            >
              <Icon name={o.icon} size={12} />
              {o.label}
            </button>
          ))}
        </div>
        <Toggle
          label="鎖定區塊"
          hint="鎖定後無法在畫布拖曳、刪除，避免誤動"
          checked={block.locked}
          onChange={() => dispatch({ type: 'toggleLock', blockId: block.id })}
        />
      </div>

      {/* 內容 / 樣式切換 */}
      <div className="border-b border-slate-200 p-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'content' as const, label: '內容' },
            { value: 'style' as const, label: '樣式' },
          ]}
        />
      </div>

      <div className="cd-thin flex-1 overflow-auto p-3">
        {tab === 'content' ? (
          <FieldList fields={BLOCK_FIELDS[block.type]} ctx={makeCtx(basePath)} />
        ) : (
          <FieldList fields={STYLE_FIELDS} ctx={makeCtx(`blocks.${blockIndex}`)} />
        )}
      </div>

      <footer className="border-t border-slate-200 p-2">
        <div className="flex gap-1.5">
          <Button size="sm" icon="file" full onClick={() => dispatch({ type: 'duplicate', blockId: block.id })}>
            複製
          </Button>
          <Button
            size="sm"
            variant="danger"
            icon="plus"
            full
            disabled={block.locked}
            onClick={() => {
              if (confirm(`確定要刪除「${block.name}」區塊嗎？\n可用 Undo（Ctrl/⌘ + Z）復原。`)) {
                dispatch({ type: 'remove', blockId: block.id });
              }
            }}
          >
            刪除
          </Button>
        </div>
      </footer>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* 全站主題（沒有選取區塊時顯示）                                       */
/* ------------------------------------------------------------------ */

function ThemePanel({ doc, dispatch }: { doc: PageDoc; dispatch: (a: Action) => void }) {
  const ctx: FieldContext = {
    basePath: 'theme',
    root: doc,
    device: 'desktop',
    onChange: (abs, value, coalesceKey) => dispatch({ type: 'patchDoc', path: abs, value, coalesceKey }),
    onListAdd: () => undefined,
    onListRemove: () => undefined,
    onListDuplicate: () => undefined,
    onListMove: () => undefined,
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <Panel title="全站配色與字型" defaultOpen>
        <Alert tone="info">這組設定會套用到整個首頁，個別區塊仍可自行覆寫。</Alert>
        <FieldList
          fields={[
            { kind: 'color', path: 'primary', label: '主色（按鈕、價格）' },
            { kind: 'color', path: 'primaryDark', label: '主色（深）' },
            { kind: 'color', path: 'secondary', label: '輔色' },
            { kind: 'color', path: 'accent', label: '強調色' },
            { kind: 'color', path: 'text', label: '文字顏色' },
            { kind: 'color', path: 'textMuted', label: '次要文字顏色' },
            { kind: 'color', path: 'bg', label: '頁面背景' },
            { kind: 'color', path: 'bgAlt', label: '交錯背景' },
            { kind: 'color', path: 'border', label: '分隔線顏色' },
            {
              kind: 'select',
              path: 'fontFamily',
              label: '網站字型',
              options: [
                { value: '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif', label: '黑體（預設）' },
                { value: '"Noto Serif TC","Songti TC","PMingLiU",serif', label: '明體' },
                { value: 'system-ui,-apple-system,"Segoe UI",sans-serif', label: '系統預設' },
              ],
            },
            { kind: 'number', path: 'radius', label: '預設圓角', min: 0, max: 60, suffix: 'px' },
            { kind: 'number', path: 'containerWidth', label: '內容最大寬度', min: 600, max: 2400, suffix: 'px' },
          ]}
          ctx={ctx}
        />
      </Panel>
    </div>
  );
}

/** 首頁 SEO 設定（由編輯器工具列開啟） */
export function SeoFields({ doc, dispatch }: { doc: PageDoc; dispatch: (a: Action) => void }) {
  const ctx: FieldContext = {
    basePath: 'seo',
    root: doc,
    device: 'desktop',
    onChange: (abs, value, coalesceKey) => dispatch({ type: 'patchDoc', path: abs, value, coalesceKey }),
    onListAdd: () => undefined,
    onListRemove: () => undefined,
    onListDuplicate: () => undefined,
    onListMove: () => undefined,
  };

  const title = getAt<string>(doc, 'seo.title') ?? '';
  const description = getAt<string>(doc, 'seo.description') ?? '';

  return (
    <div className="space-y-3">
      <Alert tone="info">
        這裡只填寫你已經確認的內容。系統不會自行產生品牌文案或營業資訊。
      </Alert>
      <FieldList
        fields={[
          { kind: 'text', path: 'title', label: '頁面標題 (Title)', hint: '建議 15–30 字，放最重要的關鍵字' },
          { kind: 'textarea', path: 'description', label: '頁面說明 (Meta Description)', rows: 3, hint: '建議 70–120 字' },
          { kind: 'text', path: 'keywords', label: '關鍵字（以逗號分隔）' },
          { kind: 'image', path: 'ogImage', label: '社群分享圖 (OG Image)', hint: '建議 1200 × 630' },
          { kind: 'text', path: 'canonical', label: 'Canonical 網址（留空＝自動）' },
          { kind: 'bool', path: 'noindex', label: '不要被搜尋引擎收錄', hint: '網站還沒準備公開時可以先打開' },
        ]}
        ctx={ctx}
      />
      <Field label="搜尋結果預覽">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="truncate text-[13px] text-emerald-700">example.com</p>
          <p className="truncate text-[17px] leading-snug text-blue-800">{title || '（尚未填寫標題）'}</p>
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-slate-600">
            {description || '（尚未填寫說明）'}
          </p>
        </div>
      </Field>
      <p className="text-[11px] text-slate-400">
        標題 {title.length} 字　／　說明 {description.length} 字
      </p>
    </div>
  );
}
