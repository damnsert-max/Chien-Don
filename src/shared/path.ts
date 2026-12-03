/**
 * 以路徑字串讀寫巢狀物件（不可變更新）。
 * 編輯器用 path 定位「第幾張輪播的標題」這類欄位，
 * 例如 slides.0.headline / buttons.2.label。
 */

export type Path = string;

const parse = (path: Path): (string | number)[] =>
  path
    .split('.')
    .filter((s) => s !== '')
    .map((s) => (/^\d+$/.test(s) ? Number(s) : s));

export function getAt<T = unknown>(obj: unknown, path: Path): T | undefined {
  let cur: unknown = obj;
  for (const k of parse(path)) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string | number, unknown>)[k];
  }
  return cur as T;
}

/** 回傳新物件，原物件不被修改 */
export function setAt<T>(obj: T, path: Path, value: unknown): T {
  const keys = parse(path);
  if (keys.length === 0) return value as T;

  const clone = (node: unknown, key: string | number): unknown => {
    if (Array.isArray(node)) return node.slice();
    if (node && typeof node === 'object') return { ...(node as object) };
    return typeof key === 'number' ? [] : {};
  };

  const root = clone(obj, keys[0]) as Record<string | number, unknown>;
  let cur = root;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    cur[k] = clone(cur[k], keys[i + 1]);
    cur = cur[k] as Record<string | number, unknown>;
  }
  cur[keys[keys.length - 1]] = value;
  return root as T;
}

/** 刪除陣列中的某個索引 */
export function removeAt<T>(obj: T, arrayPath: Path, index: number): T {
  const arr = getAt<unknown[]>(obj, arrayPath);
  if (!Array.isArray(arr)) return obj;
  return setAt(obj, arrayPath, arr.filter((_, i) => i !== index));
}

/** 在陣列尾端新增 */
export function pushAt<T>(obj: T, arrayPath: Path, item: unknown): T {
  const arr = getAt<unknown[]>(obj, arrayPath);
  return setAt(obj, arrayPath, [...(Array.isArray(arr) ? arr : []), item]);
}

/** 在指定位置插入 */
export function insertAt<T>(obj: T, arrayPath: Path, index: number, item: unknown): T {
  const arr = getAt<unknown[]>(obj, arrayPath);
  const next = Array.isArray(arr) ? arr.slice() : [];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return setAt(obj, arrayPath, next);
}

/** 陣列內搬移（拖曳排序用） */
export function moveAt<T>(obj: T, arrayPath: Path, from: number, to: number): T {
  const arr = getAt<unknown[]>(obj, arrayPath);
  if (!Array.isArray(arr)) return obj;
  if (from === to || from < 0 || from >= arr.length) return obj;
  const next = arr.slice();
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return setAt(obj, arrayPath, next);
}

/** 深層複製（結構化複製，用於複製區塊 / 按鈕） */
export function deepClone<T>(v: T): T {
  if (typeof structuredClone === 'function') return structuredClone(v);
  return JSON.parse(JSON.stringify(v)) as T;
}
