/**
 * 編輯器狀態管理
 *
 * 功能：
 *  - 區塊的新增 / 複製 / 刪除 / 排序 / 顯示切換 / 改名 / 鎖定
 *  - 任意欄位以 path 修改（例如 buttons.2.label）
 *  - Undo / Redo（以整份文件快照堆疊實作，行為可預期）
 *  - 自動儲存（有變更後延遲寫入後端）
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { deepClone, getAt, moveAt, setAt } from '@shared/path';
import { uid } from '@shared/id';
import { createBlock } from '../../blocks/registry';
import type { Block, BlockType, PageDoc } from '@shared/types';

const HISTORY_LIMIT = 80;
/** 連續輸入時，合併為同一筆 undo 的時間窗 */
const COALESCE_MS = 600;

export interface EditorState {
  doc: PageDoc;
  past: PageDoc[];
  future: PageDoc[];
  selectedId: string | null;
  selectedPath: string | null;
  /** 自上次儲存後是否有變更 */
  dirty: boolean;
  lastCommitAt: number;
  lastCommitKey: string;
}

export type Action =
  | { type: 'load'; doc: PageDoc; keepSelection?: boolean }
  | { type: 'select'; id: string | null; path?: string | null }
  | { type: 'patch'; blockId: string; path: string; value: unknown; coalesceKey?: string }
  | { type: 'patchDoc'; path: string; value: unknown; coalesceKey?: string }
  | { type: 'addBlock'; blockType: BlockType; index?: number }
  | { type: 'insertBlock'; block: Block; index?: number }
  | { type: 'duplicate'; blockId: string }
  | { type: 'remove'; blockId: string }
  | { type: 'move'; from: number; to: number }
  | { type: 'toggleVisible'; blockId: string }
  | { type: 'toggleDevice'; blockId: string; device: 'desktop' | 'tablet' | 'mobile' }
  | { type: 'toggleLock'; blockId: string }
  | { type: 'rename'; blockId: string; name: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'markSaved' };

const blockIndex = (doc: PageDoc, id: string): number => doc.blocks.findIndex((b) => b.id === id);

/** 寫入歷史並產生新狀態 */
function commit(state: EditorState, doc: PageDoc, coalesceKey = ''): EditorState {
  const now = Date.now();
  const canCoalesce =
    coalesceKey !== '' &&
    coalesceKey === state.lastCommitKey &&
    now - state.lastCommitAt < COALESCE_MS &&
    state.past.length > 0;

  const past = canCoalesce ? state.past : [...state.past, state.doc].slice(-HISTORY_LIMIT);

  return {
    ...state,
    doc,
    past,
    future: [],
    dirty: true,
    lastCommitAt: now,
    lastCommitKey: coalesceKey,
  };
}

