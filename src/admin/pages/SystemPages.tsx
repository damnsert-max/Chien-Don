/** 頁面管理、全站設定、SEO、發布版本、管理員帳號、操作紀錄 */
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  IconButton,
  Modal,
  NumberInput,
  Select,
  Spinner,
  TextArea,
  TextInput,
  Toggle,
} from '../ui';
import { Card, Cell, PageBody, PageHeader, Row, Table, fmtDate } from './common';
import { PickerProvider, usePickers } from '../editor/pickers';
import { Icon } from '@shared/icons';
import { slugify } from '@shared/id';
import type { AdminUser, AuditEntry, ImageRef, PageSummary, PageVersion, SiteSettings } from '@shared/types';

/* ================================================================== */
/* 頁面管理                                                            */
/* ================================================================== */

export function PagesPage() {
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listPages();
      setPages(res.pages);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '載入失敗');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (!title.trim()) {
      setError('請輸入頁面標題');
      return;
    }
    try {
      await api.createPage(title, slug || slugify(title));
      setAdding(false);
      setTitle('');
      setSlug('');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '建立失敗');
    }
  };

  const remove = async (p: PageSummary) => {
    if (!confirm(`確定刪除頁面「${p.title}」？此操作無法復原。`)) return;
    try {
      await api.deletePage(p.slug);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '刪除失敗');
    }
  };

  return (
    <>
      <PageHeader
        title="頁面管理"
        hint="首頁使用視覺化編輯器編輯。其他頁面的前台路由將於後續階段開放，目前可以先建立並編輯內容。"
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            新增頁面
          </Button>
        }
      />
      <PageBody>
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : (
          <Table head={['頁面', '網址', '狀態', '草稿最後編輯', '正式發布時間', '']}>
            {pages.map((p) => (
              <Row key={p.id}>
                <Cell>
                  <span className="font-medium text-slate-800">{p.title}</span>
                  {p.slug === 'home' && <span className="ml-1 text-[11px] text-slate-400">（首頁）</span>}
                </Cell>
                <Cell className="text-slate-500">{p.slug === 'home' ? '/' : `/${p.slug}`}</Cell>
                <Cell>
                  {p.hasUnpublishedChanges ? (
                    <Badge tone="amber">有未發布草稿</Badge>
                  ) : p.status === 'published' ? (
                    <Badge tone="green">已發布</Badge>
                  ) : (
                    <Badge>草稿</Badge>
                  )}
                </Cell>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(p.draftUpdatedAt)}</Cell>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(p.publishedAt)}</Cell>
                <Cell>
                  <span className="flex justify-end gap-1">
                    {p.slug === 'home' && (
                      <Button size="xs" variant="primary" onClick={() => (location.href = '/admin/editor')}>
                        視覺化編輯
                      </Button>
                    )}
                    {p.slug !== 'home' && (
                      <IconButton icon="plus" label="刪除" tone="danger" onClick={() => void remove(p)} />
                    )}
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </PageBody>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="新增頁面"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void create()}>
              建立
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="頁面標題 *">
            <TextInput value={title} onChange={setTitle} autoFocus />
          </Field>
          <Field label="網址代稱" hint="留空會自動從標題產生">
            <TextInput value={slug} onChange={setSlug} placeholder={slugify(title || '')} />
          </Field>
        </div>
      </Modal>
    </>
  );
}

/* ================================================================== */
/* 全站基本設定                                                        */
/* ================================================================== */

export function SettingsPage() {
  return (
    <PickerProvider>
      <SettingsInner />
    </PickerProvider>
  );
}

