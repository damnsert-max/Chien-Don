/**
 * 編輯器中欄：即時視覺化畫布
 *
 * 畫布直接使用前台的區塊元件與樣式引擎，所以呈現結果等同正式網站。
 * 以 .cv-desktop / .cv-tablet / .cv-mobile 模擬裝置寬度，
 * 讓響應式設定不需要真的縮放瀏覽器視窗就能檢視。
 */
import { useMemo } from 'react';
import { PageRenderer } from '../../blocks/renderer';
import { EditorBridgeProvider, SiteDataProvider, type SiteData } from '../../blocks/context';
import { DEVICE_WIDTH } from '@shared/style';
import { getDef } from '../../blocks/registry';
import { Icon } from '@shared/icons';
import type { Device, PageDoc } from '@shared/types';
import type { Action } from './store';

export function Canvas({
  doc,
  device,
  zoom,
  editing,
  selectedId,
  selectedPath,
  siteData,
  dispatch,
  onPickImage,
}: {
  doc: PageDoc;
  device: Device;
  zoom: number;
  /** false = 預覽模式，行為與正式網站相同（隱藏的區塊真的不見） */
  editing: boolean;
  selectedId: string | null;
  selectedPath: string | null;
  siteData: SiteData;
  dispatch: (a: Action) => void;
  onPickImage: (blockId: string, path: string) => void;
}) {
  const bridge = useMemo(
    () => ({
      editing,
      device,
      selectedBlockId: selectedId,
      selectedPath,
      selectBlock: (blockId: string, path?: string | null) =>
        dispatch({ type: 'select', id: blockId, path: path ?? null }),
      patch: (blockId: string, path: string, value: unknown) =>
        dispatch({ type: 'patch', blockId, path, value }),
      pickImage: onPickImage,
    }),
    [editing, device, selectedId, selectedPath, dispatch, onPickImage],
  );

  const width = DEVICE_WIDTH[device];

  return (
    <div className="cd-canvas-scroll cd-thin flex-1">
      <div className="flex px-6 py-6">
        <div
          className="cd-canvas-frame"
          // 用 CSS zoom 而不是 transform scale：zoom 會重新排版，
          // 捲動範圍與空白區域才會正確，不會留下多餘留白
          style={{ width, zoom: zoom === 1 ? undefined : zoom }}
        >
          <div className={`cd-site cd-canvas cv-${device}`}>
            <SiteDataProvider value={siteData}>
              <EditorBridgeProvider value={bridge}>
                <PageRenderer
                  doc={doc}
                  cssMode="editor"
                  renderHidden={editing}
                  wrapBlock={
                    editing
                      ? (block, node, info) => (
                          <div
                            className="cd-blockwrap"
                            data-selected={block.id === selectedId}
                            data-hidden={!info.availability[device]}
                            onPointerDown={(e) => {
                              // 點空白處選取整個區塊；點到文字 / 圖片時由元件自己處理
                              const t = e.target as HTMLElement;
                              if (t.closest('[data-cd-path]')) return;
                              if (!block.locked) dispatch({ type: 'select', id: block.id, path: null });
                            }}
                          >
                            <span className="cd-blocktag">
                              <Icon name={getDef(block.type).icon} size={11} />
                              {block.name}
                              {!info.availability[device] && '（此裝置不顯示）'}
                              {block.locked && '　🔒'}
                            </span>
                            {node}
                          </div>
                        )
                      : undefined
                  }
                />
              </EditorBridgeProvider>
            </SiteDataProvider>
          </div>
        </div>
      </div>
    </div>
  );
}

export const DEVICE_LABEL: Record<Device, string> = {
  desktop: '桌機版',
  tablet: '平板版',
  mobile: '手機版',
};
