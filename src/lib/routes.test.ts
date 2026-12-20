import { describe, expect, it } from 'vitest';
import { pathOf, ROUTES, tabOf } from './routes';

const BASE = '/events/';

describe('routes', () => {
  it('每頁網址不同，而且轉得回來', () => {
    expect(ROUTES.map((r) => pathOf(r.tab, BASE))).toEqual(['/events/', '/events/kmt/', '/events/dpp/']);
    for (const r of ROUTES) expect(tabOf(pathOf(r.tab, BASE), BASE)).toBe(r.tab);
  });
  it('沒有結尾斜線、帶 index.html、大寫也認得', () => {
    expect(tabOf('/events/kmt', BASE)).toBe('factions');
    expect(tabOf('/events/dpp/index.html', BASE)).toBe('dpp');
    expect(tabOf('/events/KMT/', BASE)).toBe('factions');
    expect(tabOf('/events/index.html', BASE)).toBe('timeline');
  });
  it('認不得的網址當時間軸', () => {
    expect(tabOf('/events/abc/', BASE)).toBe('timeline');
    expect(tabOf('/events', BASE)).toBe('timeline');
  });
});
