/**
 * 內建圖示集（全部自行繪製的中性線性圖示，不含任何品牌標誌）。
 * 快速連結、聯絡資訊、冷凍宅配等區塊的圖示選單都從這裡取。
 */
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;

const paths: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M9.5 21v-6h5v6',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  cart: 'M3 4h2.2l2.3 11.2A2 2 0 0 0 9.46 17h8.1a2 2 0 0 0 1.96-1.6L21 8H6.2M10 21h.01M17 21h.01',
  bag: 'M6 8h12l-1 12H7L6 8zM9 8V6a3 3 0 0 1 6 0v2',
  package: 'M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8',
  truck: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M6.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17.5 19a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  snowflake: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M12 7l-2.5-2.5M12 7l2.5-2.5M12 17l-2.5 2.5M12 17l2.5 2.5',
  phone: 'M4 4h4l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v4a16 16 0 0 1-16-16z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  chat: 'M21 12a8 8 0 0 1-8 8H8l-5 2 1.6-4.3A8 8 0 1 1 21 12z',
  users: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5H7A3.5 3.5 0 0 0 3.5 17.5V19M9.75 10.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5zM20.5 19v-1.5a3.5 3.5 0 0 0-2.6-3.38M15.5 4.2a3.25 3.25 0 0 1 0 6.1',
  'map-pin': 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
  star: 'M12 3.5l2.7 5.6 6.1.8-4.4 4.3 1.1 6.1L12 17.4 6.5 20.3l1.1-6.1L3.2 9.9l6.1-.8z',
  heart: 'M12 20s-7-4.3-7-9.2A4 4 0 0 1 12 8.2 4 4 0 0 1 19 10.8C19 15.7 12 20 12 20z',
  gift: 'M3 11h18v10H3zM3 7h18v4H3zM12 7v14M12 7S10.5 3 8 3a2 2 0 0 0 0 4M12 7s1.5-4 4-4a2 2 0 0 1 0 4',
  tag: 'M20 12.5 12.5 20 4 11.5V4h7.5L20 12.5zM8 8h.01',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.3A2.5 2.5 0 0 1 14.5 10c0 1.7-2.5 2-2.5 4M12 17.5h.01',
  file: 'M14 3H6v18h12V7l-4-4zM14 3v4h4M9 13h6M9 17h4',
  calendar: 'M4 6h16v15H4zM8 3v4M16 3v4M4 11h16',
  card: 'M3 6h18v12H3zM3 10h18M7 14.5h3',
  download: 'M12 3v12M7.5 11 12 15.5 16.5 11M4 20h16',
  'external-link': 'M14 4h6v6M20 4 11 13M18 14v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5',
  share: 'M9 12h6M12 4v9M8.5 7.5 12 4l3.5 3.5M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4',
  leaf: 'M5 19c0-8 5-13 14-14 1 10-4 15-11 15H5zM5 19c3-3 5-5 9-7',
  flame: 'M12 21a5.5 5.5 0 0 0 4-9.3C13.5 9 13 6 13 3c-3 2-6 5.5-6 10A5.5 5.5 0 0 0 12 21z',
  bowl: 'M3 11h18a9 9 0 0 1-18 0zM8 7.5c0-1.5 1-2 1-3.5M12 7c0-2 1.2-2.5 1.2-4M16 7.5c0-1.5 1-2 1-3.5',
  shield: 'M12 21s7-3.2 7-9V5.5L12 3 5 5.5V12c0 5.8 7 9 7 9zM9.5 12l1.8 1.8 3.4-3.6',
  check: 'M5 12.5 9.5 17 19 7.5',
  award: 'M12 14.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM8.8 13.8 7.5 21l4.5-2.5L16.5 21l-1.3-7.2',
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 14a7.9 7.9 0 0 0 0-4l2-1.2-2-3.4-2 1.2a7.9 7.9 0 0 0-3.4-2V2h-4v2.6a7.9 7.9 0 0 0-3.4 2l-2-1.2-2 3.4L4.6 10a7.9 7.9 0 0 0 0 4l-2 1.2 2 3.4 2-1.2a7.9 7.9 0 0 0 3.4 2V22h4v-2.6a7.9 7.9 0 0 0 3.4-2l2 1.2 2-3.4z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  arrowUp: 'M12 20V5M6 11l6-6 6 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c-2.5 2.5-3.5 5.6-3.5 9s1 6.5 3.5 9c2.5-2.5 3.5-5.6 3.5-9S14.5 5.5 12 3z',
};

export const ICON_NAMES = Object.keys(paths).sort();

/** 圖示分組，給後台的圖示挑選器用 */
export const ICON_GROUPS: { label: string; names: string[] }[] = [
  { label: '常用', names: ['home', 'grid', 'cart', 'bag', 'package', 'tag', 'star', 'heart', 'gift'] },
  { label: '聯絡', names: ['phone', 'mail', 'chat', 'map-pin', 'clock', 'users', 'globe', 'share'] },
  { label: '物流／商品', names: ['truck', 'snowflake', 'bowl', 'leaf', 'flame', 'shield', 'award', 'check'] },
  { label: '其他', names: ['info', 'help', 'file', 'calendar', 'card', 'download', 'external-link', 'search', 'settings', 'menu', 'arrowUp', 'arrowRight', 'plus'] },
];

export function Icon({ name, size = 20, ...rest }: { name: string; size?: number } & P) {
  const d = paths[name];
  if (!d) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={d} />
    </svg>
  );
}

export const hasIcon = (name: string): boolean => Boolean(paths[name]);
