/** 後台首頁總覽 */
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Badge, Button, Spinner } from '../ui';
import { Icon } from '@shared/icons';
import { Card, PageBody, PageHeader, fmtDate } from './common';

type Data = Awaited<ReturnType<typeof api.dashboard>>;

export default function Dashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .dashboard()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : '載入失敗'));
  }, []);

  if (error) {
    return (
      <PageBody>
        <Alert tone="error">{error}</Alert>
      </PageBody>
    );
  }
  if (!data) return <Spinner />;

  const tiles = [
    { label: '商品總數', value: data.stats.products, hint: `已發布 ${data.stats.published}`, icon: 'bowl' },
    { label: '商品分類', value: data.stats.categories, icon: 'tag' },
    { label: '最新消息', value: data.stats.news, icon: 'calendar' },
    { label: '圖片素材', value: data.stats.media, icon: 'package' },
    { label: '發布版本', value: data.stats.versions, icon: 'clock' },
    { label: '管理員', value: data.stats.admins, icon: 'users' },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        hint="網站目前狀態總覽。要修改首頁版面與內容，請進入「首頁視覺化編輯器」。"
        actions={
          <>
            <Button icon="external-link" onClick={() => window.open('/', '_blank')}>
              看正式網站
            </Button>
            <Button variant="primary" icon="settings" onClick={() => (location.href = '/admin/editor')}>
              編輯首頁
            </Button>
          </>
        }
      />
      <PageBody>
        {data.home.hasUnpublishedChanges && (
          <Alert tone="warn">
            首頁有<strong>尚未發布</strong>的草稿變更（最後編輯 {fmtDate(data.home.draftUpdatedAt)}）。
            訪客目前看到的仍是 {fmtDate(data.home.publishedAt)} 發布的版本。
            <button
              type="button"
              className="ml-1 font-semibold underline"
              onClick={() => (location.href = '/admin/editor')}
            >
              前往編輯器發布
            </button>
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="mb-1 flex items-center gap-1.5 text-slate-400">
                <Icon name={t.icon} size={14} />
                <span className="text-[11px] font-semibold">{t.label}</span>
              </div>
              <p className="text-2xl font-bold text-slate-800">{t.value}</p>
              {t.hint && <p className="mt-0.5 text-[11px] text-slate-400">{t.hint}</p>}
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="首頁發布狀態">
            <dl className="space-y-2 text-[13px]">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">正式網站版本</dt>
                <dd className="font-medium text-slate-800">{fmtDate(data.home.publishedAt)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">草稿最後編輯</dt>
                <dd className="font-medium text-slate-800">{fmtDate(data.home.draftUpdatedAt)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">狀態</dt>
                <dd>
                  {data.home.hasUnpublishedChanges ? (
                    <Badge tone="amber">有未發布的草稿</Badge>
                  ) : (
                    <Badge tone="green">草稿與正式網站一致</Badge>
                  )}
                </dd>
              </div>
            </dl>
          </Card>

          <Card title="最近操作紀錄">
            {data.recent.length === 0 ? (
              <p className="text-xs text-slate-400">還沒有操作紀錄。</p>
            ) : (
              <ul className="space-y-1.5 text-[13px]">
                {data.recent.map((r, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="text-slate-400">
                      <Icon name="clock" size={12} />
                    </span>
                    <span className="font-medium text-slate-700">{r.username || '系統'}</span>
                    <span className="text-slate-500">{r.action}</span>
                    {r.target && <span className="truncate text-slate-400">{r.target}</span>}
                    <span className="ml-auto whitespace-nowrap text-[11px] text-slate-400">{fmtDate(r.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card title="資料確認狀態">
          <p className="mb-2 text-[13px] leading-relaxed text-slate-600">
            系統不會自行填入商品價格、運費、電話、地址、營業時間等商業資訊。
            首頁上以<code className="rounded bg-slate-100 px-1">［…］</code>標示的文字都是中性佔位內容，
            請在編輯器或各管理頁面填入已確認的正式資料。
          </p>
          <ul className="space-y-1 text-[13px] text-slate-600">
            <li>・已確認：品牌名稱「簡水餃」、技術架構（Cloudflare Workers + D1 + R2）</li>
            <li>・待確認：商品名稱／規格／價格、運費與低溫配送條件、聯絡電話、地址、營業時間、統編、社群連結</li>
            <li>・不可自行填寫：任何價格與成本數字、營業登記資訊</li>
          </ul>
        </Card>
      </PageBody>
    </>
  );
}
