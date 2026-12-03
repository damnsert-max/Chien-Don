/**
 * 編輯器左欄：元件庫 + 首頁區塊結構
 * 區塊可拖曳排序、複製、刪除、顯示／隱藏、改名、鎖定。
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
import { Icon } from '@shared/icons';
import { BLOCK_GROUPS, BLOCK_LIST, getDef } from '../../blocks/registry';
import { Button, IconButton, Segmented, TextInput } from '../ui';
import type { Action } from './store';
import type { Block, BlockType, Device, PageDoc } from '@shared/types';
import { effectiveVisibility, isHiddenEverywhere } from '@shared/style';
import { blockAvailability } from '../../blocks/registry';

export function LeftPanel({
  doc,
  selectedId,
  device,
  dispatch,
}: {
  doc: PageDoc;
  selectedId: string | null;
  device: Device;
  dispatch: (a: Action) => void;
}) {
  const [tab, setTab] = useState<'tree' | 'library'>('tree');

  return (
    <aside className="flex h-full w-[282px] flex-none flex-col border-r border-slate-200 bg-white">
      <div className="border-b border-slate-200 p-2">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'tree' as const, label: '區塊結構', icon: 'menu' },
            { value: 'library' as const, label: '元件庫', icon: 'plus' },
          ]}
        />
      </div>

      {tab === 'tree' ? (
        <BlockTree doc={doc} selectedId={selectedId} device={device} dispatch={dispatch} onWantAdd={() => setTab('library')} />
      ) : (
        <ComponentLibrary doc={doc} dispatch={dispatch} onAdded={() => setTab('tree')} />
      )}
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* 區塊結構                                                            */
/* ------------------------------------------------------------------ */

