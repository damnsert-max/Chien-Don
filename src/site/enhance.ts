/**
 * 正式網站的互動腳本。
 *
 * 頁面本身由 Worker 在伺服器端就渲染完成，瀏覽器拿到的是完整的 HTML。
 * 這支檔案只負責「HTML 做不到的那幾件事」：手機選單、輪播、回到頂端。
 *
 * 刻意不用任何框架。整支不到 3KB，而且就算它載入失敗，
 * 網站的內容、連結、版面全部照常 —— 只是輪播不會自動換頁而已。
 * 這是整個前台「不容易出錯」的關鍵：不把內容的呈現押在 JavaScript 上。
 */
import '../styles/site.css';
import './site-extra.css';

/** 手機版漢堡選單：只是切換 header 上的 data-open，顯示與否交給 CSS */
function menu(): void {
  for (const header of document.querySelectorAll<HTMLElement>('.cd-header')) {
    const burger = header.querySelector<HTMLButtonElement>('.cd-burger');
    if (!burger) continue;

    const setOpen = (open: boolean): void => {
      header.dataset.open = open ? 'true' : 'false';
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    };

    burger.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(header.dataset.open !== 'true');
    });

    // 點選單裡的連結之後要收起來，否則跳到錨點時選單還蓋在上面
    header.querySelector('.cd-header-drawer')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('a')) setOpen(false);
    });

    document.addEventListener('click', (e) => {
      if (!header.contains(e.target as Node)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });
  }
}

/** 主視覺輪播：所有圖都已經在 DOM 裡，換頁只是把 data-active 移到下一張 */
function carousel(): void {
  for (const stage of document.querySelectorAll<HTMLElement>('.cd-hero-stage')) {
    const slides = [...stage.querySelectorAll<HTMLElement>('.cd-hero-slide')];
    if (slides.length < 2) continue;

    const dots = [...stage.querySelectorAll<HTMLElement>('.cd-hero-dot')];
    let at = Math.max(0, slides.findIndex((s) => s.dataset.active === 'true'));
    let timer: ReturnType<typeof setInterval> | null = null;

    const show = (n: number): void => {
      at = (n + slides.length) % slides.length;
      slides.forEach((s, i) => {
        const on = i === at;
        s.dataset.active = on ? 'true' : 'false';
        if (on) s.removeAttribute('aria-hidden');
        else s.setAttribute('aria-hidden', 'true');
      });
      dots.forEach((d, i) => {
        if (i === at) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
    };

    stage.querySelector('[data-dir="prev"]')?.addEventListener('click', () => {
      show(at - 1);
      restart();
    });
    stage.querySelector('[data-dir="next"]')?.addEventListener('click', () => {
      show(at + 1);
      restart();
    });
    dots.forEach((d, i) =>
      d.addEventListener('click', () => {
        show(i);
        restart();
      }),
    );

    const interval = Number(stage.dataset.interval || 0);
    function restart(): void {
      if (timer) clearInterval(timer);
      if (!interval) return;
      timer = setInterval(() => show(at + 1), Math.max(2000, interval));
    }
    // 使用者看不到的時候不要空轉
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && timer) clearInterval(timer);
      else restart();
    });
    restart();
  }
}

/** 回到頂端 */
function toTop(): void {
  for (const btn of document.querySelectorAll<HTMLElement>('.cd-totop')) {
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }
}

function init(): void {
  menu();
  carousel();
  toTop();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
