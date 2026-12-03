/**
 * 首頁視覺化編輯器（三欄式）
 *
 * 左：元件庫 / 區塊結構　中：即時畫布　右：元件設定
 * 工具列：裝置切換、縮放、預覽、Undo/Redo、儲存草稿、發布、版本紀錄
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Badge, Button, IconButton, Modal, Segmented, Spinner, TextArea } from '../ui';
import { Icon } from '@shared/icons';
import { LeftPanel } from './LeftPanel';
import { Canvas, DEVICE_LABEL } from './Canvas';
import { RightPanel, SeoFields } from './RightPanel';
import { PickerProvider, usePickers } from './pickers';
import { useAutosave, useEditorStore } from './store';
import type { SiteData } from '../../blocks/context';
import { defaultSiteSettings } from '@shared/defaults';
import type { Device, PageDoc, PageVersion } from '@shared/types';

const ZOOMS = [0.5, 0.75, 1];

export default function Editor({ slug = 'home' }: { slug?: string }) {
  const [loaded, setLoaded] = useState<PageDoc | null>(null);
  const [loadError, setLoadError] = useState('');
  const [siteData, setSiteData] = useState<SiteData>({
    settings: defaultSiteSettings(),
    products: [],
    categories: [],
    news: [],
  });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [draft, products, categories, news, settings] = await Promise.all([
          api.getDraft(slug),
          api.listProducts().catch(() => ({ products: [] })),
          api.listCategories().catch(() => ({ categories: [] })),
          api.listNews().catch(() => ({ news: [] })),
          api.getSettings().catch(() => ({ settings: defaultSiteSettings() })),
        ]);
        if (!alive) return;
        setSiteData({
          settings: settings.settings,
          products: products.products,
          categories: categories.categories,
          news: news.news,
        });
        setLoaded(draft.doc);
      } catch (e) {
        if (alive) setLoadError(e instanceof ApiError ? e.message : '載入失敗');
      }
    })();
    return () => {
      alive = false;
    };
  }, [slug]);

  if (loadError) {
    return (
      <div className="p-6">
        <Alert tone="error">{loadError}</Alert>
      </div>
    );
  }
  if (!loaded) return <Spinner label="載入編輯器…" />;

  return (
    <PickerProvider>
      <EditorInner slug={slug} initialDoc={loaded} siteData={siteData} />
    </PickerProvider>
  );
}

function EditorInner({
  slug,
  initialDoc,
  siteData,
}: {
  slug: string;
  initialDoc: PageDoc;
  siteData: SiteData;
}) {
  const { state, dispatch, selectedBlock } = useEditorStore(initialDoc);
  const [device, setDevice] = useState<Device>('desktop');
  const [zoom, setZoom] = useState(1);
  const [previewMode, setPreviewMode] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [showSeo, setShowSeo] = useState(false);
  const [publishNote, setPublishNote] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const pickers = usePickers();

  const blockIndex = useMemo(
    () => state.doc.blocks.findIndex((b) => b.id === state.selectedId),
    [state.doc.blocks, state.selectedId],
  );

  /* ---------------- 自動儲存 ---------------- */
  const save = useCallback(
    async (doc: PageDoc) => {
      await api.saveDraft(slug, doc, true);
    },
    [slug],
  );
  const onSaved = useCallback(() => dispatch({ type: 'markSaved' }), [dispatch]);
  const autosave = useAutosave(state.doc, state.dirty, save, onSaved, true, 2500);

  /* ---------------- 畫布圖片挑選 ---------------- */
  const onPickImage = useCallback(
    (blockId: string, path: string) => {
      const block = state.doc.blocks.find((b) => b.id === blockId);
      const current = block
        ? (path.split('.').reduce<unknown>((acc, k) => (acc as Record<string, unknown>)?.[k], block.props) as
            | { url?: string; alt?: string; focalX?: number; focalY?: number }
            | null)
        : null;
      pickers.pickImage(
        (ref) => dispatch({ type: 'patch', blockId, path, value: ref }),
        current && current.url ? { id: null, url: current.url, alt: current.alt ?? '' } : null,
      );
    },
    [state.doc.blocks, dispatch, pickers],
  );

  /* ---------------- 鍵盤快捷鍵 ---------------- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing =
        t &&
        (t.isContentEditable ||
          ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        dispatch({ type: 'redo' });
        return;
      }
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void autosave.saveNow();
        setToast('已儲存草稿');
        return;
      }
      if (typing) return;
      if (e.key === 'Escape') dispatch({ type: 'select', id: null });
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedId) {
        const b = state.doc.blocks.find((x) => x.id === state.selectedId);
        if (b && !b.locked) {
          e.preventDefault();
          dispatch({ type: 'remove', blockId: state.selectedId });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, autosave, state.selectedId, state.doc.blocks]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  /* ---------------- 發布 ---------------- */
  const doPublish = async () => {
    setPublishing(true);
    setPublishError('');
    try {
      // 先把草稿存起來，再發布，確保發布的就是眼前看到的內容
      await api.saveDraft(slug, state.doc, true);
      const res = await api.publish(slug, state.doc, publishNote);
      dispatch({ type: 'markSaved' });
      setPublishedAt(res.publishedAt);
      setShowPublish(false);
      setPublishNote('');
      setToast('已發布到正式網站');
    } catch (e) {
      // 發布失敗時後端不會動到原本的正式版本
      setPublishError(e instanceof ApiError ? e.message : '發布失敗，正式網站仍維持原本的版本');
    } finally {
      setPublishing(false);
    }
  };

  const saveStatusText =
    autosave.status === 'saving'
      ? '儲存中…'
      : autosave.status === 'error'
        ? `儲存失敗：${autosave.error}`
        : state.dirty
          ? '有未儲存的變更'
          : autosave.savedAt
            ? `草稿已儲存 ${autosave.savedAt.toLocaleTimeString('zh-TW', { hour12: false })}`
            : '草稿已是最新';

  return (
    <div className="flex h-full flex-col">
      {/* ---------------- 工具列 ---------------- */}
      <header className="flex flex-none items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <a href="/admin" className="flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-brand-600">
          <Icon name="arrowRight" size={14} style={{ transform: 'rotate(180deg)' }} />
          後台
        </a>
        <span className="h-5 w-px bg-slate-200" />
        <h1 className="text-sm font-bold text-slate-800">首頁視覺化編輯器</h1>

        <div className="ml-2 flex items-center gap-1">
          <IconButton icon="arrowUp" label="復原（Ctrl/⌘ + Z）" disabled={!state.past.length} onClick={() => dispatch({ type: 'undo' })} />
          <IconButton
            icon="arrowRight"
            label="重做（Ctrl/⌘ + Shift + Z）"
            disabled={!state.future.length}
            onClick={() => dispatch({ type: 'redo' })}
          />
        </div>

        <div className="mx-2 w-[200px]">
          <Segmented
            value={device}
            onChange={setDevice}
            options={[
              { value: 'desktop' as Device, label: '桌機', icon: 'grid' },
              { value: 'tablet' as Device, label: '平板', icon: 'file' },
              { value: 'mobile' as Device, label: '手機', icon: 'phone' },
            ]}
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-1 py-0.5">
          {ZOOMS.map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setZoom(z)}
              className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition ${
                zoom === z ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {Math.round(z * 100)}%
            </button>
          ))}
        </div>

        <div className="flex-1" />

        <span className={`text-[11px] ${autosave.status === 'error' ? 'text-red-600' : 'text-slate-400'}`}>
          {saveStatusText}
        </span>

        <Button
          size="sm"
          icon={previewMode ? 'settings' : 'search'}
          onClick={() => {
            setPreviewMode((v) => !v);
            dispatch({ type: 'select', id: null });
          }}
          title="預覽模式下隱藏的區塊會真的看不到，行為與正式網站相同"
        >
          {previewMode ? '結束預覽' : '預覽'}
        </Button>
        <Button size="sm" icon="globe" onClick={() => setShowSeo(true)}>
          SEO
        </Button>
        <Button size="sm" icon="calendar" onClick={() => setShowVersions(true)}>
          版本
        </Button>
        <Button size="sm" icon="download" onClick={() => void autosave.saveNow()}>
          儲存草稿
        </Button>
        <Button size="sm" variant="success" icon="check" onClick={() => setShowPublish(true)}>
          發布
        </Button>
      </header>

      {/* ---------------- 三欄 ---------------- */}
      <div className="flex min-h-0 flex-1">
        {!previewMode && (
          <LeftPanel doc={state.doc} selectedId={state.selectedId} device={device} dispatch={dispatch} />
        )}

        <main className="flex min-w-0 flex-1 flex-col">
          {previewMode && (
            <div className="flex flex-none items-center gap-2 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[12px] text-amber-800">
              <Icon name="info" size={14} />
              預覽模式：目前呈現的就是{DEVICE_LABEL[device]}訪客會看到的樣子（隱藏的區塊不會顯示）。
              <span className="flex-1" />
              <button type="button" className="font-semibold underline" onClick={() => setPreviewMode(false)}>
                回到編輯
              </button>
            </div>
          )}
          <Canvas
            doc={state.doc}
            device={device}
            zoom={zoom}
            editing={!previewMode}
            selectedId={state.selectedId}
            selectedPath={state.selectedPath}
            siteData={siteData}
            dispatch={dispatch}
            onPickImage={onPickImage}
          />
        </main>

        {!previewMode && (
          <RightPanel
            doc={state.doc}
            block={selectedBlock}
            blockIndex={blockIndex}
            selectedPath={state.selectedPath}
            device={device}
            categories={siteData.categories}
            dispatch={dispatch}
          />
        )}
      </div>

      {/* ---------------- 發布確認 ---------------- */}
      <Modal
        open={showPublish}
        onClose={() => setShowPublish(false)}
        title="發布到正式網站"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowPublish(false)}>
              取消
            </Button>
            <Button variant="success" icon="check" disabled={publishing} onClick={() => void doPublish()}>
              {publishing ? '發布中…' : '確認發布'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="warn">
            發布後，所有訪客看到的首頁會立即更新成目前編輯的內容。發布前會自動建立一個版本紀錄，
            之後可以隨時還原。
          </Alert>
          <ul className="space-y-1 text-[13px] text-slate-600">
            <li>・區塊數量：{state.doc.blocks.length} 個（其中 {state.doc.blocks.filter((b) => !b.visible).length} 個已隱藏）</li>
            <li>・你是否已檢查過手機版？建議先切到「手機」確認一次。</li>
          </ul>
          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-500">版本備註（選填）</span>
            <TextArea value={publishNote} onChange={setPublishNote} rows={2} placeholder="例如：更新主視覺與快速連結" />
          </label>
          {publishError && <Alert tone="error">{publishError}</Alert>}
        </div>
      </Modal>

      {/* ---------------- 版本紀錄 ---------------- */}
      <VersionsModal
        open={showVersions}
        slug={slug}
        onClose={() => setShowVersions(false)}
        onRestored={(doc, label) => {
          dispatch({ type: 'load', doc });
          setShowVersions(false);
          setToast(`已載入「${label}」到草稿，確認後請按發布`);
        }}
      />

      {/* ---------------- SEO ---------------- */}
      <Modal open={showSeo} onClose={() => setShowSeo(false)} title="首頁 SEO 設定">
        <SeoFields doc={state.doc} dispatch={dispatch} />
      </Modal>

      {toast && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-[300] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-xl">
          {toast}
        </div>
      )}
      {publishedAt && (
        <span className="hidden" data-testid="published-at">
          {publishedAt}
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 版本紀錄                                                            */
/* ------------------------------------------------------------------ */

function VersionsModal({
  open,
  slug,
  onClose,
  onRestored,
}: {
  open: boolean;
  slug: string;
  onClose: () => void;
  onRestored: (doc: PageDoc, label: string) => void;
}) {
  const [versions, setVersions] = useState<PageVersion[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const loadedFor = useRef(false);

  useEffect(() => {
    if (!open) {
      loadedFor.current = false;
      return;
    }
    if (loadedFor.current) return;
    loadedFor.current = true;
    setLoading(true);
    setError('');
    api
      .listVersions(slug)
      .then((res) => {
        setVersions(res.versions);
        setCurrentId(res.currentVersionId);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : '版本載入失敗'))
      .finally(() => setLoading(false));
  }, [open, slug]);

  const restore = async (v: PageVersion) => {
    if (!confirm(`要把「${v.label}」載入成目前的草稿嗎？\n\n這不會直接改動正式網站 —— 載入後你可以先檢查，確認無誤再按發布。`)) {
      return;
    }
    setBusy(v.id);
    try {
      const res = await api.restoreVersion(slug, v.id);
      onRestored(res.doc, res.restoredFrom);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '還原失敗');
    } finally {
      setBusy('');
    }
  };

  const kindLabel = (k: PageVersion['kind']) =>
    k === 'publish' ? '發布' : k === 'restore' ? '還原' : '自動快照';

  return (
    <Modal open={open} onClose={onClose} title="版本紀錄" wide>
      <div className="space-y-3">
        <Alert tone="info">
          每次發布都會自動留下一個版本。還原時會把該版本載入「草稿」，不會立刻改動正式網站，
          你可以檢查後再決定要不要發布。
        </Alert>
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : versions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">還沒有任何版本紀錄。</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2">版本</th>
                  <th className="px-3 py-2">類型</th>
                  <th className="px-3 py-2">操作者</th>
                  <th className="px-3 py-2">備註</th>
                  <th className="px-3 py-2 text-right">動作</th>
                </tr>
              </thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <span className="font-medium text-slate-800">{v.label}</span>
                      {v.id === currentId && (
                        <span className="ml-2">
                          <Badge tone="green">目前正式版</Badge>
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{kindLabel(v.kind)}</td>
                    <td className="px-3 py-2 text-slate-500">{v.createdByName || '—'}</td>
                    <td className="max-w-[220px] px-3 py-2 text-slate-500">
                      <span className="block truncate" title={v.note}>
                        {v.note || '—'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button size="xs" icon="arrowUp" disabled={busy === v.id} onClick={() => void restore(v)}>
                        {busy === v.id ? '還原中…' : '還原此版本'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