function BlockTree({
  doc,
  selectedId,
  device,
  dispatch,
  onWantAdd,
}: {
  doc: PageDoc;
  selectedId: string | null;
  device: Device;
  dispatch: (a: Action) => void;
  onWantAdd: () => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const onDragEnd = (e: DragEndEvent) => {
    const ids = doc.blocks.map((b) => b.id);
    const from = ids.indexOf(String(e.active.id));
    const to = e.over ? ids.indexOf(String(e.over.id)) : -1;
    if (from < 0 || to < 0 || from === to) return;
    dispatch({ type: 'move', from, to });
  };

  return (
    <>
      <div className="cd-thin flex-1 overflow-auto p-2">
        {doc.blocks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center">
            <p className="text-xs text-slate-500">首頁目前沒有任何區塊</p>
            <Button size="xs" variant="primary" icon="plus" className="mt-2" onClick={onWantAdd}>
              從元件庫新增
            </Button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis, restrictToParentElement]}
            onDragEnd={onDragEnd}
          >
            <SortableContext items={doc.blocks.map((b) => b.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-1">
                {doc.blocks.map((b, i) => (
                  <TreeRow
                    key={b.id}
                    block={b}
                    index={i}
                    total={doc.blocks.length}
                    selected={b.id === selectedId}
                    device={device}
                    dispatch={dispatch}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="border-t border-slate-200 p-2">
        <Button variant="primary" icon="plus" full onClick={onWantAdd}>
          新增區塊
        </Button>
      </div>
    </>
  );
}

function TreeRow({
  block,
  index,
  total,
  selected,
  device,
  dispatch,
}: {
  block: Block;
  index: number;
  total: number;
  selected: boolean;
  device: Device;
  dispatch: (a: Action) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    disabled: block.locked,
  });
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(block.name);
  const def = getDef(block.type);

  const avail = effectiveVisibility(block, blockAvailability(block));
  const hiddenHere = !avail[device];
  const hiddenAll = isHiddenEverywhere(avail);
  const autoHidden = block.visible && block.showOn[device] && hiddenHere;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-dragging={isDragging}
      className={`cd-tree-item rounded-lg border transition ${
        selected ? 'border-brand-400 bg-brand-50/60' : 'border-slate-200 bg-white hover:border-slate-300'
      } ${isDragging ? 'opacity-60 shadow-lg' : ''}`}
    >
      <div className="flex items-center gap-0.5 px-1 py-1.5">
        <button
          type="button"
          className={`px-1 ${block.locked ? 'cursor-not-allowed text-slate-200' : 'cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing'}`}
          title={block.locked ? '已鎖定，無法拖曳' : '拖曳調整順序'}
          {...attributes}
          {...listeners}
        >
          <Icon name="menu" size={13} />
        </button>

        <span className={`flex-none ${hiddenAll ? 'text-slate-300' : 'text-slate-400'}`}>
          <Icon name={def.icon} size={14} />
        </span>

        {renaming ? (
          <span className="min-w-0 flex-1 px-1">
            <TextInput
              value={name}
              autoFocus
              onChange={setName}
              onEnter={() => {
                dispatch({ type: 'rename', blockId: block.id, name: name.trim() || def.label });
                setRenaming(false);
              }}
            />
          </span>
        ) : (
          <button
            type="button"
            onClick={() => !block.locked && dispatch({ type: 'select', id: block.id })}
            onDoubleClick={() => setRenaming(true)}
            className="min-w-0 flex-1 px-1 text-left"
            title={`${def.label}　（雙擊可改名）`}
          >
            <span
              className={`block truncate text-xs font-medium ${
                hiddenAll ? 'text-slate-400 line-through' : hiddenHere ? 'text-slate-400' : 'text-slate-700'
              }`}
            >
              {block.name}
            </span>
          </button>
        )}

        {renaming ? (
          <IconButton
            icon="check"
            label="完成改名"
            onClick={() => {
              dispatch({ type: 'rename', blockId: block.id, name: name.trim() || def.label });
              setRenaming(false);
            }}
          />
        ) : (
          <>
            {block.locked && (
              <span className="px-0.5 text-slate-400" title="已鎖定">
                <Icon name="shield" size={12} />
              </span>
            )}
            <IconButton
              icon={block.visible ? 'check' : 'plus'}
              label={block.visible ? '目前顯示，點擊隱藏' : '目前隱藏，點擊顯示'}
              active={block.visible}
              onClick={() => dispatch({ type: 'toggleVisible', blockId: block.id })}
            />
            <RowMenu block={block} index={index} total={total} dispatch={dispatch} />
          </>
        )}
      </div>

      {(hiddenHere || autoHidden) && (
        <p className="px-2 pb-1.5 text-[10px] leading-snug text-slate-400">
          {!block.visible
            ? '整個區塊已隱藏，正式網站不會顯示'
            : autoHidden
              ? '此區塊目前沒有可顯示的內容，該裝置會自動隱藏'
              : `已設定在${device === 'desktop' ? '桌機' : device === 'tablet' ? '平板' : '手機'}版隱藏`}
        </p>
      )}
    </div>
  );
}

function RowMenu({
  block,
  index,
  total,
  dispatch,
}: {
  block: Block;
  index: number;
  total: number;
  dispatch: (a: Action) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <IconButton icon="settings" label="更多操作" onClick={() => setOpen((v) => !v)} active={open} />
      {open && (
        <>
          <span className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <span className="absolute right-0 top-7 z-30 block w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
            {[
              {
                label: '往上移',
                icon: 'arrowUp',
                disabled: index === 0,
                run: () => dispatch({ type: 'move', from: index, to: index - 1 }),
              },
              {
                label: '往下移',
                icon: 'arrowRight',
                disabled: index === total - 1,
                run: () => dispatch({ type: 'move', from: index, to: index + 1 }),
              },
              { label: '複製區塊', icon: 'file', run: () => dispatch({ type: 'duplicate', blockId: block.id }) },
              {
                label: block.locked ? '解除鎖定' : '鎖定區塊',
                icon: 'shield',
                run: () => dispatch({ type: 'toggleLock', blockId: block.id }),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={item.disabled}
                onClick={() => {
                  item.run();
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-35"
              >
                <Icon name={item.icon} size={13} />
                {item.label}
              </button>
            ))}
            <span className="my-1 block h-px bg-slate-100" />
            <button
              type="button"
              disabled={block.locked}
              onClick={() => {
                if (confirm(`確定要刪除「${block.name}」區塊嗎？\n刪除後可用 Undo（Ctrl/⌘ + Z）復原。`)) {
                  dispatch({ type: 'remove', blockId: block.id });
                }
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50 disabled:opacity-35"
            >
              <Icon name="plus" size={13} />
              刪除區塊
            </button>
          </span>
        </>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 元件庫                                                              */
/* ------------------------------------------------------------------ */

function ComponentLibrary({
  doc,
  dispatch,
  onAdded,
}: {
  doc: PageDoc;
  dispatch: (a: Action) => void;
  onAdded: () => void;
}) {
  const used = new Set(doc.blocks.map((b) => b.type));

  const add = (type: BlockType) => {
    dispatch({ type: 'addBlock', blockType: type });
    onAdded();
  };

  return (
    <div className="cd-thin flex-1 overflow-auto p-2">
      <p className="mb-2 px-1 text-[11px] leading-relaxed text-slate-400">
        點擊即可加到首頁最下方，之後可以拖曳調整順序。
      </p>
      {BLOCK_GROUPS.map((group) => {
        const list = BLOCK_LIST.filter((d) => d.group === group);
        if (!list.length) return null;
        return (
          <div key={group} className="mb-3">
            <p className="mb-1.5 px-1 text-[11px] font-bold tracking-wide text-slate-500">{group}</p>
            <div className="space-y-1">
              {list.map((d) => {
                const blocked = Boolean(d.singleton && used.has(d.type));
                return (
                  <button
                    key={d.type}
                    type="button"
                    disabled={blocked}
                    onClick={() => add(d.type)}
                    title={blocked ? `${d.label} 已存在，每個頁面只需要一個` : d.hint}
                    className="flex w-full items-start gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-brand-400 hover:bg-brand-50/40 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-white"
                  >
                    <span className="mt-0.5 flex-none text-brand-500">
                      <Icon name={d.icon} size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-slate-800">
                        {d.label}
                        {blocked && <span className="ml-1 font-normal text-slate-400">（已存在）</span>}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">{d.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
