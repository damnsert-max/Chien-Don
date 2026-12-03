/** 素材庫挑選器與圖示挑選器（以 Context 提供，任何欄位都能呼叫） */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '../api';
import { Alert, Button, EmptyState, IconButton, Modal, NumberInput, Spinner, TextInput } from '../ui';
import { Icon, ICON_GROUPS } from '@shared/icons';
import { placeholderUrl } from '@shared/placeholder';
import type { ImageRef, MediaItem } from '@shared/types';

/* ------------------------------------------------------------------ */
/* Context                                                            */
/* ------------------------------------------------------------------ */

interface PickerApi {
  pickImage(onPick: (ref: ImageRef | null) => void, current?: ImageRef | null): void;
  pickIcon(onPick: (name: string) => void, current?: string): void;
}

const Ctx = createContext<PickerApi | null>(null);

export function usePickers(): PickerApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePickers 必須在 PickerProvider 之內使用');
  return v;
}

export function PickerProvider({ children }: { children: ReactNode }) {
  const [imageState, setImageState] = useState<{
    open: boolean;
    cb: ((r: ImageRef | null) => void) | null;
    current: ImageRef | null;
  }>({ open: false, cb: null, current: null });

  const [iconState, setIconState] = useState<{ open: boolean; cb: ((n: string) => void) | null; current: string }>({
    open: false,
    cb: null,
    current: '',
  });

  const value = useMemo<PickerApi>(
    () => ({
      pickImage: (cb, current) => setImageState({ open: true, cb, current: current ?? null }),
      pickIcon: (cb, current) => setIconState({ open: true, cb, current: current ?? '' }),
    }),
    [],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <MediaPicker
        open={imageState.open}
        current={imageState.current}
        onClose={() => setImageState({ open: false, cb: null, current: null })}
        onPick={(ref) => {
          imageState.cb?.(ref);
          setImageState({ open: false, cb: null, current: null });
        }}
      />
      <IconPicker
        open={iconState.open}
        current={iconState.current}
        onClose={() => setIconState({ open: false, cb: null, current: '' })}
        onPick={(n) => {
          iconState.cb?.(n);
          setIconState({ open: false, cb: null, current: '' });
        }}
      />
    </Ctx.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* 素材庫                                                              */
/* ------------------------------------------------------------------ */

export function MediaPicker({
  open,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  current: ImageRef | null;
  onClose: () => void;
  onPick: (ref: ImageRef | null) => void;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [alt, setAlt] = useState('');
  const [focal, setFocal] = useState({ x: 0.5, y: 0.5 });
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listMedia(q, cat);
      setItems(res.items);
      setCategories(res.categories);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '素材載入失敗');
    } finally {
      setLoading(false);
    }
  }, [q, cat]);

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    void load();
  }, [open, load]);

  useEffect(() => {
    if (selected) {
      setAlt(selected.alt);
      setFocal({ x: selected.focalX, y: selected.focalY });
    }
  }, [selected]);

  const doUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError('');
    try {
      let last: MediaItem | null = null;
      for (const f of Array.from(files).slice(0, 10)) {
        last = await api.uploadMedia(f, cat || '未分類', '');
      }
      await load();
      if (last) setSelected(last);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '上傳失敗');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmPick = async () => {
    if (!selected) return;
    try {
      // 把替代文字與焦點位置一併存回素材庫，之後重複使用時就不用再設定
      if (alt !== selected.alt || focal.x !== selected.focalX || focal.y !== selected.focalY) {
        await api.updateMedia(selected.id, { alt, focalX: focal.x, focalY: focal.y });
      }
    } catch {
      /* 更新失敗不阻擋選圖 */
    }
    onPick({
      id: selected.id,
      url: selected.url,
      alt,
      focalX: focal.x,
      focalY: focal.y,
      width: selected.width,
      height: selected.height,
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="選擇圖片"
      wide
      footer={
        <>
          <Button variant="ghost" onClick={() => onPick(null)}>
            移除圖片
          </Button>
          <div className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" icon="check" disabled={!selected} onClick={() => void confirmPick()}>
            使用這張
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-52">
            <TextInput value={q} onChange={setQ} placeholder="搜尋檔名或替代文字" onEnter={() => void load()} />
          </div>
          <select
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            value={cat}
            onChange={(e) => setCat(e.target.value)}
          >
            <option value="">全部分類</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <Button icon="search" onClick={() => void load()}>
            搜尋
          </Button>
          <div className="flex-1" />
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
            multiple
            className="hidden"
            onChange={(e) => void doUpload(e.target.files)}
          />
          <Button variant="primary" icon="download" disabled={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? '上傳中…' : '上傳圖片'}
          </Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
          <div className="cd-thin max-h-[48vh] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
            {loading ? (
              <Spinner />
            ) : items.length === 0 ? (
              <EmptyState
                icon="package"
                title="素材庫還沒有圖片"
                hint="上傳 JPG / PNG / GIF / WebP / AVIF（單檔 8 MB 以內）。開發階段首頁使用的是系統產生的灰色佔位圖，不是正式素材。"
              />
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
                {items.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelected(m)}
                    className={`group relative overflow-hidden rounded-lg border-2 bg-white transition ${
                      selected?.id === m.id ? 'border-brand-500 ring-2 ring-brand-100' : 'border-transparent hover:border-slate-300'
                    }`}
                    title={m.filename}
                  >
                    <span className="block aspect-square">
                      <img src={m.url} alt={m.alt} loading="lazy" className="h-full w-full object-cover" />
                    </span>
                    <span className="block truncate px-1.5 py-1 text-left text-[10px] text-slate-500">{m.filename}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <aside className="space-y-3 rounded-xl border border-slate-200 p-3">
            {selected ? (
              <>
                <div className="relative overflow-hidden rounded-lg bg-slate-100" style={{ aspectRatio: '4/3' }}>
                  <img
                    src={selected.url}
                    alt={alt}
                    className="h-full w-full object-cover"
                    style={{ objectPosition: `${focal.x * 100}% ${focal.y * 100}%` }}
                  />
                  <span className="absolute bottom-1 right-1 rounded bg-slate-900/70 px-1.5 py-0.5 text-[10px] text-white">
                    {selected.width ?? '?'} × {selected.height ?? '?'}
                  </span>
                </div>
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-500">替代文字 (ALT)</span>
                  <TextInput value={alt} onChange={setAlt} placeholder="描述圖片內容，有助 SEO 與無障礙" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="mb-1 block text-[11px] font-semibold text-slate-500">焦點 X</span>
                    <NumberInput value={focal.x} min={0} max={1} step={0.05} onChange={(v) => setFocal((f) => ({ ...f, x: v ?? 0.5 }))} />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] font-semibold text-slate-500">焦點 Y</span>
                    <NumberInput value={focal.y} min={0} max={1} step={0.05} onChange={(v) => setFocal((f) => ({ ...f, y: v ?? 0.5 }))} />
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  焦點位置決定圖片被裁切時保留哪一塊（0.5 / 0.5 為正中央）。
                </p>
              </>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-slate-500">請先從左側選一張圖片。</p>
                {current?.url && (
                  <div>
                    <span className="mb-1 block text-[11px] font-semibold text-slate-500">目前使用的圖片</span>
                    <img src={current.url} alt={current.alt} className="w-full rounded-lg border border-slate-200" />
                  </div>
                )}
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-500">或使用佔位圖</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { w: 1920, h: 800, t: '主視覺' },
                      { w: 800, h: 800, t: '商品圖' },
                      { w: 1000, h: 700, t: '圖文' },
                    ].map((p) => (
                      <Button
                        key={p.t}
                        size="xs"
                        onClick={() =>
                          onPick({ id: null, url: placeholderUrl(p.w, p.h, p.t), alt: '', focalX: 0.5, focalY: 0.5 })
                        }
                      >
                        {p.t} {p.w}×{p.h}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* 圖示挑選                                                            */
/* ------------------------------------------------------------------ */

export function IconPicker({
  open,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  current: string;
  onClose: () => void;
  onPick: (name: string) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="選擇圖示">
      <div className="space-y-4">
        <Button size="sm" variant="ghost" onClick={() => onPick('')}>
          不使用圖示
        </Button>
        {ICON_GROUPS.map((g) => (
          <div key={g.label}>
            <p className="mb-2 text-[11px] font-bold tracking-wide text-slate-400">{g.label}</p>
            <div className="grid grid-cols-8 gap-1.5">
              {g.names.map((n) => (
                <button
                  key={n}
                  type="button"
                  title={n}
                  onClick={() => onPick(n)}
                  className={`flex aspect-square items-center justify-center rounded-lg border transition ${
                    current === n
                      ? 'border-brand-500 bg-brand-50 text-brand-600'
                      : 'border-slate-200 text-slate-500 hover:border-slate-400 hover:text-slate-700'
                  }`}
                >
                  <Icon name={n} size={19} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export { IconButton };
