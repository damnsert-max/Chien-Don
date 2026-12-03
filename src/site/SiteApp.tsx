/** 正式網站（前台）—— 內容完全由已發布的頁面資料驅動 */
import { useEffect, useState } from 'react';
import { PageRenderer } from '../blocks/renderer';
import { SiteDataProvider } from '../blocks/context';
import type { SitePayload } from '@shared/types';

type State = { status: 'loading' } | { status: 'ready'; data: SitePayload } | { status: 'error'; message: string };

export default function SiteApp() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const preview = new URLSearchParams(location.search).get('preview') === '1';

  useEffect(() => {
    const ac = new AbortController();
    const bootstrap = readBootstrap();
    if (bootstrap && !preview) {
      setState({ status: 'ready', data: bootstrap });
      return;
    }
    fetch(`/api/site${preview ? '?preview=1' : ''}`, { signal: ac.signal, credentials: 'same-origin' })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? '預覽需要先登入後台' : '網站資料載入失敗');
        return (await r.json()) as SitePayload;
      })
      .then((data) => setState({ status: 'ready', data }))
      .catch((e: unknown) => {
        if ((e as Error).name === 'AbortError') return;
        setState({ status: 'error', message: (e as Error).message });
      });
    return () => ac.abort();
  }, [preview]);

  useEffect(() => {
    if (state.status !== 'ready') return;
    // 錨點導覽（#products 等）在資料載入後才有對應元素
    if (location.hash.length > 1) {
      const el = document.getElementById(location.hash.slice(1));
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [state.status]);

  if (state.status === 'loading') {
    return <div className="cd-boot">載入中…</div>;
  }
  if (state.status === 'error') {
    return (
      <div className="cd-boot">
        <p>{state.message}</p>
        <a href="/admin" className="cd-btn" style={{ marginTop: 12 }}>
          前往後台
        </a>
      </div>
    );
  }

  const { data } = state;
  return (
    <SiteDataProvider
      value={{
        settings: data.settings,
        products: data.products,
        categories: data.categories,
        news: data.news,
      }}
    >
      {data.mode === 'preview' && (
        <div className="cd-preview-bar">
          <strong>草稿預覽</strong>
          <span>這是尚未發布的內容，一般訪客看到的仍是目前的正式版本。</span>
          <a href="/admin/editor">回編輯器</a>
        </div>
      )}
      <PageRenderer doc={data.page} cssMode="site" />
    </SiteDataProvider>
  );
}

/** Worker 可把首屏資料直接嵌在 HTML 內，避免多一次往返 */
function readBootstrap(): SitePayload | null {
  const el = document.getElementById('cd-bootstrap');
  if (!el?.textContent) return null;
  try {
    return JSON.parse(el.textContent) as SitePayload;
  } catch {
    return null;
  }
}
