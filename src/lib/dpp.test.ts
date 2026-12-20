import { describe, expect, it } from 'vitest';
import {
  dropSpot,
  emptyEventForm,
  emptyPersonForm,
  eventFormOf,
  factionEvents,
  factionLook,
  factionOptions,
  groupByFaction,
  mixHex,
  normalizeEvent,
  normalizePerson,
  ownerKeyOf,
  parseCareer,
  personEvents,
  personFormOf,
  roleRank,
  ROLE_RANKS,
  sortPeople,
  tierOf,
  type DppEvent,
  type DppPerson,
} from './dpp';

const person = (id: string, over: Partial<DppPerson> = {}): DppPerson => ({
  id,
  name: id,
  aliases: [],
  role: null,
  tags: [],
  note: null,
  career: [],
  tier: null,
  sort_order: null,
  faction: null,
  faction_auto: false,
  ...over,
});
const ev = (id: string, date: string, over: Partial<DppEvent> = {}): DppEvent => ({
  id,
  event_date: date,
  source_url: 'https://x.tw/a',
  summary: 's',
  note: null,
  faction: null,
  person_id: null,
  ...over,
});

describe('民進黨人物', () => {
  it('normalizePerson：整理欄位；派系空白＝null；撞名（含別名）擋下', () => {
    const people = [person('p1', { name: '王甲', aliases: ['甲總召'] })];
    const f = { ...emptyPersonForm(' 林丙 '), aliases: '林丙、丙丙', role: ' 立委 ', tags: '北流、中常委', career: '2024–｜立委', tier: '2', faction: ' 正國會 ' };
    expect(normalizePerson(f, people)).toEqual({
      ok: true,
      value: {
        name: '林丙',
        aliases: ['丙丙'],
        role: '立委',
        tags: ['北流', '中常委'],
        note: null,
        career: [{ period: '2024–', title: '立委' }],
        tier: 2,
        faction: '正國會',
        faction_auto: false,
      },
    });
    expect(normalizePerson({ ...f, faction: '' }, people)).toMatchObject({ ok: true, value: { faction: null } });
    expect(normalizePerson(emptyPersonForm('甲總召'), people)).toMatchObject({ ok: false });
    expect(normalizePerson(emptyPersonForm('王甲'), people, 'p1')).toMatchObject({ ok: true });
  });

  it('faction_auto：讀進表單保留、存檔照帶；沒有派系時一律 false', () => {
    const f = personFormOf(person('x', { faction: '新潮流', faction_auto: true }));
    expect(f.factionAuto).toBe(true);
    expect(normalizePerson(f, [])).toMatchObject({ ok: true, value: { faction: '新潮流', faction_auto: true } });
    expect(normalizePerson({ ...f, factionAuto: false }, [])).toMatchObject({ ok: true, value: { faction_auto: false } });
    expect(normalizePerson({ ...f, faction: '' }, [])).toMatchObject({ ok: true, value: { faction_auto: false } });
  });

  it('parseCareer：「期間｜職位」與開頭年份', () => {
    expect(parseCareer('2024–｜立委\n2016-2020 市議員\n黨部主委')).toEqual([
      { period: '2024–', title: '立委' },
      { period: '2016-2020', title: '市議員' },
      { period: '', title: '黨部主委' },
    ]);
  });

  it('分層與排序：手動層級 → 手動排序 → 職位位階 → 姓名；沒指定層級依職位分三、四層', () => {
    expect(tierOf(person('a', { role: '高雄市長' }))).toBe(3);
    expect(tierOf(person('b', { role: '台北市議員' }))).toBe(4);
    expect(tierOf(person('c', { role: '台北市議員', tier: 1 }))).toBe(1);
    const ps = [
      person('議員', { role: '台北市議員' }),
      person('立委', { role: '立委' }),
      person('手排', { role: '台北市議員', sort_order: 0 }),
      person('一層', { tier: 1 }),
    ];
    expect(sortPeople(ps).map((p) => p.id)).toEqual(['一層', '手排', '立委', '議員']);
  });

  it('roleRank：黨主席、市長、立委、議員的順序；前任排最後', () => {
    const r = (role: string) => roleRank({ role, tags: [] });
    const rank = (name: string) => ROLE_RANKS.findIndex(([n]) => n === name);
    expect(r('民進黨主席')).toBe(rank('黨主席'));
    expect(r('高雄市長')).toBe(rank('六都市長'));
    expect(r('立委')).toBeLessThan(r('台北市議員'));
    expect(r('前立委')).toBeGreaterThan(r('台北市議員'));
  });
});

