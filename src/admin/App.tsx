/** 後台進入點：登入檢查 + 路由 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { api, ApiError } from './api';
import Login from './Login';
import { NAV, Shell } from './Shell';
import { Alert, Spinner } from './ui';
import { PageBody } from './pages/common';
import type { AdminUser } from '@shared/types';

const Editor = lazy(() => import('./editor/Editor'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const MediaPage = lazy(() => import('./pages/MediaPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const NewsPage = lazy(() => import('./pages/NewsPage'));
const QuickLinksPage = lazy(() => import('./pages/QuickLinksPage'));

type Route =
  | 'dashboard'
  | 'editor'
  | 'quicklinks'
  | 'pages'
  | 'news'
  | 'products'
  | 'categories'
  | 'media'
  | 'seo'
  | 'settings'
  | 'versions'
  | 'admins'
  | 'audit';

function routeFromPath(path: string): Route {
  const clean = path.replace(/\/+$/, '') || '/admin';
  const hit = NAV.find((n) => n.path === clean);
  if (hit) return hit.key as Route;
  return 'dashboard';
}

export default function App() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [route, setRoute] = useState<Route>(() => routeFromPath(location.pathname));

  useEffect(() => {
    api
      .me()
      .then((res) => setAdmin(res.admin))
      .catch((e) => {
        if (!(e instanceof ApiError) || e.status !== 401) {
          console.error(e);
        }
      })
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const entry = NAV.find((n) => n.key === route);
    document.title = `${entry ? entry.label : '管理後台'}｜簡水餃`;
  }, [route]);

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner label="檢查登入狀態…" />
      </div>
    );
  }

  if (!admin) {
    return <Login onLoggedIn={setAdmin} />;
  }

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      location.href = '/admin';
    }
  };

  // 編輯器需要整個畫面，不套後台側邊欄
  if (route === 'editor') {
    return (
      <Suspense fallback={<Spinner label="載入編輯器…" />}>
        <div className="h-screen">
          <Editor slug="home" />
        </div>
      </Suspense>
    );
  }

  return (
    <Shell admin={admin} active={route} onLogout={() => void logout()}>
      <Suspense fallback={<Spinner />}>
        <RouteView route={route} admin={admin} />
      </Suspense>
    </Shell>
  );
}

function RouteView({ route, admin }: { route: Route; admin: AdminUser }) {
  switch (route) {
    case 'dashboard':
      return <Dashboard />;
    case 'media':
      return <MediaPage />;
    case 'products':
      return <ProductsPage />;
    case 'news':
      return <NewsPage />;
    case 'quicklinks':
      return <QuickLinksPage />;
    default:
      return <SystemRoute route={route} admin={admin} />;
  }
}

/** 系統類頁面集中在一個 chunk，減少載入次數 */
function SystemRoute({ route, admin }: { route: Route; admin: AdminUser }) {
  const [mod, setMod] = useState<typeof import('./pages/SystemPages') | null>(null);
  const [cat, setCat] = useState<typeof import('./pages/ProductsPage') | null>(null);

  useEffect(() => {
    void import('./pages/SystemPages').then(setMod);
    if (route === 'categories') void import('./pages/ProductsPage').then(setCat);
  }, [route]);

  if (route === 'categories') {
    if (!cat) return <Spinner />;
    return <cat.CategoriesPage />;
  }
  if (!mod) return <Spinner />;

  switch (route) {
    case 'pages':
      return <mod.PagesPage />;
    case 'settings':
      return <mod.SettingsPage />;
    case 'seo':
      return <mod.SeoPage />;
    case 'versions':
      return <mod.VersionsPage />;
    case 'admins':
      if (admin.role === 'editor') {
        return (
          <PageBody>
            <Alert tone="warn">你的角色沒有管理帳號的權限。</Alert>
          </PageBody>
        );
      }
      return <mod.AdminsPage me={admin} />;
    case 'audit':
      if (admin.role === 'editor') {
        return (
          <PageBody>
            <Alert tone="warn">你的角色沒有查看操作紀錄的權限。</Alert>
          </PageBody>
        );
      }
      return <mod.AuditPage />;
    default:
      return (
        <PageBody>
          <Alert tone="warn">找不到這個頁面。</Alert>
        </PageBody>
      );
  }
}
