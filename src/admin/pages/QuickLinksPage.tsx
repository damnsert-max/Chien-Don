/**
 * 快速連結管理（不進編輯器也能管理）
 *
 * 與編輯器操作的是同一份首頁草稿，所以兩邊改的是同一筆資料；
 * 一樣需要按「發布」才會更新正式網站。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Badge, Button, EmptyState, Spinner } from '../ui';
import { Card, PageBody, PageHeader } from './common';
import { FieldList, type FieldContext } from '../editor/FieldRenderer';
import { BLOCK_FIELDS } from '../editor/fields';
import { PickerProvider } from '../editor/pickers';
import { useAutosave, useEditorStore } from '../editor/store';
import { deepClone, getAt, insertAt, moveAt, removeAt } from '@shared/path';
import { uid } from '@shared/id';
import { buttonVisibleOn } from '../../blocks/components/QuickLinks';
import type { Block, PageDoc, QuickLinksProps } from '@shared/types';

export default function QuickLinksPage() {
  const [doc, setDoc] = useState<PageDoc | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getDraft('home')
      .then((res) => setDoc(res.doc))
      .catch((e) => setError(e instanceof ApiError ? e.message : '載入失敗'));
  }, []);

  if (error) {
    return (
      <PageBody>
        <Alert tone="error">{error}</Alert>
      </PageBody>
    );
  }
  if (!doc) return <Spinner />;

  return (
    <PickerProvider>
      <Inner initialDoc={doc} />
    </PickerProvider>
  );
}

function Inner({ initialDoc }: { initialDoc: PageDoc }) {
  const { state, dispatch } = useEditorStore(initialDoc);
  const [publishing, setPublishing] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const save = useCallback(async (d: PageDoc) => {
    await api.saveDraft('home', d, true);
  }, []);
  const onSaved = useCallback(() => dispatch({ type: 'markSaved' }), [dispatch]);
  const autosave = useAutosave(state.doc, state.dirty, save, onSaved, true, 2000);

  const blocks = useMemo(
    () =>
      state.doc.blocks
        .map((b, i) => ({ block: b, index: i }))
        .filter((x) => x.block.type === 'quickLinks') as { block: Block<'quickLinks'>; index: number }[],
    [state.doc.blocks],
  );

  const makeCtx = (base: string): FieldContext => ({
    basePath: base,
    root: state.doc,
    device: 'desktop',
    onChange: (abs, value, coalesceKey) => dispatch({ type: 'patchDoc', path: abs, value, coalesceKey }),
    onListAdd: (abs, item) => {
      const arr = getAt<unknown[]>(state.doc, abs) ?? [];
      dispatch({ type: 'patchDoc', path: abs, value: [...arr, item] });
    },
    onListRemove: (abs, index) =>
      dispatch({ type: 'patchDoc', path: abs, value: getAt(removeAt(state.doc, abs, index), abs) }),
    onListDuplicate: (abs, index) => {
      const arr = getAt<Record<string, unknown>[]>(state.doc, abs) ?? [];
      const copy = deepClone(arr[index]);
      if (copy && typeof copy === 'object') {
        if ('id' in copy) copy.id = `ql_${uid()}`;
        if (typeof copy.label === 'string') copy.label = `${copy.label} 複本`;
      }
      dispatch({ type: 'patchDoc', path: abs, value: getAt(insertAt(state.doc, abs, index + 1, copy), abs) });
    },
    onListMove: (abs, from, to) =>
      dispatch({ type: 'patchDoc', path: abs, value: getAt(moveAt(state.doc, abs, from, to), abs) }),
  });

  const publish = async () => {
    setPublishing(true);
    setError('');
    setMsg('');
    try {
      await api.saveDraft('home', state.doc, true);
      await api.publish('home', state.doc, '從快速連結管理發布');
      dispatch({ type: 'markSaved' });
      setMsg('已發布到正式網站。');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '發布失敗，正式網站仍維持原本的版本');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <>
      <PageHeader
        title="快速連結管理"
        hint="每顆按鈕都有獨立的顯示開關，也可以分別設定桌機／平板／手機是否顯示。修改後要按「發布」才會更新正式網站。"
        actions={
          <>
            <span className="text-[11px] text-slate-400">
              {state.dirty ? '有未儲存的變更' : autosave.savedAt ? '草稿已儲存' : '草稿已是最新'}
            </span>
            <Button icon="settings" onClick={() => (location.href = '/admin/editor')}>
              開啟視覺化編輯器
            </Button>
            <Button icon="download" onClick={() => void autosave.saveNow()}>
              儲存草稿
            </Button>
            <Button variant="success" icon="check" disabled={publishing} onClick={() => void publish()}>
              {publishing ? '發布中…' : '發布'}
            </Button>
          </>
        }
      />
      <PageBody>
        {msg && <Alert tone="success">{msg}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}

        {blocks.length === 0 ? (
          <EmptyState
            icon="arrowRight"
            title="首頁目前沒有快速連結區塊"
            hint="請到「首頁視覺化編輯器」的元件庫新增「快速連結」區塊，就能在這裡管理。"
            action={
              <Button variant="primary" icon="settings" onClick={() => (location.href = '/admin/editor')}>
                前往編輯器
              </Button>
            }
          />
        ) : (
          blocks.map(({ block, index }) => {
            const p: QuickLinksProps = block.props;
            const counts = {
              total: p.buttons.length,
              desktop: p.buttons.filter((b) => buttonVisibleOn(b, 'desktop')).length,
              tablet: p.buttons.filter((b) => buttonVisibleOn(b, 'tablet')).length,
              mobile: p.buttons.filter((b) => buttonVisibleOn(b, 'mobile')).length,
            };
            const allOff = counts.desktop === 0 && counts.tablet === 0 && counts.mobile === 0;

            return (
              <Card
                key={block.id}
                title={block.name}
                right={
                  <span className="flex items-center gap-1.5">
                    <Badge>共 {counts.total} 顆</Badge>
                    <Badge tone={counts.desktop ? 'green' : 'red'}>桌機 {counts.desktop}</Badge>
                    <Badge tone={counts.tablet ? 'green' : 'red'}>平板 {counts.tablet}</Badge>
                    <Badge tone={counts.mobile ? 'green' : 'red'}>手機 {counts.mobile}</Badge>
                  </span>
                }
              >
                <div className="space-y-3">
                  {!block.visible && (
                    <Alert tone="warn">
                      這個區塊本身已被設定為隱藏，因此不論按鈕開關如何，正式網站都不會顯示。可在編輯器右側打開。
                    </Alert>
                  )}
                  {allOff && block.visible && (
                    <Alert tone="warn">
                      目前<strong>所有按鈕都是關閉狀態</strong>，正式網站會自動隱藏整個快速連結區塊，不會留下空白。
                    </Alert>
                  )}
                  <FieldList fields={BLOCK_FIELDS.quickLinks} ctx={makeCtx(`blocks.${index}.props`)} />
                </div>
              </Card>
            );
          })
        )}
      </PageBody>
    </>
  );
}
