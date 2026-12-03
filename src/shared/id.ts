/** 跨環境（瀏覽器 / Worker / Node）通用的 id 產生器 */
export function uid(prefix = ''): string {
  const g = globalThis as { crypto?: Crypto };
  let core: string;
  if (g.crypto?.randomUUID) {
    core = g.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  } else if (g.crypto?.getRandomValues) {
    const a = new Uint8Array(6);
    g.crypto.getRandomValues(a);
    core = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    core = Math.random().toString(16).slice(2, 14);
  }
  return prefix ? `${prefix}_${core}` : core;
}

/** 可讀的 slug（用於頁面 / 商品網址） */
export function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || uid('p')
  );
}