export function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'load':
      return {
        doc: action.doc,
        past: [],
        future: [],
        selectedId: action.keepSelection ? state.selectedId : null,
        selectedPath: action.keepSelection ? state.selectedPath : null,
        dirty: false,
        lastCommitAt: 0,
        lastCommitKey: '',
      };

    case 'select':
      return { ...state, selectedId: action.id, selectedPath: action.path ?? null };

    case 'patch': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0) return state;
      const current = getAt(state.doc.blocks[i].props, action.path);
      if (current === action.value) return state;
      const nextProps = setAt(state.doc.blocks[i].props, action.path, action.value);
      const blocks = state.doc.blocks.slice();
      blocks[i] = { ...blocks[i], props: nextProps } as Block;
      return commit(
        state,
        { ...state.doc, blocks },
        action.coalesceKey ?? `patch:${action.blockId}:${action.path}`,
      );
    }

    case 'patchDoc': {
      const current = getAt(state.doc, action.path);
      if (current === action.value) return state;
      return commit(
        state,
        setAt(state.doc, action.path, action.value),
        action.coalesceKey ?? `doc:${action.path}`,
      );
    }

    case 'addBlock': {
      const block = createBlock(action.blockType, () => `b_${uid()}`);
      const blocks = state.doc.blocks.slice();
      const at = action.index === undefined ? blocks.length : Math.max(0, Math.min(action.index, blocks.length));
      blocks.splice(at, 0, block as Block);
      return { ...commit(state, { ...state.doc, blocks }), selectedId: block.id, selectedPath: null };
    }

    case 'insertBlock': {
      const blocks = state.doc.blocks.slice();
      const at = action.index === undefined ? blocks.length : Math.max(0, Math.min(action.index, blocks.length));
      blocks.splice(at, 0, action.block);
      return { ...commit(state, { ...state.doc, blocks }), selectedId: action.block.id, selectedPath: null };
    }

    case 'duplicate': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0) return state;
      const copy = deepClone(state.doc.blocks[i]);
      copy.id = `b_${uid()}`;
      copy.name = `${copy.name} 複本`;
      copy.locked = false;
      reassignIds(copy);
      const blocks = state.doc.blocks.slice();
      blocks.splice(i + 1, 0, copy);
      return { ...commit(state, { ...state.doc, blocks }), selectedId: copy.id, selectedPath: null };
    }

    case 'remove': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0 || state.doc.blocks[i].locked) return state;
      const blocks = state.doc.blocks.filter((b) => b.id !== action.blockId);
      return {
        ...commit(state, { ...state.doc, blocks }),
        selectedId: null,
        selectedPath: null,
      };
    }

    case 'move': {
      if (action.from === action.to) return state;
      const doc = moveAt(state.doc, 'blocks', action.from, action.to);
      return commit(state, doc);
    }

    case 'toggleVisible': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0) return state;
      const blocks = state.doc.blocks.slice();
      blocks[i] = { ...blocks[i], visible: !blocks[i].visible };
      return commit(state, { ...state.doc, blocks });
    }

    case 'toggleDevice': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0) return state;
      const blocks = state.doc.blocks.slice();
      const showOn = { ...blocks[i].showOn, [action.device]: !blocks[i].showOn[action.device] };
      blocks[i] = { ...blocks[i], showOn };
      return commit(state, { ...state.doc, blocks });
    }

    case 'toggleLock': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0) return state;
      const blocks = state.doc.blocks.slice();
      blocks[i] = { ...blocks[i], locked: !blocks[i].locked };
      return commit(state, { ...state.doc, blocks });
    }

    case 'rename': {
      const i = blockIndex(state.doc, action.blockId);
      if (i < 0) return state;
      const blocks = state.doc.blocks.slice();
      blocks[i] = { ...blocks[i], name: action.name.slice(0, 60) };
      return commit(state, { ...state.doc, blocks }, `rename:${action.blockId}`);
    }

    case 'undo': {
      if (!state.past.length) return state;
      const prev = state.past[state.past.length - 1];
      return {
        ...state,
        doc: prev,
        past: state.past.slice(0, -1),
        future: [state.doc, ...state.future].slice(0, HISTORY_LIMIT),
        dirty: true,
        lastCommitKey: '',
      };
    }

    case 'redo': {
      if (!state.future.length) return state;
      const next = state.future[0];
      return {
        ...state,
        doc: next,
        past: [...state.past, state.doc].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        dirty: true,
        lastCommitKey: '',
      };
    }

    case 'markSaved':
      return { ...state, dirty: false };

    default:
      return state;
  }
}

/** 複製區塊時，把內部所有 id 換新，避免重複 key */
function reassignIds(node: unknown): void {
  if (Array.isArray(node)) {
    for (const item of node) reassignIds(item);
    return;
  }
  if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>;
    for (const [k, v] of Object.entries(o)) {
      if (k === 'id' && typeof v === 'string' && v) {
        o.id = `${v.split('_')[0] || 'x'}_${uid()}`;
      } else {
        reassignIds(v);
      }
    }
  }
}

export const initialState = (doc: PageDoc): EditorState => ({
  doc,
  past: [],
  future: [],
  selectedId: null,
  selectedPath: null,
  dirty: false,
  lastCommitAt: 0,
  lastCommitKey: '',
});

/* ------------------------------------------------------------------ */
/* 自動儲存                                                            */
/* ------------------------------------------------------------------ */

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function useAutosave(
  doc: PageDoc,
  dirty: boolean,
  save: (doc: PageDoc) => Promise<void>,
  onSaved: () => void,
  enabled = true,
  delayMs = 2500,
) {
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string>('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef(false);
  const latest = useRef(doc);
  latest.current = doc;

  const run = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setStatus('saving');
    setError('');
    try {
      await save(latest.current);
      setStatus('saved');
      setSavedAt(new Date());
      onSaved();
    } catch (e) {
      setStatus('error');
      setError(e instanceof Error ? e.message : '儲存失敗');
    } finally {
      inflight.current = false;
    }
  }, [save, onSaved]);

  useEffect(() => {
    if (!enabled || !dirty) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void run(), delayMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [doc, dirty, enabled, delayMs, run]);

  // 離開頁面前提醒尚未儲存
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  return { status, savedAt, error, saveNow: run };
}

/** 封裝好的編輯器 hook */
export function useEditorStore(initialDoc: PageDoc) {
  const [state, dispatch] = useReducer(reducer, initialDoc, initialState);

  const selectedBlock = useMemo(
    () => state.doc.blocks.find((b) => b.id === state.selectedId) ?? null,
    [state.doc.blocks, state.selectedId],
  );

  return { state, dispatch, selectedBlock };
}
