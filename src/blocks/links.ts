/**
 * 站內錨點連結的有效性判斷。
 *
 * 首頁的選單、快速連結、頁尾連結都是用 `#products` 這種錨點跳到某個區塊。
 * 一旦那個區塊在後台被隱藏，它的 <section id> 就不會輸出，
 * 連結就變成「點了沒反應」—— 而且沒有任何地方會提醒。
 *
 * 這裡集中判斷，讓正式網站把失效的連結藏起來、後台在發布前就警告，
 * 兩邊用的是同一套規則。
 */

/** 是否為站內錨點連結（#products、#top…） */
export function isAnchorHref(href: string): boolean {
  return typeof href === 'string' && href.startsWith('#') && href.length > 1;
}

/**
 * 這個連結在正式網站上會不會「點了沒反應」。
 * 只檢查站內錨點；外部網址與 mailto / tel 一律視為有效，不在這裡判斷。
 */
export function isDeadAnchor(href: string, anchors: ReadonlySet<string>): boolean {
  return isAnchorHref(href) && !anchors.has(href.slice(1));
}
