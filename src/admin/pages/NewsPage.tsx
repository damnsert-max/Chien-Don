/** 最新消息管理（首頁的最新消息區塊會讀取已發布的文章） */
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Badge, Button, EmptyState, Field, IconButton, Modal, NumberInput, Spinner, TextArea, TextInput, Toggle } from '../ui';
import { Cell, PageBody, PageHeader, Row, Table } from './common';
import { PickerProvider, usePickers } from '../editor/pickers';
import { Icon } from '@shared/icons';
import { slugify } from '@shared/id';
import type { ImageRef, NewsPost } from '@shared/types';

interface Draft {
  id: string | null;
  title: string;
  slug: string;
  date: string;
  excerpt: string;
  body: string;
  image: ImageRef | null;
  status: 'draft' | 'published';
  sort: number;
}

const today = () => new Date().toISOString().slice(0, 10);

const emptyDraft = (): Draft => ({
  id: null,
  title: '',
  slug: '',
  date: today(),
  excerpt: '',
  body: '',
  image: null,
  status: 'draft',
  sort: 0,
});

export default function NewsPage() {
  return (
    <PickerProvider>
      <NewsInner />
    </PickerProvider>
  );
}

function NewsInner() {
  const [list, setList] = useState<NewsPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const pickers = usePickers();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listNews();
      setList(res.news);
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
    if (!draft.title.trim()) {
      setError('請輸入標題');
      return;
    }
    const body = {
      title: draft.title,
      slug: draft.slug || slugify(draft.title),
      date: draft.date,
      excerpt: draft.excerpt,
      body: draft.body,
      imageId: draft.image?.id ?? null,
      status: draft.status,
      sort: draft.sort,
    };
    try {
      if (draft.id) await api.updateNews(draft.id, body);
      else await api.createNews(body);
      setDraft(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '儲存失敗');
    }
  };

  const remove = async (n: NewsPost) => {
    if (!confirm(`確定刪除「${n.title}」？`)) return;
    try {
      await api.deleteNews(n.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '刪除失敗');
    }
  };

  return (
    <>
      <PageHeader
        title="最新消息"
        hint="首頁的「最新消息」區塊預設會自動顯示這裡已發布的文章，依日期排序。"
        actions={
          <Button variant="primary" icon="plus" onClick={() => setDraft(emptyDraft())}>
            新增消息
          </Button>
        }
      />
      <PageBody>
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : list.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="還沒有任何消息"
            hint="例如公告出貨時間、活動、通路上架消息。"
            action={
              <Button variant="primary" icon="plus" onClick={() => setDraft(emptyDraft())}>
                新增第一則消息
              </Button>
            }
          />
        ) : (
          <Table head={['', '標題', '日期', '摘要', '排序', '狀態', '']}>
            {list.map((n) => (
              <Row key={n.id}>
                <Cell>
                  <span className="block h-10 w-14 overflow-hidden rounded-lg bg-slate-100">
                    {n.image?.url ? (
                      <img src={n.image.url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-slate-300">
                        <Icon name="calendar" size={14} />
                      </span>
                    )}
                  </span>
                </Cell>
                <Cell>
                  <span className="font-medium text-slate-800">{n.title}</span>
                  <span className="block text-[11px] text-slate-400">/{n.slug}</span>
                </Cell>
                <Cell className="whitespace-nowrap text-slate-500">{n.date || '—'}</Cell>
                <Cell className="max-w-[260px] text-slate-500">
                  <span className="block truncate">{n.excerpt || '—'}</span>
                </Cell>
                <Cell className="text-slate-500">{n.sort}</Cell>
                <Cell>{n.status === 'published' ? <Badge tone="green">已發布</Badge> : <Badge>草稿</Badge>}</Cell>
                <Cell>
                  <span className="flex justify-end gap-1">
                    <Button
                      size="xs"
                      onClick={() =>
                        setDraft({
                          id: n.id,
                          title: n.title,
                          slug: n.slug,
                          date: n.date,
                          excerpt: n.excerpt,
                          body: n.body,
                          image: n.image,
                          status: n.status,
                          sort: n.sort,
                        })
                      }
                    >
                      編輯
                    </Button>
                    <IconButton icon="plus" label="刪除" tone="danger" onClick={() => void remove(n)} />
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
        title={draft?.id ? '編輯消息' : '新增消息'}
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setDraft(null)}>
              取消
            </Button>
            <Button variant="primary" icon="check" onClick={() => void save()}>
              儲存
            </Button>
          </>
        }
      >
        {draft && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="標題 *">
                <TextInput value={draft.title} autoFocus onChange={(v) => setDraft({ ...draft, title: v })} />
              </Field>
              <Field label="網址代稱" hint="留空自動產生">
                <TextInput value={draft.slug} onChange={(v) => setDraft({ ...draft, slug: v })} />
              </Field>
              <Field label="日期" hint="格式 YYYY-MM-DD">
                <TextInput value={draft.date} onChange={(v) => setDraft({ ...draft, date: v })} placeholder={today()} />
              </Field>
              <Field label="排序" hint="同日期時，數字小的排前面">
                <NumberInput value={draft.sort} min={-999} max={999} onChange={(v) => setDraft({ ...draft, sort: v ?? 0 })} />
              </Field>
            </div>

            <Field label="圖片">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => pickers.pickImage((ref) => setDraft({ ...draft, image: ref }), draft.image)}
                  className="h-16 w-24 overflow-hidden rounded-lg border border-slate-300 bg-slate-100 transition hover:border-brand-500"
                >
                  {draft.image?.url ? (
                    <img src={draft.image.url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-slate-400">
                      <Icon name="package" size={18} />
                    </span>
                  )}
                </button>
                <Button
                  size="xs"
                  onClick={() => pickers.pickImage((ref) => setDraft({ ...draft, image: ref }), draft.image)}
                >
                  {draft.image ? '更換圖片' : '選擇圖片'}
                </Button>
                {draft.image && (
                  <Button size="xs" variant="ghost" onClick={() => setDraft({ ...draft, image: null })}>
                    移除
                  </Button>
                )}
              </div>
            </Field>

            <Field label="摘要">
              <TextArea value={draft.excerpt} onChange={(v) => setDraft({ ...draft, excerpt: v })} rows={2} />
            </Field>
            <Field label="內文">
              <TextArea value={draft.body} onChange={(v) => setDraft({ ...draft, body: v })} rows={6} />
            </Field>
            <Toggle
              label="發布此消息"
              checked={draft.status === 'published'}
              onChange={(v) => setDraft({ ...draft, status: v ? 'published' : 'draft' })}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
