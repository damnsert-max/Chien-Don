/**
 * 伺服器端渲染（SSR）
 *
 * 前台 HTML 在 Worker 就直接產生好，瀏覽器拿到的是「已經畫好的頁面」，
 * 不需要先下載 React、再等它跑完才看得到東西。
 *
 * 關鍵是：這裡用的是「跟後台編輯器畫布同一套 React 元件」。
 * 沒有另外手寫一份 HTML 模板 —— 否則兩邊遲早會不一致，
 * 變成「後台看起來好好的，網站上卻是另一個樣子」。
 *
 * 安全性：renderToString 會自動把所有文字做 HTML 跳脫，
 * 後台輸入的內容不可能變成可執行的標籤。
 */
import { renderToString } from 'react-dom/server';
import { PageRenderer } from '../../src/blocks/renderer';
import { SiteDataProvider } from '../../src/blocks/context';
import type { SitePayload } from '../../src/shared/types';

export function renderPageMarkup(data: SitePayload, cssNonce: string): string {
  return renderToString(
    <SiteDataProvider
      value={{
        settings: data.settings,
        products: data.products,
        categories: data.categories,
        news: data.news,
      }}
    >
      <PageRenderer doc={data.page} cssMode="site" cssNonce={cssNonce} />
    </SiteDataProvider>,
  );
}