function SettingsInner() {
  const [s, setS] = useState<SiteSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const pickers = usePickers();

  useEffect(() => {
    api
      .getSettings()
      .then((res) => setS(res.settings))
      .catch((e) => setError(e instanceof ApiError ? e.message : '載入失敗'));
  }, []);

  if (error && !s) {
    return (
      <PageBody>
        <Alert tone="error">{error}</Alert>
      </PageBody>
    );
  }
  if (!s) return <Spinner />;

  const set = <K extends keyof SiteSettings>(k: K, v: SiteSettings[K]) => setS((cur) => (cur ? { ...cur, [k]: v } : cur));

  const save = async () => {
    setBusy(true);
    setMsg('');
    setError('');
    try {
      const res = await api.updateSettings(s);
      setS(res.settings);
      setMsg('設定已儲存。');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '儲存失敗');
    } finally {
      setBusy(false);
    }
  };

  const imageField = (label: string, value: ImageRef | null, onPick: (r: ImageRef | null) => void, hint?: string) => (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => pickers.pickImage(onPick, value)}
          className="h-14 w-20 overflow-hidden rounded-lg border border-slate-300 bg-slate-100 transition hover:border-brand-500"
        >
          {value?.url ? (
            <img src={value.url} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="flex h-full items-center justify-center text-slate-400">
              <Icon name="package" size={17} />
            </span>
          )}
        </button>
        <Button size="xs" onClick={() => pickers.pickImage(onPick, value)}>
          {value ? '更換' : '選擇'}
        </Button>
        {value && (
          <Button size="xs" variant="ghost" onClick={() => onPick(null)}>
            移除
          </Button>
        )}
      </div>
    </Field>
  );

  return (
    <>
      <PageHeader
        title="全站基本設定"
        hint="這些資料會用在 SEO、結構化資料與頁尾。請只填寫已經確認的資訊 —— 留空的欄位系統不會自行產生內容。"
        actions={
          <Button variant="primary" icon="check" disabled={busy} onClick={() => void save()}>
            {busy ? '儲存中…' : '儲存設定'}
          </Button>
        }
      />
      <PageBody>
        {msg && <Alert tone="success">{msg}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}

        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="網站識別">
            <div className="space-y-3">
              <Field label="網站名稱">
                <TextInput value={s.siteName} onChange={(v) => set('siteName', v)} />
              </Field>
              <Field label="網站標語">
                <TextInput value={s.tagline} onChange={(v) => set('tagline', v)} />
              </Field>
              {imageField('Logo', s.logo, (r) => set('logo', r))}
              {imageField('Favicon', s.favicon, (r) => set('favicon', r), '建議 512 × 512 的 PNG')}
            </div>
          </Card>

          <Card title="聯絡與營業資訊">
            <div className="space-y-3">
              <Alert tone="warn">以下資訊目前全部待確認，請填入實際資料；留空就不會出現在網站上。</Alert>
              <Field label="聯絡電話">
                <TextInput value={s.contactPhone} onChange={(v) => set('contactPhone', v)} placeholder="待確認" />
              </Field>
              <Field label="Email">
                <TextInput value={s.contactEmail} onChange={(v) => set('contactEmail', v)} placeholder="待確認" />
              </Field>
              <Field label="地址">
                <TextInput value={s.address} onChange={(v) => set('address', v)} placeholder="待確認" />
              </Field>
              <Field label="營業時間">
                <TextInput value={s.businessHours} onChange={(v) => set('businessHours', v)} placeholder="待確認" />
              </Field>
              <Field label="統一編號">
                <TextInput value={s.taxId} onChange={(v) => set('taxId', v)} placeholder="待確認" />
              </Field>
              <Field label="版權文字">
                <TextInput value={s.copyright} onChange={(v) => set('copyright', v)} />
              </Field>
            </div>
          </Card>

          <Card title="預設 SEO">
            <div className="space-y-3">
              <Field label="標題樣板" hint="%s 會替換成頁面標題">
                <TextInput value={s.defaultSeo.titleTemplate} onChange={(v) => set('defaultSeo', { ...s.defaultSeo, titleTemplate: v })} />
              </Field>
              <Field label="預設頁面說明">
                <TextArea
                  value={s.defaultSeo.description}
                  rows={3}
                  onChange={(v) => set('defaultSeo', { ...s.defaultSeo, description: v })}
                />
              </Field>
              {imageField(
                '預設社群分享圖',
                s.defaultSeo.ogImage,
                (r) => set('defaultSeo', { ...s.defaultSeo, ogImage: r }),
                '建議 1200 × 630',
              )}
            </div>
          </Card>

          <Card title="網站分析">
            <div className="space-y-3">
              <Alert tone="info">
                為了安全，這裡只接受符合格式的追蹤 ID，不開放自行填入任意 HTML 或 JavaScript。
              </Alert>
              <Field label="Google Analytics ID" hint="格式如 G-XXXXXXXXXX">
                <TextInput value={s.analytics.gaId} onChange={(v) => set('analytics', { ...s.analytics, gaId: v })} placeholder="G-" />
              </Field>
              <Field label="Meta Pixel ID" hint="純數字">
                <TextInput
                  value={s.analytics.metaPixelId}
                  onChange={(v) => set('analytics', { ...s.analytics, metaPixelId: v })}
                />
              </Field>
            </div>
          </Card>
        </div>
      </PageBody>
    </>
  );
}

