import { useCallback, useEffect, useState } from 'react';
import { pathOf, tabOf, titleOf, type PageTab } from '../lib/routes';

export type Tab = PageTab | 'review';

const BASE = import.meta.env.BASE_URL;
const fromUrl = (): PageTab => tabOf(window.location.pathname, BASE);

/** 目前頁面，和網址同步：切換頁面會換網址，瀏覽器上一頁／下一頁也會換頁面（onPop 用來收起開著的面板） */
export function useTab(onPop: () => void): [Tab, (tab: Tab) => void] {
  const [tab, setTab] = useState<Tab>(fromUrl);

  useEffect(() => {
    const sync = () => {
      onPop();
      setTab(fromUrl());
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [onPop]);

  const page: PageTab = tab === 'review' ? 'timeline' : tab;
  useEffect(() => {
    document.title = titleOf(page);
  }, [page]);

  const go = useCallback((next: Tab) => {
    const to: PageTab = next === 'review' ? 'timeline' : next;
    if (to !== fromUrl()) window.history.pushState(null, '', pathOf(to, BASE));
    setTab(next);
  }, []);

  return [tab, go];
}
