export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  MEDIA: R2Bucket;
  ENVIRONMENT: string;
  SITE_URL: string;
  /** Cloudflare Turnstile（選用）：設定了才會在登入時驗證 */
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITEKEY?: string;
}

export const isProd = (env: Env): boolean => env.ENVIRONMENT === 'production';
