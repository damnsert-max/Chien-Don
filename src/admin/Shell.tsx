/** 後台外框：側邊選單 + 標頭 */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@shared/icons';
import { api } from './api';
import { Alert, Button, Field, Modal, TextInput } from './ui';
import type { AdminUser } from '@shared/types';

export interface NavEntry {
  key: string;
  path: string;
  label: string;
  icon: string;
  group: string;
  roles?: AdminUser['role'][];
}

export const NAV: NavEntry[] = [
  { key: 'dashboard', path: '/admin', label: 'Dashboard', icon: 'grid', group: '總覽' },
  { key: 'editor', path: '/admin/editor', label: '首頁視覺化編輯器', icon: 'settings', group: '網站內容' },
  { key: 'quicklinks', path: '/admin/quick-links', label: '快速連結管理', icon: 'arrowRight', group: '網站內容' },
  { key: 'pages', path: '/admin/pages', label: '頁面管理', icon: 'file', group: '網站內容' },
  { key: 'news', path: '/admin/news', label: '最新消息', icon: 'calendar', group: '網站內容' },
  { key: 'products', path: '/admin/products', label: '商品管理', icon: 'bowl', group: '商品' },
  { key: 'categories', path: '/admin/categories', label: '商品分類', icon: 'tag', group: '商品' },
  { key: 'media', path: '/admin/media', label: '圖片素材庫', icon: 'package', group: '素材' },
  { key: 'seo', path: '/admin/seo', label: 'SEO 設定', icon: 'globe', group: '設定' },
  { key: 'settings', path: '/admin/settings', label: '全站基本設定', icon: 'settings', group: '設定' },
  { key: 'versions', path: '/admin/versions', label: '發布版本管理', icon: 'clock', group: '設定' },
  { key: 'admins', path: '/admin/admins', label: '管理員帳號', icon: 'users', group: '系統', roles: ['owner', 'admin'] },
  { key: 'audit', path: '/admin/audit', label: '操作紀錄', icon: 'shield', group: '系統', roles: ['owner', 'admin'] },
];

export function Shell({
  admin,
  active,
  onLogout,
  children,
}: {
  admin: AdminUser;
  active: string;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const groups = Array.from(new Set(NAV.map((n) => n.group)));
  const visible = NAV.filter((n) => !n.roles || n.roles.includes(admin.role));

  return (
    <div className="flex h-screen">
      <aside className="flex w-[232px] flex-none flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white">
            <Icon name="bowl" size={17} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-800">簡水餃</p>
            <p className="text-[10px] text-slate-400">管理後台</p>
          </div>
        </div>

        <nav className="cd-thin flex-1 overflow-auto px-2 py-3">
          {groups.map((g) => {
            const items = visible.filter((n) => n.group === g);
            if (!items.length) return null;
            return (
              <div key={g} className="mb-3">
                <p className="mb-1 px-2 text-[10px] font-bold tracking-widest text-slate-400">{g}</p>
                {items.map((n) => (
                  <a
                    key={n.key}
                    href={n.path}
                    className={`mb-0.5 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] transition ${
                      active === n.key
                        ? 'bg-brand-50 font-semibold text-brand-700'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon name={n.icon} size={15} />
                    {n.label}
                  </a>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-2">
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="mb-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-slate-600 hover:bg-slate-50"
          >
            <Icon name="external-link" size={15} />
            開啟正式網站
          </a>
          <div className="rounded-lg bg-slate-50 px-2.5 py-2">
            <p className="truncate text-[12px] font-semibold text-slate-700">{admin.username}</p>
            <p className="text-[10px] text-slate-400">
              {admin.role === 'owner' ? '擁有者' : admin.role === 'admin' ? '管理員' : '編輯者'}
            </p>
            <div className="mt-1.5 flex gap-1">
              <Button size="xs" full onClick={() => setShowPassword(true)}>
                改密碼
              </Button>
              <Button size="xs" full onClick={onLogout}>
                登出
              </Button>
            </div>
          </div>
        </div>
      </aside>

      <main className="cd-thin min-w-0 flex-1 overflow-auto">{children}</main>

      <ChangePasswordModal open={showPassword} onClose={() => setShowPassword(false)} />
    </div>
  );
}

function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    setMsg('');
    if (next !== confirm) {
      setError('兩次輸入的新密碼不一致');
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setMsg('密碼已更新，其他裝置的登入已全部失效。');
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="變更密碼"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            關閉
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()}>
            {busy ? '更新中…' : '更新密碼'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert tone="error">{error}</Alert>}
        {msg && <Alert tone="success">{msg}</Alert>}
        <Field label="目前密碼">
          <TextInput value={current} onChange={setCurrent} type="password" autoComplete="current-password" />
        </Field>
        <Field label="新密碼" hint="至少 10 個字元，且包含大寫、小寫、數字、符號中至少三類">
          <TextInput value={next} onChange={setNext} type="password" autoComplete="new-password" />
        </Field>
        <Field label="再次輸入新密碼">
          <TextInput value={confirm} onChange={setConfirm} type="password" autoComplete="new-password" />
        </Field>
      </div>
    </Modal>
  );
}
