/**
 * 編輯橋接 (Editor Bridge)
 *
 * 同一組區塊元件同時被「正式網站」與「後台編輯器畫布」使用，
 * 確保畫布所見 = 正式網站所見（真正的 WYSIWYG）。
 *
 * 正式網站：沒有 Provider → mode = 'site'，所有編輯互動自動消失。
 * 編輯器：  包上 Provider → 文字可點擊編輯、圖片可點擊更換。
 */
import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Device, Product, ProductCategory, NewsPost, SiteSettings } from '@shared/types';

export interface EditorBridge {
  /** 預覽模式時為 false，行為完全等同正式網站 */
  editing: boolean;
  device: Device;
  selectedBlockId: string | null;
  /** 目前選取的子元素路徑（例如 buttons.2） */
  selectedPath: string | null;
  selectBlock(blockId: string, path?: string | null): void;
  /** 修改某區塊的 props 欄位 */
  patch(blockId: string, path: string, value: unknown): void;
  /** 開啟素材庫挑選圖片，選完後寫回 path */
  pickImage(blockId: string, path: string): void;
}

export interface SiteData {
  settings: SiteSettings;
  products: Product[];
  categories: ProductCategory[];
  news: NewsPost[];
}

/**
 * 這個頁面在「正式網站上」真正會輸出的錨點（#products、#news…）。
 *
 * 區塊被隱藏時它的 <section id> 就不存在，指向它的選單連結會變成
 * 點了沒反應的死連結。有了這份清單，元件才能把失效的連結藏起來，
 * 後台也才能在發布前就警告。
 */
const AnchorsCtx = createContext<ReadonlySet<string>>(new Set<string>());

const BridgeCtx = createContext<EditorBridge | null>(null);
const DataCtx = createContext<SiteData | null>(null);
const BlockIdCtx = createContext<string>('');

export function EditorBridgeProvider({
  value,
  children,
}: {
  value: EditorBridge;
  children: ReactNode;
}) {
  return <BridgeCtx.Provider value={value}>{children}</BridgeCtx.Provider>;
}

export function SiteDataProvider({ value, children }: { value: SiteData; children: ReactNode }) {
  return <DataCtx.Provider value={value}>{children}</DataCtx.Provider>;
}

export function AnchorsProvider({
  value,
  children,
}: {
  value: ReadonlySet<string>;
  children: ReactNode;
}) {
  return <AnchorsCtx.Provider value={value}>{children}</AnchorsCtx.Provider>;
}

export function BlockIdProvider({ id, children }: { id: string; children: ReactNode }) {
  return <BlockIdCtx.Provider value={id}>{children}</BlockIdCtx.Provider>;
}

export const useBridge = (): EditorBridge | null => useContext(BridgeCtx);
export const useSiteData = (): SiteData | null => useContext(DataCtx);
export const useBlockId = (): string => useContext(BlockIdCtx);
export const useAnchors = (): ReadonlySet<string> => useContext(AnchorsCtx);

/** 目前是否處於「可直接編輯」狀態 */
export function useEditing(): boolean {
  const b = useBridge();
  return Boolean(b?.editing);
}

/** 目前模擬 / 實際的裝置（正式網站由 CSS media query 處理，故回傳 desktop） */
export function useDevice(): Device {
  const b = useBridge();
  return b?.device ?? 'desktop';
}

/** 包好 blockId 的操作函式，方便區塊元件使用 */
export function useBlockEditor() {
  const bridge = useBridge();
  const blockId = useBlockId();
  return useMemo(
    () => ({
      editing: Boolean(bridge?.editing),
      device: bridge?.device ?? ('desktop' as Device),
      selected: bridge?.selectedBlockId === blockId,
      selectedPath: bridge?.selectedBlockId === blockId ? bridge.selectedPath : null,
      select: (path?: string | null) => bridge?.selectBlock(blockId, path ?? null),
      patch: (path: string, value: unknown) => bridge?.patch(blockId, path, value),
      pickImage: (path: string) => bridge?.pickImage(blockId, path),
    }),
    [bridge, blockId],
  );
}
