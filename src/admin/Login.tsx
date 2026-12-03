/** 後台登入頁 */
import { useEffect, useState } from 'react';
import { api, ApiError } from './api';
import { Alert, Button, Field, TextInput } from './ui';
import { Icon } from '@shared/icons';
import type { AdminUser } from '@shared/types';

export default function Login({ onLoggedIn }: { onLoggedIn: (admin: AdminUser) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');

  useEffect(() => {
    document.title = '登入管理後台｜簡水餃';
  }, []);

  const submit = async () => {
    if (!username || !password) {
      setError('請輸入帳號與密碼');
      return;
    }
    setBusy(true);
    setError('');
    setForgotMsg('');
    try {
      const res = await api.login(username.trim(), password);
      onLoggedIn(res.admin);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : '登入失敗，請稍後再試');
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError('');
    try {
      const res = await api.forgotPassword(username.trim());
      setForgotMsg(res.message);
    } catch (e) {
      setForgotMsg(e instanceof ApiError ? e.message : '請求失敗');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f7f9] p-4">
      <div className="w-full max-w-sm">
        <div className="mb-5 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500 text-white">
            <Icon name="bowl" size={24} />
          </div>
          <h1 className="text-xl font-bold text-slate-800">簡水餃　管理後台</h1>
          <p className="mt-1 text-xs text-slate-400">請使用管理員帳號登入</p>
        </div>

        <form
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {error && <Alert tone="error">{error}</Alert>}
          {forgotMsg && <Alert tone="info">{forgotMsg}</Alert>}

          <Field label="帳號">
            <TextInput
              value={username}
              onChange={setUsername}
              name="username"
              autoComplete="username"
              autoFocus
              placeholder="管理員帳號"
            />
          </Field>
          <Field label="密碼">
            <TextInput
              value={password}
              onChange={setPassword}
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="密碼"
            />
          </Field>

          <Button type="submit" variant="primary" full disabled={busy} icon="shield">
            {busy ? '登入中…' : '登入'}
          </Button>

          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
            <button type="button" className="underline hover:text-slate-600" onClick={() => void forgot()}>
              忘記密碼？
            </button>
            <a href="/" className="underline hover:text-slate-600">
              回到網站首頁
            </a>
          </div>
        </form>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
          本系統不開放公開註冊。管理員帳號只能由現有管理員在後台建立。
          <br />
          連續登入失敗會暫時鎖定，請稍後再試。
        </p>
      </div>
    </div>
  );
}