/* ================================================================== */
/* SEO 設定（首頁）                                                    */
/* ================================================================== */

export function SeoPage() {
  return (
    <>
      <PageHeader
        title="SEO 設定"
        hint="首頁的 Title / Description / OG 圖片在視覺化編輯器的「SEO」按鈕中設定，與版面一起透過發布機制更新。"
      />
      <PageBody>
        <Card title="目前的 SEO 機制">
          <ul className="space-y-1.5 text-[13px] leading-relaxed text-slate-600">
            <li>・每個頁面都有獨立的 Title 與 Meta Description，由 Worker 在輸出 HTML 時寫入 head。</li>
            <li>・自動產生 Open Graph 與 Twitter Card 標籤。</li>
            <li>・自動產生 Canonical URL。</li>
            <li>・
              <a className="text-brand-600 underline" href="/sitemap.xml" target="_blank" rel="noreferrer">
                /sitemap.xml
              </a>{' '}
              會列出所有已發布的頁面、商品與消息。
            </li>
            <li>・
              <a className="text-brand-600 underline" href="/robots.txt" target="_blank" rel="noreferrer">
                /robots.txt
              </a>{' '}
              在正式環境允許收錄並排除 /admin 與 /api；開發與測試環境則全面禁止收錄。
            </li>
            <li>・結構化資料（JSON-LD）只輸出你已在「全站基本設定」填寫的欄位，不會自行編造營業資訊。</li>
            <li>・圖片都有 ALT 欄位、使用 lazy loading，主視覺第一張採用優先載入。</li>
          </ul>
          <div className="mt-3 flex gap-2">
            <Button variant="primary" icon="settings" onClick={() => (location.href = '/admin/editor')}>
              前往編輯器設定首頁 SEO
            </Button>
            <Button icon="settings" onClick={() => (location.href = '/admin/settings')}>
              全站預設 SEO
            </Button>
          </div>
        </Card>
      </PageBody>
    </>
  );
}

/* ================================================================== */
/* 發布版本管理                                                        */
/* ================================================================== */

