/**
 * 後台 API 客戶端
 * 所有變更類請求都會自動帶上 CSRF token（來自 cd_csrf cookie）。
 */
import type {
  AdminUser,
  AuditEntry,
  MediaItem,
  NewsPost,
  PageDoc,
  PageSummary,
  PageVersion,
  Product,
  ProductCategory,
  SiteSettings,
} from '@shared/types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function csrfToken(): string {
  const m = document.cookie.match(/(?:^|;\s*)cd_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && method !== 'HEAD') headers['X-CSRF-Token'] = csrfToken();

  const res = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error || `請求失敗（${res.status}）`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

const get = <T>(p: string) => request<T>('GET', p);
const post = <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {});
const put = <T>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {});
const patch = <T>(p: string, b?: unknown) => request<T>('PATCH', p, b ?? {});
const del = <T>(p: string) => request<T>('DELETE', p);

/* ------------------------------ 認證 ------------------------------ */

export const api = {
  login: (username: string, password: string, turnstileToken?: string) =>
    post<{ ok: true; admin: AdminUser; csrfToken: string }>('/api/auth/login', {
      username,
      password,
      turnstileToken,
    }),
  logout: () => post<{ ok: true }>('/api/auth/logout'),
  me: () => get<{ ok: true; admin: AdminUser; csrfToken: string }>('/api/auth/me'),
  changePassword: (current: string, next: string) =>
    post<{ ok: true }>('/api/auth/password', { current, next }),
  forgotPassword: (username: string) =>
    post<{ ok: true; message: string }>('/api/auth/forgot', { username }),

  /* ---------------------------- 頁面 ---------------------------- */
  listPages: () => get<{ ok: true; pages: PageSummary[] }>('/api/admin/pages'),
  createPage: (title: string, slug: string) =>
    post<{ ok: true; page: PageSummary }>('/api/admin/pages', { title, slug }),
  deletePage: (slug: string) => del<{ ok: true }>(`/api/admin/pages/${slug}`),

  getDraft: (slug: string) =>
    get<{ ok: true; page: PageSummary; doc: PageDoc; publishedDoc: PageDoc | null }>(
      `/api/admin/pages/${slug}/draft`,
    ),
  saveDraft: (slug: string, doc: PageDoc, silent = false) =>
    put<{ ok: true; savedAt: string; doc: PageDoc }>(`/api/admin/pages/${slug}/draft`, { doc, silent }),
  publish: (slug: string, doc: PageDoc, note = '') =>
    post<{ ok: true; publishedAt: string; versionId: string; page: PageSummary }>(
      `/api/admin/pages/${slug}/publish`,
      { doc, note },
    ),
  listVersions: (slug: string) =>
    get<{ ok: true; versions: PageVersion[]; currentVersionId: string | null }>(
      `/api/admin/pages/${slug}/versions`,
    ),
  getVersion: (slug: string, id: string) =>
    get<{ ok: true; doc: PageDoc }>(`/api/admin/pages/${slug}/versions/${id}`),
  restoreVersion: (slug: string, id: string) =>
    post<{ ok: true; doc: PageDoc; restoredFrom: string }>(
      `/api/admin/pages/${slug}/versions/${id}/restore`,
    ),

  /* ---------------------------- 素材 ---------------------------- */
  listMedia: (q = '', category = '') =>
    get<{ ok: true; items: MediaItem[]; categories: string[] }>(
      `/api/admin/media?q=${encodeURIComponent(q)}&category=${encodeURIComponent(category)}`,
    ),
  uploadMedia: async (file: File, category: string, alt: string) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('category', category);
    fd.append('alt', alt);
    fd.append('csrfToken', csrfToken());
    const res = await fetch('/api/admin/media', { method: 'POST', body: fd, credentials: 'same-origin' });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; item?: MediaItem; error?: string } | null;
    if (!res.ok || !data?.ok) throw new ApiError(res.status, data?.error || '上傳失敗');
    return data.item as MediaItem;
  },
  updateMedia: (id: string, body: { alt?: string; category?: string; focalX?: number; focalY?: number }) =>
    patch<{ ok: true; item: MediaItem }>(`/api/admin/media/${id}`, body),
  deleteMedia: (id: string) => del<{ ok: true }>(`/api/admin/media/${id}`),

  /* ------------------------- 商品 / 消息 ------------------------- */
  listProducts: () => get<{ ok: true; products: Product[] }>('/api/admin/products'),
  createProduct: (body: Record<string, unknown>) =>
    post<{ ok: true; id: string }>('/api/admin/products', body),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    put<{ ok: true; id: string }>(`/api/admin/products/${id}`, body),
  deleteProduct: (id: string) => del<{ ok: true }>(`/api/admin/products/${id}`),

  listCategories: () => get<{ ok: true; categories: ProductCategory[] }>('/api/admin/categories'),
  createCategory: (body: Record<string, unknown>) =>
    post<{ ok: true; id: string }>('/api/admin/categories', body),
  updateCategory: (id: string, body: Record<string, unknown>) =>
    put<{ ok: true; id: string }>(`/api/admin/categories/${id}`, body),
  deleteCategory: (id: string) => del<{ ok: true }>(`/api/admin/categories/${id}`),

  listNews: () => get<{ ok: true; news: NewsPost[] }>('/api/admin/news'),
  createNews: (body: Record<string, unknown>) => post<{ ok: true; id: string }>('/api/admin/news', body),
  updateNews: (id: string, body: Record<string, unknown>) =>
    put<{ ok: true; id: string }>(`/api/admin/news/${id}`, body),
  deleteNews: (id: string) => del<{ ok: true }>(`/api/admin/news/${id}`),

  /* ----------------------- 設定 / 帳號 / 紀錄 ----------------------- */
  getSettings: () => get<{ ok: true; settings: SiteSettings }>('/api/admin/settings'),
  updateSettings: (settings: SiteSettings) =>
    put<{ ok: true; settings: SiteSettings }>('/api/admin/settings', { settings }),

  listAdmins: () => get<{ ok: true; admins: AdminUser[] }>('/api/admin/admins'),
  createAdmin: (body: { username: string; password: string; email: string; role: string }) =>
    post<{ ok: true; admin: AdminUser }>('/api/admin/admins', body),
  updateAdmin: (id: string, body: Record<string, unknown>) =>
    put<{ ok: true; admin: AdminUser }>(`/api/admin/admins/${id}`, body),
  deleteAdmin: (id: string) => del<{ ok: true }>(`/api/admin/admins/${id}`),

  listAudit: (limit = 100) => get<{ ok: true; entries: AuditEntry[] }>(`/api/admin/audit?limit=${limit}`),

  dashboard: () =>
    get<{
      ok: true;
      stats: {
        products: number;
        published: number;
        categories: number;
        news: number;
        media: number;
        versions: number;
        admins: number;
      };
      home: { publishedAt: string | null; draftUpdatedAt: string | null; hasUnpublishedChanges: boolean };
      recent: { username: string; action: string; target: string; createdAt: string }[];
    }>('/api/admin/dashboard'),
};