describe('派系', () => {
  it('groupByFaction：預設派系順序 → 自訂派系 → 無派系；派系內再分層', () => {
    const ps = [
      person('a', { faction: '正國會' }),
      person('b', { faction: '新潮流', tier: 2 }),
      person('c', { faction: '新潮流' }),
      person('d', { faction: '新潮流', tier: 1 }),
      person('e'),
      person('f', { faction: '自訂會' }),
    ];
    const g = groupByFaction(ps);
    expect(g.map((s) => s.faction)).toEqual(['新潮流', '正國會', '自訂會', null]);
    expect(g[0].tiers.map((t) => [t.tier, t.list.map((p) => p.id)])).toEqual([
      [1, ['d']],
      [2, ['b']],
      [4, ['c']],
    ]);
    expect(factionOptions(ps).slice(-1)).toEqual(['自訂會']);
  });
  it('factionLook：親賴？／非賴？、預設顏色、無派系灰白', () => {
    expect(factionLook('正國會').lai).toBe('親賴？');
    expect(factionLook('英系').lai).toBe('非賴？');
    expect(factionLook('陳亭妃系統').lai).toBe('非賴？');
    expect(factionLook('新潮流').lai).toBeUndefined();
    expect(factionLook('新潮流').color).toBe('#00896C');
    expect(factionLook(null)).toMatchObject({ name: '無派系／不明', tint: '#FFFFFB' });
    expect(factionLook('新潮流').ink).toBe('#096148');
    expect(factionLook('新潮流').tint).toContain('rgba(0, 137, 108, 0.12)');
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });
  it('dropSpot：拖到另一組的卡左半＝插在前面；放回原位＝null', () => {
    const slots = [
      { group: 0, index: 0, x: 0, y: 0 },
      { group: 0, index: 1, x: 100, y: 0 },
      { group: 1, index: 0, x: 0, y: 100 },
    ];
    expect(dropSpot(slots, { group: 0, index: 0 }, -10, 100)).toEqual({ group: 1, gap: 0, index: 0, side: 'before' });
    expect(dropSpot(slots, { group: 0, index: 0 }, 5, 0)).toBeNull();
  });
});

describe('新聞（一則只放一個頁面）', () => {
  it('normalizeEvent：日期、網址、一句話摘要必填；放在哪一頁存成 faction 或 person_id', () => {
    const base = { ...emptyEventForm('2026-11-28'), url: 'https://x.tw/1' };
    expect(normalizeEvent(base)).toEqual({ ok: false, error: '請填寫一句話摘要' });
    expect(normalizeEvent({ ...base, url: 'x.tw', summary: 's' })).toMatchObject({ ok: false });
    expect(normalizeEvent({ ...base, summary: ' 北市議員增 2 席 ', owner: 'f:新潮流' })).toEqual({
      ok: true,
      value: { event_date: '2026-11-28', source_url: 'https://x.tw/1', summary: '北市議員增 2 席', note: null, faction: '新潮流', person_id: null },
    });
    expect(normalizeEvent({ ...base, summary: 's', owner: 'p:abc' })).toMatchObject({ ok: true, value: { faction: null, person_id: 'abc' } });
    expect(normalizeEvent({ ...base, summary: 's' })).toMatchObject({ ok: true, value: { faction: null, person_id: null } });
  });
  it('eventFormOf／ownerKeyOf：讀回表單', () => {
    expect(eventFormOf(ev('e', '2026-11-28', { faction: '英系', note: 'n' }))).toEqual({
      date: '2026-11-28',
      url: 'https://x.tw/a',
      summary: 's',
      note: 'n',
      owner: 'f:英系',
    });
    expect(ownerKeyOf({ faction: null, person_id: 'p1' })).toBe('p:p1');
    expect(ownerKeyOf({ faction: null, person_id: null })).toBe('');
  });
  it('派系頁、人物頁各自只列放在自己頁面的新聞（新到舊）', () => {
    const list = [
      ev('a', '2026-10-01', { faction: '新潮流' }),
      ev('b', '2026-12-01', { faction: '新潮流' }),
      ev('c', '2026-11-01', { faction: '英系' }),
      ev('d', '2026-11-15', { person_id: 'p1' }),
    ];
    expect(factionEvents(list, '新潮流').map((e) => e.id)).toEqual(['b', 'a']);
    expect(personEvents(list, 'p1').map((e) => e.id)).toEqual(['d']);
  });
});
