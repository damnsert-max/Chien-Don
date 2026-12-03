/**
 * 商品管理 + 商品分類
 *
 * 前台的商品區塊會直接讀這裡的資料，前端不寫死任何商品資訊。
 * 價格留空代表「尚未確認」，前台會顯示「價格待設定」，系統不會自己補數字。
 */
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Badge, Button, EmptyState, Field, IconButton, Modal, NumberInput, Select, Spinner, TextArea, TextInput, Toggle } from '../ui';
import { Cell, PageBody, PageHeader, Row, Table, fmtDate } from './common';
import { usePickers, PickerProvider } from '../editor/pickers';
import { Icon } from '@shared/icons';
import { slugify } from '@shared/id';
import type { ImageRef, Product, ProductCategory } from '@shared/types';

export default function ProductsPage() {
  return (
    <PickerProvider>
      <ProductsInner />
    </PickerProvider>
  );
}

interface Draft {
  id: string | null;
  name: string;
  slug: string;
  categoryId: string;
  summary: string;
  description: string;
  price: number | undefined;
  comparePrice: number | undefined;
  unit: string;
  spec: string;
  image: ImageRef | null;
  badge: string;
  sku: string;
  stock: number | undefined;
  sort: number;
  status: 'draft' | 'published';
}

const emptyDraft = (): Draft => ({
  id: null,
  name: '',
  slug: '',
  categoryId: '',
  summary: '',
  description: '',
  price: undefined,
  comparePrice: undefined,
  unit: '',
  spec: '',
  image: null,
  badge: '',
  sku: '',
  stock: undefined,
  sort: 0,
  status: 'draft',
});

