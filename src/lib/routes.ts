/** 有自己網址的頁面。待審核沒有自己的網址（留在時間軸的網址上） */
export type PageTab = 'timeline' | 'factions' | 'dpp';

interface Route {
  tab: PageTab;
  /** 網址最後一段（時間軸就是網站首頁） */
  slug: string;
  /** 瀏覽器分頁標題，也是加到手機主畫面時的預設名稱 */
  title: string;
}

/** vite.config.ts 也用這份清單，替每一頁各產生一個 index.html（GitHub Pages 直接開網址才不會 404） */
export const ROUTES: Route[] = [
  { tab: 'timeline', slug: '', title: 'digest' },
  { tab: 'factions', slug: 'kmt', title: '國民黨派系' },
  { tab: 'dpp', slug: 'dpp', title: '民進黨派系' },
];

const routeOf = (tab: PageTab) => ROUTES.find((r) => r.tab === tab)!;

export const titleOf = (tab: PageTab) => routeOf(tab).title;

/** base 是 Vite 的 BASE_URL，前後都有斜線，例如 /events/ */
export function pathOf(tab: PageTab, base: string): string {
  const { slug } = routeOf(tab);
  return slug ? `${base}${slug}/` : base;
}

/** 網址 → 頁面；認不得的網址一律當時間軸 */
export function tabOf(pathname: string, base: string): PageTab {
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : '';
  const slug = rest.replace(/\/?(index\.html)?$/, '').toLowerCase();
  return ROUTES.find((r) => r.slug === slug)?.tab ?? 'timeline';
}
