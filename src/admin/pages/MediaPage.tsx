/** 圖片素材庫管理 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Badge, Button, EmptyState, Field, IconButton, Modal, NumberInput, Spinner, TextInput } from '../ui';
import { PageBody, PageHeader, fmtBytes, fmtDate } from './common';
import { isPlaceholder } from '@shared/placeholder';
import type { MediaItem } from '@shared/types';

export default function MediaPage() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<MediaItem | null>(null);
  const [uploadCategory, setUploadCategory] = useState('未分類');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listMedia(q, cat);
      setItems(res.items);
      setCategories(res.categories);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '載入失敗');
    } finally {
      setLoading(false);
    }
  }, [q, cat]);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError('');
    try {
      for (const f of Array.from(files).slice(0, 20)) {
        await api.uploadMedia(f, uploadCategory || '未分類', '');
      }
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '上傳失敗');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const remove = async (m: MediaItem) => {
    if (!confirm(`確定刪除「${m.filename}」？\n\n若首頁或商品正在使用這張圖片，前台會變成沒有圖片，請先確認。`)) return;
    try {
      await api.deleteMedia(m.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '刪除失敗');
    }
  };

  return (
    <>
      <PageHeader
        title="圖片素材庫"
        hint="上傳 JPG / PNG / GIF / WebP / AVIF，單檔 8 MB 以內。為了安全，系統會檢查檔案實際內容並且不接受 SVG。"
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp,image/avif"
              multiple
              className="hidden"
              onChange={(e) => void upload(e.target.files)}
            />
            <div className="w-36">
              <TextInput value={uploadCategory} onChange={setUploadCategory} placeholder="上傳到分類" />
            </div>
            <Button variant="primary" icon="download" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? '上傳中…' : '上傳圖片'}
            </Button>
          </>
        }
      />
      <PageBody>
        {error && <Alert tone="error">{error}</Alert>}

        <Alert tone="info">
          首頁目前使用的灰色格線圖是系統即時產生的<strong>佔位圖</strong>，不是正式素材，也沒有使用任何參考網站的圖片。
          請上傳自己的正式圖片後，在編輯器中點擊圖片替換。
        </Alert>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-60">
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
          <span className="text-xs text-slate-400">共 {items.length} 張</span>
        </div>

        {loading ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState
            icon="package"
            title="素材庫還沒有圖片"
            hint="點右上角「上傳圖片」開始建立素材庫。建議先建立「主視覺」「商品」「品牌」等分類方便管理。"
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {items.map((m) => (
              <figure key={m.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="relative aspect-square bg-slate-100">
                  <img
                    src={m.url}
                    alt={m.alt}
                    loading="lazy"
                    className="h-full w-full object-cover"
                    style={{ objectPosition: `${m.focalX * 100}% ${m.focalY * 100}%` }}
                  />
                  {isPlaceholder(m.url) && (
                    <span className="absolute left-1.5 top-1.5">
                      <Badge tone="amber">佔位圖</Badge>
                    </span>
                  )}
                </div>
                <figcaption className="space-y-1 p-2">
                  <p className="truncate text-[12px] font-medium text-slate-700" title={m.filename}>
                    {m.filename}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {m.width ?? '?'}×{m.height ?? '?'}　{fmtBytes(m.size)}
                  </p>
                  <p className="truncate text-[10px] text-slate-400" title={m.alt || '（未填替代文字）'}>
                    {m.alt || '（未填 ALT）'}
                  </p>
                  <div className="flex items-center gap-1 pt-0.5">
                    <Button size="xs" full onClick={() => setEditing(m)}>
                      編輯
                    </Button>
                    <IconButton icon="plus" label="刪除" tone="danger" onClick={() => void remove(m)} />
                  </div>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </PageBody>

      <EditMediaModal
        item={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void load();
        }}
      />
    </>
  );
}

function EditMediaModal({
  item,
  categories,
  onClose,
  onSaved,
}: {
  item: MediaItem | null;
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [alt, setAlt] = useState('');
  const [category, setCategory] = useState('');
  const [focal, setFocal] = useState({ x: 0.5, y: 0.5 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!item) return;
    setAlt(item.alt);
    setCategory(item.category);
    setFocal({ x: item.focalX, y: item.focalY });
    setError('');
  }, [item]);

  const save = async () => {
    if (!item) return;
    setBusy(true);
    setError('');
    try {
      await api.updateMedia(item.id, { alt, category, focalX: focal.x, focalY: focal.y });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '儲存失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title="編輯素材"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? '儲存中…' : '儲存'}
          </Button>
        </>
      }
    >
      {item && (
        <div className="space-y-3">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="relative overflow-hidden rounded-lg bg-slate-100" style={{ aspectRatio: '16/9' }}>
            <img
              src={item.url}
              alt={alt}
              className="h-full w-full object-cover"
              style={{ objectPosition: `${focal.x * 100}% ${focal.y * 100}%` }}
            />
          </div>
          <Field label="替代文字 (ALT)" hint="描述圖片內容，對 SEO 與無障礙都有幫助">
            <TextInput value={alt} onChange={setAlt} />
          </Field>
          <Field label="分類">
            <TextInput value={category} onChange={setCategory} placeholder="未分類" />
          </Field>
          {categories.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {categories.map((c) => (
                <Button key={c} size="xs" variant="ghost" onClick={() => setCategory(c)}>
                  {c}
                </Button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="裁切焦點 X">
              <NumberInput value={focal.x} min={0} max={1} step={0.05} onChange={(v) => setFocal((f) => ({ ...f, x: v ?? 0.5 }))} />
            </Field>
            <Field label="裁切焦點 Y">
              <NumberInput value={focal.y} min={0} max={1} step={0.05} onChange={(v) => setFocal((f) => ({ ...f, y: v ?? 0.5 }))} />
            </Field>
          </div>
          <p className="text-[11px] text-slate-400">
            上傳時間 {fmtDate(item.createdAt)}　／　{item.mime}　／　{fmtBytes(item.size)}
          </p>
        </div>
      )}
    </Modal>
  );
}