export function VersionsPage() {
  const [versions, setVersions] = useState<PageVersion[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listVersions('home');
      setVersions(res.versions);
      setCurrentId(res.currentVersionId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '載入失敗');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const restore = async (v: PageVersion) => {
    if (!confirm(`要把「${v.label}」載入成首頁草稿嗎？\n\n不會立刻改動正式網站，載入後可先在編輯器檢查再發布。`)) return;
    setBusy(v.id);
    setMsg('');
    try {
      await api.restoreVersion('home', v.id);
      setMsg(`已把「${v.label}」載入草稿。請到編輯器檢查後再發布。`);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '還原失敗');
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <PageHeader
        title="發布版本管理"
        hint="每次發布首頁都會留下一個版本。還原只會載入草稿，不會直接改動正式網站。"
        actions={
          <Button icon="settings" onClick={() => (location.href = '/admin/editor')}>
            開啟編輯器
          </Button>
        }
      />
      <PageBody>
        {msg && <Alert tone="success">{msg}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : versions.length === 0 ? (
          <EmptyState icon="clock" title="還沒有版本紀錄" hint="第一次發布首頁後就會出現版本紀錄。" />
        ) : (
          <Table head={['版本', '類型', '操作者', '備註', '建立時間', '']}>
            {versions.map((v) => (
              <Row key={v.id}>
                <Cell>
                  <span className="font-medium text-slate-800">{v.label}</span>
                  {v.id === currentId && (
                    <span className="ml-2">
                      <Badge tone="green">目前正式版</Badge>
                    </span>
                  )}
                </Cell>
                <Cell className="text-slate-500">
                  {v.kind === 'publish' ? '發布' : v.kind === 'restore' ? '還原' : '自動快照'}
                </Cell>
                <Cell className="text-slate-500">{v.createdByName || '—'}</Cell>
                <Cell className="max-w-[260px] text-slate-500">
                  <span className="block truncate" title={v.note}>
                    {v.note || '—'}
                  </span>
                </Cell>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(v.createdAt)}</Cell>
                <Cell>
                  <span className="flex justify-end">
                    <Button size="xs" icon="arrowUp" disabled={busy === v.id} onClick={() => void restore(v)}>
                      {busy === v.id ? '還原中…' : '還原'}
                    </Button>
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </PageBody>
    </>
  );
}

/* ================================================================== */
/* 管理員帳號                                                          */
/* ================================================================== */

export function AdminsPage({ me }: { me: AdminUser }) {
  const [list, setList] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ username: '', password: '', email: '', role: 'editor' });
  const [resetting, setResetting] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listAdmins();
      setList(res.admins);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '載入失敗');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    setError('');
    setMsg('');
    try {
      await api.createAdmin(form);
      setAdding(false);
      setForm({ username: '', password: '', email: '', role: 'editor' });
      setMsg('帳號已建立。該帳號首次登入後建議立即變更密碼。');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '建立失敗');
    }
  };

  const toggleStatus = async (a: AdminUser) => {
    try {
      await api.updateAdmin(a.id, { status: a.status === 'active' ? 'disabled' : 'active' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '更新失敗');
    }
  };

  const resetPassword = async () => {
    if (!resetting) return;
    setError('');
    try {
      await api.updateAdmin(resetting.id, { password: newPassword });
      setResetting(null);
      setNewPassword('');
      setMsg('密碼已重設，該帳號的所有登入已失效。');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '重設失敗');
    }
  };

  const remove = async (a: AdminUser) => {
    if (!confirm(`確定刪除帳號「${a.username}」？`)) return;
    try {
      await api.deleteAdmin(a.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '刪除失敗');
    }
  };

  const roleLabel = (r: AdminUser['role']) => (r === 'owner' ? '擁有者' : r === 'admin' ? '管理員' : '編輯者');

  return (
    <>
      <PageHeader
        title="管理員帳號"
        hint="本系統不開放公開註冊，帳號只能在這裡建立。密碼以 PBKDF2-SHA256（21 萬次迭代）雜湊儲存。"
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            新增管理員
          </Button>
        }
      />
      <PageBody>
        {msg && <Alert tone="success">{msg}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : (
          <Table head={['帳號', 'Email', '角色', '狀態', '最後登入', '建立時間', '']}>
            {list.map((a) => (
              <Row key={a.id}>
                <Cell>
                  <span className="font-medium text-slate-800">{a.username}</span>
                  {a.id === me.id && <span className="ml-1 text-[11px] text-slate-400">（你）</span>}
                  {a.mustChangePassword && (
                    <span className="ml-1">
                      <Badge tone="amber">建議改密碼</Badge>
                    </span>
                  )}
                </Cell>
                <Cell className="text-slate-500">{a.email || '—'}</Cell>
                <Cell className="text-slate-500">{roleLabel(a.role)}</Cell>
                <Cell>{a.status === 'active' ? <Badge tone="green">啟用</Badge> : <Badge tone="red">停用</Badge>}</Cell>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(a.lastLoginAt)}</Cell>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(a.createdAt)}</Cell>
                <Cell>
                  <span className="flex justify-end gap-1">
                    <Button size="xs" onClick={() => setResetting(a)}>
                      重設密碼
                    </Button>
                    {a.id !== me.id && a.role !== 'owner' && (
                      <>
                        <Button size="xs" onClick={() => void toggleStatus(a)}>
                          {a.status === 'active' ? '停用' : '啟用'}
                        </Button>
                        <IconButton icon="plus" label="刪除" tone="danger" onClick={() => void remove(a)} />
                      </>
                    )}
                  </span>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </PageBody>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="新增管理員"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void create()}>
              建立
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="帳號 *" hint="3–40 字，可用英數字、點、底線、減號">
            <TextInput value={form.username} autoFocus onChange={(v) => setForm({ ...form, username: v })} />
          </Field>
          <Field label="密碼 *" hint="至少 10 字元，且包含大寫、小寫、數字、符號中至少三類">
            <TextInput value={form.password} type="password" onChange={(v) => setForm({ ...form, password: v })} />
          </Field>
          <Field label="Email">
            <TextInput value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
          </Field>
          <Field label="角色">
            <Select
              value={form.role}
              options={[
                { value: 'editor', label: '編輯者（可編輯與發布內容）' },
                { value: 'admin', label: '管理員（可管理帳號與刪除資料）' },
              ]}
              onChange={(v) => setForm({ ...form, role: v })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(resetting)}
        onClose={() => setResetting(null)}
        title={`重設「${resetting?.username ?? ''}」的密碼`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetting(null)}>
              取消
            </Button>
            <Button variant="primary" onClick={() => void resetPassword()}>
              重設密碼
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="warn">重設後該帳號目前所有的登入都會立即失效。</Alert>
          <Field label="新密碼" hint="至少 10 字元，且包含大寫、小寫、數字、符號中至少三類">
            <TextInput value={newPassword} type="password" onChange={setNewPassword} autoFocus />
          </Field>
        </div>
      </Modal>
    </>
  );
}

/* ================================================================== */
/* 操作紀錄                                                            */
/* ================================================================== */

export function AuditPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(100);

  useEffect(() => {
    setLoading(true);
    api
      .listAudit(limit)
      .then((res) => setEntries(res.entries))
      .catch((e) => setError(e instanceof ApiError ? e.message : '載入失敗'))
      .finally(() => setLoading(false));
  }, [limit]);

  return (
    <>
      <PageHeader
        title="操作紀錄"
        hint="記錄登入、發布、內容修改與帳號變更等重要操作。自動儲存草稿不會寫入紀錄，避免淹沒重要事件。"
        actions={
          <span className="w-28">
            <NumberInput value={limit} min={20} max={300} step={20} onChange={(v) => setLimit(v ?? 100)} suffix="筆" />
          </span>
        }
      />
      <PageBody>
        {error && <Alert tone="error">{error}</Alert>}
        {loading ? (
          <Spinner />
        ) : entries.length === 0 ? (
          <EmptyState icon="shield" title="還沒有操作紀錄" />
        ) : (
          <Table head={['時間', '操作者', '動作', '對象', '詳細', 'IP']}>
            {entries.map((e) => (
              <Row key={e.id}>
                <Cell className="whitespace-nowrap text-[11px] text-slate-400">{fmtDate(e.createdAt)}</Cell>
                <Cell className="text-slate-700">{e.username || '系統'}</Cell>
                <Cell>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{e.action}</code>
                </Cell>
                <Cell className="max-w-[180px] text-slate-500">
                  <span className="block truncate">{e.target || '—'}</span>
                </Cell>
                <Cell className="max-w-[280px] text-slate-500">
                  <span className="block truncate" title={e.detail}>
                    {e.detail || '—'}
                  </span>
                </Cell>
                <Cell className="text-[11px] text-slate-400">{e.ip || '—'}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </PageBody>
    </>
  );
}

export { Toggle };