function ProductsInner() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [p, c] = await Promise.all([api.listProducts(), api.listCategories()]);
      setProducts(p.products);
      setCategories(c.categories);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '載入失敗');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const edit = (p: Product) =>
    setDraft({
      id: p.id,
      name: p.name,
      slug: p.slug,
      categoryId: p.categoryId ?? '',
      summary: p.summary,
      description: p.description,
      price: p.price ?? undefined,
      comparePrice: p.comparePrice ?? undefined,
      unit: p.unit,
      spec: p.spec,
      image: p.image,
      badge: p.badge,
      sku: p.sku,
      stock: p.stock ?? undefined,
      sort: p.sort,
      status: p.status,
    });

  const remove = async (p: Product) => {
    if (!confirm(`確定刪除商品「${p.name}」？`)) return;
    try {
      await api.deleteProduct(p.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '刪除失敗');
    }
  };

  const toggleStatus = async (p: Product) => {
    try {
      await api.updateProduct(p.id, {
        name: p.name,
        slug: p.slug,
        categoryId: p.categoryId,
        summary: p.summary,
        description: p.description,
        price: p.price,
        comparePrice: p.comparePrice,
        unit: p.unit,
        spec: p.spec,
        imageId: p.image?.id ?? null,
        badge: p.badge,
        sku: p.sku,
        stock: p.stock,
        sort: p.sort,
        status: p.status === 'published' ? 'draft' : 'published',
      });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '更新失敗');
    }
  };

  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? '—';

  return (
    <>
      <PageHeader
        title="商品管理"
        hint="首頁的商品區塊會自動讀取這裡「已發布」的商品。價格留空＝尚未確認，前台會顯示「價格待設定」。"
        actions={
          <>
            <Button icon="tag" onClick={() => (location.href = '/admin/categories')}>
              商品分類
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setDraft(emptyDraft())}>
              新增商品
            </Button>
          </>
        }
      />
      <PageBody>
        {error && <Alert tone="error">{error}</Alert>}
        <Alert tone="warn">
          請只填入<strong>已經確認</strong>的商品名稱、規格與價格。系統不會替你推測任何數字。
        </Alert>

        {loading ? (
          <Spinner />
        ) : products.length === 0 ? (
          <EmptyState
            icon="bowl"
            title="還沒有任何商品"
            hint="新增商品後，首頁的「商品展示」區塊會自動顯示已發布的商品，不需要改程式碼。"
            action={
              <Button variant="primary" icon="plus" onClick={() => setDraft(emptyDraft())}>
                新增第一個商品
              </Button>
            }
          />
        ) : (
          <Table head={['', '商品名稱', '分類', '價格', '規格', '排序', '狀態', '更新時間', '']}>
            {products.map((p) => (
              <Row key={p.id}>
                <Cell>
                  <span className="block h-10 w-10 overflow-hidden rounded-lg bg-slate-100">
                    {p.image?.url ? (
                      <img src={p.image.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-slate-300">
                        <Icon name="package" size={15} />
                      </span>
                    )}
                  </span>
                </Cell>
                <Cell>
                  <span className="font-medium text-slate-800">{p.name}</span>
                  <span className="block text-[11px] text-slate-400">/{p.slug}</span>
                </Cell>
                <Cell className="text-slate-500">{catName(p.categoryId)}</Cell>
                <Cell>
                  {p.price === null ? (
                    <Badge tone="amber">未設定</Badge>
                  ) : (
                    <span className="font-semibold text-slate-800">NT$ {p.price.toLocaleString('zh-TW')}</span>
                  )}
                </Cell>
                <Cell className="text-slate-500">{p.spec || '—'}</Cell>
                <Cell className="text-slate-500">{p.sort}</Cell>
                <Cell>
                  <button type="button" onClick={() => void toggleStatus(p)} title="點擊切換發布狀態">
                    {p.status === 'published' ? <Badge tone="green">已發布</Badge> : <Badge>草稿</Badge>}
                  </button>
                </Cell>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(p.updatedAt)}</Cell>
                <Cell>
                  <span className="flex justify-end gap-1">
                    <Button size="xs" onClick={() => edit(p)}>
                      編輯
                    </Button>
                    <IconButton icon="plus" label="刪除" tone="danger" onClick={() => void remove(p)} />
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </PageBody>

      <ProductModal
        draft={draft}
        categories={categories}
        onClose={() => setDraft(null)}
        onSaved={() => {
          setDraft(null);
          void load();
        }}
      />
    </>
  );
}

function ProductModal({
  draft,
  categories,
  onClose,
  onSaved,
}: {
  draft: Draft | null;
  categories: ProductCategory[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<Draft | null>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pickers = usePickers();

  useEffect(() => {
    setD(draft);
    setError('');
  }, [draft]);

  if (!d) return null;
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((cur) => (cur ? { ...cur, [k]: v } : cur));

  const save = async () => {
    if (!d.name.trim()) {
      setError('請輸入商品名稱');
      return;
    }
    setBusy(true);
    setError('');
    const body = {
      name: d.name,
      slug: d.slug || slugify(d.name),
      categoryId: d.categoryId || null,
      summary: d.summary,
      description: d.description,
      price: d.price ?? null,
      comparePrice: d.comparePrice ?? null,
      unit: d.unit,
      spec: d.spec,
      imageId: d.image?.id ?? null,
      badge: d.badge,
      sku: d.sku,
      stock: d.stock ?? null,
      sort: d.sort,
      status: d.status,
    };
    try {
      if (d.id) await api.updateProduct(d.id, body);
      else await api.createProduct(body);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '儲存失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={d.id ? '編輯商品' : '新增商品'}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button variant="primary" icon="check" disabled={busy} onClick={() => void save()}>
            {busy ? '儲存中…' : '儲存'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-[200px_1fr]">
        <div>
          <Field label="商品圖片">
            <button
              type="button"
              onClick={() => pickers.pickImage((ref) => set('image', ref), d.image)}
              className="relative aspect-square w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-100 transition hover:border-brand-500"
            >
              {d.image?.url ? (
                <img src={d.image.url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full flex-col items-center justify-center gap-1 text-slate-400">
                  <Icon name="package" size={26} />
                  <span className="text-xs">選擇圖片</span>
                </span>
              )}
            </button>
          </Field>
          {d.image && (
            <Button size="xs" variant="ghost" full className="mt-1" onClick={() => set('image', null)}>
              移除圖片
            </Button>
          )}
        </div>

        <div className="space-y-3">
          {error && <Alert tone="error">{error}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="商品名稱 *">
              <TextInput value={d.name} onChange={(v) => set('name', v)} autoFocus />
            </Field>
            <Field label="網址代稱 (slug)" hint="留空會自動從名稱產生">
              <TextInput value={d.slug} onChange={(v) => set('slug', v)} placeholder={slugify(d.name || '')} />
            </Field>
            <Field label="分類">
              <Select
                value={d.categoryId}
                options={[{ value: '', label: '未分類' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
                onChange={(v) => set('categoryId', v)}
              />
            </Field>
            <Field label="規格（例如：每包 20 顆）">
              <TextInput value={d.spec} onChange={(v) => set('spec', v)} placeholder="待確認後填寫" />
            </Field>
            <Field label="售價" hint="留空＝尚未確認，前台顯示「價格待設定」">
              <NumberInput value={d.price} min={0} max={1000000} suffix="元" onChange={(v) => set('price', v)} />
            </Field>
            <Field label="原價（劃掉的價格）" hint="留空＝不顯示">
              <NumberInput value={d.comparePrice} min={0} max={1000000} suffix="元" onChange={(v) => set('comparePrice', v)} />
            </Field>
            <Field label="單位">
              <TextInput value={d.unit} onChange={(v) => set('unit', v)} placeholder="包 / 盒 / 袋" />
            </Field>
            <Field label="角標文字">
              <TextInput value={d.badge} onChange={(v) => set('badge', v)} placeholder="熱銷 / 新品" />
            </Field>
            <Field label="商品編號 (SKU)">
              <TextInput value={d.sku} onChange={(v) => set('sku', v)} />
            </Field>
            <Field label="庫存" hint="留空＝不管理庫存（未來電商擴充用）">
              <NumberInput value={d.stock} min={0} max={1000000} onChange={(v) => set('stock', v)} />
            </Field>
            <Field label="排序" hint="數字小的排前面">
              <NumberInput value={d.sort} min={-999} max={999} onChange={(v) => set('sort', v ?? 0)} />
            </Field>
          </div>

          <Field label="簡短說明">
            <TextArea value={d.summary} onChange={(v) => set('summary', v)} rows={2} />
          </Field>
          <Field label="詳細介紹">
            <TextArea value={d.description} onChange={(v) => set('description', v)} rows={5} />
          </Field>

          <Toggle
            label="發布此商品"
            hint="發布後才會出現在正式網站的商品區塊"
            checked={d.status === 'published'}
            onChange={(v) => set('status', v ? 'published' : 'draft')}
          />
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* 商品分類                                                            */
/* ------------------------------------------------------------------ */

export function CategoriesPage() {
  const [list, setList] = useState<ProductCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<{ id: string | null; name: string; slug: string; sort: number; visible: boolean } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listCategories();
      setList(res.categories);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '載入失敗');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      setError('請輸入分類名稱');
      return;
    }
    try {
      const body = { name: draft.name, slug: draft.slug || slugify(draft.name), sort: draft.sort, visible: draft.visible };
      if (draft.id) await api.updateCategory(draft.id, body);
      else await api.createCategory(body);
      setDraft(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '儲存失敗');
    }
  };

  const remove = async (c: ProductCategory) => {
    if (!confirm(`確定刪除分類「${c.name}」？\n該分類下的商品會變成未分類。`)) return;
    try {
      await api.deleteCategory(c.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '刪除失敗');
    }
  };

  return (
    <>
      <PageHeader
        title="商品分類"
        hint="分類可以用在首頁商品區塊的「只顯示分類」設定。"
        actions={
          <>
            <Button icon="bowl" onClick={() => (location.href = '/admin/products')}>
              商品管理
            </Button>
            <Button
              variant="primary"
              icon="plus"
              onClick={() => setDraft({ id: null, name: '', slug: '', sort: 0, visible: true })}
            >
              新增分類
            </Button>
          </>
        }
      />
      <PageBody>
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState icon="tag" title="還沒有商品分類" hint="例如可以建立「水餃」「湯品」「調味料」等分類。" />
        ) : (
          <Table head={['分類名稱', '網址代稱', '排序', '顯示', '']}>
            {list.map((c) => (
              <Row key={c.id}>
                <Cell>
                  <span className="font-medium text-slate-800">{c.name}</span>
                </Cell>
                <Cell className="text-slate-500">/{c.slug}</Cell>
                <Cell className="text-slate-500">{c.sort}</Cell>
                <Cell>{c.visible ? <Badge tone="green">顯示</Badge> : <Badge>隱藏</Badge>}</Cell>
                <Cell>
                  <span className="flex justify-end gap-1">
                    <Button
                      size="xs"
                      onClick={() => setDraft({ id: c.id, name: c.name, slug: c.slug, sort: c.sort, visible: c.visible })}
                    >
                      編輯
                    </Button>
                    <IconButton icon="plus" label="刪除" tone="danger" onClick={() => void remove(c)} />
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </PageBody>

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? '編輯分類' : '新增分類'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void save()}>
              儲存
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-3">
            <Field label="分類名稱 *">
              <TextInput value={draft.name} autoFocus onChange={(v) => setDraft({ ...draft, name: v })} />
            </Field>
            <Field label="網址代稱" hint="留空自動產生">
              <TextInput value={draft.slug} onChange={(v) => setDraft({ ...draft, slug: v })} />
            </Field>
            <Field label="排序">
              <NumberInput value={draft.sort} min={-999} max={999} onChange={(v) => setDraft({ ...draft, sort: v ?? 0 })} />
            </Field>
            <Toggle label="顯示此分類" checked={draft.visible} onChange={(v) => setDraft({ ...draft, visible: v })} />
          </div>
        )}
      </Modal>
    </>
  );
}
