import { describe, expect, it } from 'vitest';
import {
  activityOf,
  allTags,
  emptyEventForm,
  emptyPersonForm,
  eventsOf,
  normalizeEvent,
  normalizePerson,
  searchPeople,
  sortPeople,
  splitList,
  graphOf,
  edgeTone,
  forceLayout,
  parseCareer,
  careerText,
  eventText,
  eventFormOf,
  groupRelations,
  estimateCamp,
  stancesOf,
  parseCamp,
  tiesOf,
  normalizeTies,
  anchorOf,
  tagGroups,
  roleRank,
  tierOf,
  moveItem,
  dropGap,
  dropSpot,
  gapToIndex,
  ROLE_RANKS,
  type EventForm,
} from './factions';
import type { FacEvent, Person, Relation, Tie } from './types';

const person = (id: string, over: Partial<Person> = {}): Person => ({
  id,
  name: id,
  aliases: [],
  role: null,
  tags: [],
  note: null,
  career: [],
  camp: null,
  tier: null,
  sort_order: null,
  ...over,
});
const ev = (id: string, date: string): FacEvent => ({ id, event_date: date, source_url: 'https://x.tw/a', note: null });
let n = 0;
const rel = (event_id: string, from: string, to: string | null, polarity: Relation['polarity'] = 'positive'): Relation => ({
  id: `r${n++}`,
  event_id,
  from_person: from,
  to_person: to,
  polarity,
  detail: null,
});

describe('splitList', () => {
  it('支援頓號、逗號、分號、換行，去空白去重', () => {
    expect(splitList(' 甲辦公室出身、青壯派,青壯派；\n 地方派系 ')).toEqual(['甲辦公室出身', '青壯派', '地方派系']);
    expect(splitList('  ')).toEqual([]);
  });
});

describe('normalizePerson', () => {
  const people = [person('p1', { name: '王甲', aliases: ['甲總召'] })];
  it('姓名必填', () => {
    expect(normalizePerson(emptyPersonForm(), people)).toEqual({ ok: false, error: '請填寫姓名' });
  });
  it('和別人的姓名或別名撞名就擋下，但可以存自己', () => {
    expect(normalizePerson(emptyPersonForm('甲總召'), people)).toMatchObject({ ok: false });
    expect(normalizePerson(emptyPersonForm('王甲'), people, 'p1')).toMatchObject({ ok: true });
  });
  it('整理別名與標籤，別名不含本名，空字串變 null', () => {
    const r = normalizePerson(
      { ...emptyPersonForm(' 李乙 '), aliases: '李乙、乙市長', role: ' ', tags: 'A辦公室出身、青壯派', career: '2018–｜市長', camp: 'lu:lean', tier: '2' },
      people,
    );
    expect(r).toEqual({
      ok: true,
      value: {
        name: '李乙',
        aliases: ['乙市長'],
        role: null,
        tags: ['A辦公室出身', '青壯派'],
        note: null,
        career: [{ period: '2018–', title: '市長' }],
        camp: 'lu:lean',
        tier: 2,
      },
    });
  });
});

describe('searchPeople / allTags', () => {
  const people = [
    person('a', { name: '王甲', aliases: ['甲總召'], tags: ['A辦公室出身'] }),
    person('b', { name: '李乙', role: '市長', tags: ['A辦公室出身', '青壯派'] }),
  ];
  it('姓名、別名、職位、標籤都搜得到', () => {
    expect(searchPeople(people, '總召').map((p) => p.id)).toEqual(['a']);
    expect(searchPeople(people, '市長').map((p) => p.id)).toEqual(['b']);
    expect(searchPeople(people, 'a辦公室').map((p) => p.id)).toEqual(['a', 'b']);
    expect(searchPeople(people, ' ')).toHaveLength(2);
  });
  it('標籤依使用次數排序', () => {
    expect(allTags(people)).toEqual(['A辦公室出身', '青壯派']);
  });
});

describe('normalizeEvent', () => {
  const base = (over: Partial<EventForm>): EventForm => ({
    ...emptyEventForm('2026-12-14'),
    url: 'https://news.example.com/1',
    relations: [{ from: ['a'], to: ['b'], polarity: 'positive', detail: ' 聲援 ' }],
    ...over,
  });
  it('日期、網址必填，網址要是 http(s)', () => {
    expect(normalizeEvent(base({ date: '' }))).toMatchObject({ ok: false });
    expect(normalizeEvent(base({ url: '' }))).toEqual({ ok: false, error: '請填寫新聞網址' });
    expect(normalizeEvent(base({ url: 'news.example.com' }))).toMatchObject({ ok: false });
  });
  it('至少一位人物；空白列忽略；沒有對象時傾向一律未明', () => {
    expect(normalizeEvent(base({ relations: [{ from: [], to: [], polarity: 'unclear', detail: '' }] }))).toMatchObject({ ok: false });
    const r = normalizeEvent(
      base({
        relations: [
          { from: ['a'], to: ['b'], polarity: 'positive', detail: ' 聲援 ' },
          { from: [], to: [], polarity: 'negative', detail: '' },
          { from: ['c'], to: [], polarity: 'negative', detail: '' },
        ],
      }),
    );
    expect(r).toMatchObject({
      ok: true,
      value: {
        event: { event_date: '2026-12-14', source_url: 'https://news.example.com/1', note: null },
        relations: [
          { from_person: 'a', to_person: 'b', polarity: 'positive', detail: '聲援' },
          { from_person: 'c', to_person: null, polarity: 'unclear', detail: null },
        ],
      },
    });
  });
  it('箭頭兩邊多人：展開成每個「誰」×每個「對象」一列', () => {
    const r = normalizeEvent(base({ relations: [{ from: ['a', 'b'], to: ['c', 'd'], polarity: 'negative', detail: '批評' }] }));
    expect(r.ok && r.value.relations.map((x) => `${x.from_person}>${x.to_person}`)).toEqual(['a>c', 'a>d', 'b>c', 'b>d']);
  });
  it('只選對象沒選誰、或同一人在箭頭兩邊，都擋下', () => {
    expect(normalizeEvent(base({ relations: [{ from: [], to: ['b'], polarity: 'positive', detail: '' }] }))).toMatchObject({ ok: false });
    expect(normalizeEvent(base({ relations: [{ from: ['a', 'b'], to: ['b'], polarity: 'positive', detail: '' }] }))).toMatchObject({
      ok: false,
    });
  });
});

describe('groupRelations', () => {
  it('同傾向、同細節、對象相同的人合回一筆；單人列另外合併', () => {
    const rs = [
      { ...rel('e', 'a', 'c', 'negative'), detail: '批評' },
      { ...rel('e', 'a', 'd', 'negative'), detail: '批評' },
      { ...rel('e', 'b', 'c', 'negative'), detail: '批評' },
      { ...rel('e', 'b', 'd', 'negative'), detail: '批評' },
      { ...rel('e', 'a', 'e', 'positive'), detail: null },
      rel('e', 'x', null),
      rel('e', 'y', null),
    ];
    expect(groupRelations(rs).map(({ from, to, polarity, detail }) => ({ from, to, polarity, detail }))).toEqual([
      { from: ['a', 'b'], to: ['c', 'd'], polarity: 'negative', detail: '批評' },
      { from: ['a'], to: ['e'], polarity: 'positive', detail: null },
      { from: ['x', 'y'], to: [], polarity: 'unclear', detail: null },
    ]);
  });
  it('存檔再讀回來得到同樣的摘要', () => {
    const form = {
      ...emptyEventForm('2026-12-14'),
      url: 'https://x.tw/1',
      relations: [
        { from: ['a', 'b'], to: ['c'], polarity: 'positive' as const, detail: '聲援' },
        { from: ['d'], to: [], polarity: 'unclear' as const, detail: '' },
      ],
    };
    const r = normalizeEvent(form);
    if (!r.ok) throw new Error(r.error);
    const rows = r.value.relations.map((x, i) => ({ ...x, id: `r${i}`, event_id: 'e' }));
    expect(eventFormOf({ id: 'e', event_date: '2026-12-14', source_url: 'https://x.tw/1', note: null }, rows).relations).toEqual(form.relations);
  });
});

describe('統計', () => {
  const events = [ev('e1', '2026-10-01'), ev('e2', '2026-11-01'), ev('e3', '2026-12-01')];
  const rels = [
    rel('e1', 'a', 'b', 'positive'),
    rel('e1', 'b', 'a', 'positive'), // 同一件事同一對：只算一次
    rel('e2', 'a', 'b', 'positive'),
    rel('e2', 'c', 'a', 'negative'),
    rel('e3', 'a', 'c', 'unclear'), // 未明不計
    rel('e3', 'd', null),
  ];
  it('eventsOf：新到舊', () => {
    expect(eventsOf('a', events, rels).map((e) => e.id)).toEqual(['e3', 'e2', 'e1']);
    expect(eventsOf('d', events, rels).map((e) => e.id)).toEqual(['e3']);
  });
  it('activityOf：每人最近一次與事件數', () => {
    const act = activityOf(events, rels);
    expect(act.get('a')).toEqual({ last: '2026-12-01', count: 3 });
    expect(act.get('b')).toEqual({ last: '2026-11-01', count: 2 });
  });
  it('sortPeople：同層依職位位階，同位階依姓名；手動排序優先', () => {
    const ps = [
      person('w', { name: '王', role: '台中市議員' }),
      person('c', { name: '陳', role: '台商', tags: ['中常委'] }),
      person('l', { name: '李', role: '立委' }),
      person('z', { name: '張', role: '國民黨主席' }),
      person('h', { name: '黃', role: '新北市長' }),
      person('q', { name: '錢', role: '前國民黨主席' }),
      person('k', { name: '柯', role: '' }),
      person('y', { name: '楊', role: '立委' }),
    ];
    expect(sortPeople(ps).map((p) => p.id)).toEqual(['z', 'h', 'l', 'y', 'c', 'w', 'q', 'k']);
    const manual = ps.map((p) => (p.id === 'k' ? { ...p, sort_order: 0 } : p.id === 'w' ? { ...p, sort_order: 1 } : p));
    // 手動排序只在同一層內優先：z、h 自動在第三層，k、w 在第四層
    expect(sortPeople(manual).map((p) => p.id).slice(0, 4)).toEqual(['z', 'h', 'k', 'w']);
  });
  it('autoTier：黨團幹部以前（含）＝第三層，立委以後（含前任、其他）＝第四層；手動指定優先', () => {
    const t = (role: string, tags: string[] = [], tier: number | null = null) => tierOf({ role, tags, tier });
    expect(t('國民黨副主席')).toBe(3);
    expect(t('彰化縣長')).toBe(3);
    expect(t('立委・立法院黨團書記長')).toBe(3);
    expect(t('立委')).toBe(4);
    expect(t('台商', ['中常委'])).toBe(4);
    expect(t('前總統')).toBe(4);
    expect(t('')).toBe(4);
    expect(t('立委', [], 3)).toBe(3);
    expect(t('國民黨副主席', [], 4)).toBe(4);
    expect(t('國民黨副主席', [], 1)).toBe(1);
  });
  it('roleRank：副主席兼秘書長算副主席、立委・黨團總召算黨團幹部、立法院長在縣市長前', () => {
    const rank = (name: string) => ROLE_RANKS.findIndex(([n]) => n === name);
    expect(roleRank({ role: '副主席兼秘書長', tags: [] })).toBe(rank('副主席'));
    expect(roleRank({ role: '立委・黨團總召', tags: [] })).toBe(rank('黨團幹部'));
    expect(roleRank({ role: '立法院長（不分區立委）', tags: [] })).toBeLessThan(roleRank({ role: '彰化縣長', tags: [] }));
  });

  it('roleRank：六都市長 > 副主席 > 秘書長 > 立法院長 > 政黨 > 其他縣市長', () => {
    const r = (role: string) => roleRank({ role, tags: [] });
    const order = ['台中市長~2026', '國民黨副主席', '國民黨秘書長', '立法院長（不分區立委）', '政黨', '彰化縣長'];
    for (let i = 1; i < order.length; i++) expect(r(order[i - 1])).toBeLessThan(r(order[i]));
    expect(r('新北市長當選人（12/25 就任）')).toBe(r('臺北市長'));
    expect(r('立委（高雄市長候選人）')).toBe(r('立委'));
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  });
  it('sortPeople：重要性第一層、第二層排最前面；normalizePerson 的 1–4 照存、自動存成 null', () => {
    const act = activityOf(events, rels);
    const people = [person('a'), person('z', { tier: 2 }), person('y', { tier: 1 })];
    expect(sortPeople(people, act).map((p) => p.id)).toEqual(['y', 'z', 'a']);
    expect(normalizePerson({ ...emptyPersonForm('新人'), tier: '3' }, [])).toMatchObject({ ok: true, value: { tier: 3 } });
    expect(normalizePerson({ ...emptyPersonForm('新人'), tier: '4' }, [])).toMatchObject({ ok: true, value: { tier: 4 } });
    expect(normalizePerson({ ...emptyPersonForm('新人'), tier: '' }, [])).toMatchObject({ ok: true, value: { tier: null } });
    expect(normalizePerson({ ...emptyPersonForm('新人'), tier: '1' }, [])).toMatchObject({ ok: true, value: { tier: 1 } });
  });
});

describe('經歷', () => {
  it('「期間｜職位」或「期間 職位」都能拆，沒有期間就整行當職位', () => {
    expect(parseCareer('2008–2016｜總統\n\n 2024– 立委 \n?–?|中常委\n國策顧問\n1998-2006 台北市長')).toEqual([
      { period: '2008–2016', title: '總統' },
      { period: '2024–', title: '立委' },
      { period: '?–?', title: '中常委' },
      { period: '', title: '國策顧問' },
      { period: '1998-2006', title: '台北市長' },
    ]);
  });
  it('careerText 與 parseCareer 互轉', () => {
    const xs = [
      { period: '2008–2016', title: '總統' },
      { period: '', title: '國策顧問' },
    ];
    expect(parseCareer(careerText(xs))).toEqual(xs);
  });
});

describe('關係圖', () => {
  const events = [ev('e1', '2025-06-01'), ev('e2', '2026-11-01'), ev('e3', '2026-12-01')];
  const rels = [
    rel('e1', 'a', 'b', 'positive'),
    rel('e1', 'b', 'a', 'positive'), // 同一事件同一對同傾向只算一次
    rel('e2', 'b', 'a', 'negative'),
    rel('e2', 'a', 'c', 'unclear'),
    rel('e3', 'd', null),
  ];
  it('graphOf：無方向合併、分別計正負未明；單人事件只有點', () => {
    const g = graphOf(events, rels);
    expect(g.nodes).toEqual([
      { id: 'a', count: 2 },
      { id: 'b', count: 2 },
      { id: 'c', count: 1 },
      { id: 'd', count: 1 },
    ]);
    expect(g.edges).toEqual([
      { a: 'a', b: 'b', pos: 1, neg: 1, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 },
      { a: 'a', b: 'c', pos: 0, neg: 0, unclear: 1, tiePos: 0, tieNeg: 0, tieUnclear: 0 },
    ]);
  });
  it('graphOf：since 只算之後的事件', () => {
    const g = graphOf(events, rels, '2026-01-01');
    expect(g.edges).toEqual([
      { a: 'a', b: 'b', pos: 0, neg: 1, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 },
      { a: 'a', b: 'c', pos: 0, neg: 0, unclear: 1, tiePos: 0, tieNeg: 0, tieUnclear: 0 },
    ]);
  });
  it('edgeTone：正負相抵', () => {
    expect(edgeTone({ a: 'a', b: 'b', pos: 2, neg: 1, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 })).toBe('positive');
    expect(edgeTone({ a: 'a', b: 'b', pos: 1, neg: 3, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 })).toBe('negative');
    expect(edgeTone({ a: 'a', b: 'b', pos: 1, neg: 1, unclear: 5, tiePos: 0, tieNeg: 0, tieUnclear: 0 })).toBe('unclear');
  });
  it('forceLayout：結果固定；正向的兩人比負向的兩人近', () => {
    const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id, count: 1 }));
    const edges = [
      { a: 'a', b: 'b', pos: 5, neg: 0, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 },
      { a: 'c', b: 'd', pos: 0, neg: 5, unclear: 0, tiePos: 0, tieNeg: 0, tieUnclear: 0 },
    ];
    const p1 = forceLayout(nodes, edges);
    const p2 = forceLayout(nodes, edges);
    expect([...p1.entries()]).toEqual([...p2.entries()]);
    const dist = (x: string, y: string) => Math.hypot(p1.get(x)!.x - p1.get(y)!.x, p1.get(x)!.y - p1.get(y)!.y);
    expect(dist('a', 'b')).toBeLessThan(dist('c', 'd'));
    // 縮放後一定在畫布內（原本負向關係會把點推到幾萬單位外）
    for (const p of p1.values()) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1000);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(1000);
    }
  });
  it('eventText：刪除確認用的一行文字', () => {
    const rs = [rel('e1', 'a', 'b'), rel('e1', 'd', 'b'), { ...rel('e1', 'c', null), detail: '被點名' }];
    expect(eventText(rs, (id) => id.toUpperCase())).toBe('A、D → B；C 被點名');
  });
});

describe('長期關係', () => {
  const tie = (from: string, to: string, polarity: Tie['polarity'] = 'positive', detail: string | null = null): Tie => ({
    id: `${from}${to}${detail}`,
    from_person: from,
    to_person: to,
    polarity,
    detail,
  });
  it('graphOf：長期關係不論期間都納入，只有長期關係的人 count 為 0', () => {
    const g = graphOf([ev('e1', '2020-01-01')], [rel('e1', 'a', 'b')], '2026-01-01', [tie('x', 'lu', 'positive', '盧媽三子')]);
    expect(g.nodes).toEqual([
      { id: 'lu', count: 0 },
      { id: 'x', count: 0 },
    ]);
    expect(g.edges).toEqual([{ a: 'lu', b: 'x', pos: 0, neg: 0, unclear: 0, tiePos: 1, tieNeg: 0, tieUnclear: 0 }]);
  });
  it('tiesOf：不論在哪一邊都列出，同傾向同細節合成一筆；normalizeTies 擋自己', () => {
    const ts = [tie('a', 'lu', 'positive', '盧媽三子'), tie('b', 'a', 'positive', '盧媽三子'), tie('a', 'z', 'negative', null)];
    expect(tiesOf('a', ts)).toEqual([
      { to: ['lu', 'b'], polarity: 'positive', detail: '盧媽三子' },
      { to: ['z'], polarity: 'negative', detail: '' },
    ]);
    expect(normalizeTies([{ to: ['a'], polarity: 'positive', detail: '' }], 'a')).toMatchObject({ ok: false });
    expect(normalizeTies([{ to: ['b', 'c'], polarity: 'positive', detail: ' 同派 ' }], 'a')).toEqual({
      ok: true,
      value: [
        { to_person: 'b', polarity: 'positive', detail: '同派' },
        { to_person: 'c', polarity: 'positive', detail: '同派' },
      ],
    });
  });
});

describe('陣營', () => {
  const people = [
    person('zheng', { name: '鄭麗文' }),
    person('lu', { name: '盧秀燕' }),
    person('ally', { camp: 'lu' }), // 手動設為盧陣營核心
    person('a'),
    person('b'),
    person('c'),
    person('d'),
    person('e'),
  ];
  const events = [ev('e1', '2026-12-01'), ev('e2', '2026-12-02'), ev('e3', '2020-01-01')];
  const rels = [
    rel('e1', 'a', 'zheng', 'negative'), // a：批評鄭
    rel('e1', 'b', 'zheng', 'positive'), // b：挺鄭也挺盧 → 游離
    rel('e2', 'b', 'lu', 'positive'),
    rel('e1', 'c', 'ally', 'positive'), // c：和盧陣營核心（手動）互動 → 偏盧
    rel('e3', 'd', 'zheng', 'positive'), // d：只有很久以前的互動
  ];
  const ties: Tie[] = [{ id: 't', from_person: 'a', to_person: 'lu', polarity: 'positive', detail: '盧媽三子' }];

  it('領袖本人是核心；沒有互動是未表態', () => {
    expect(estimateCamp('zheng', people, events, rels, ties).stance).toEqual({ kind: 'core', camp: 'zheng' });
    expect(estimateCamp('e', people, events, rels, ties).stance).toEqual({ kind: 'none' });
  });
  it('一筆長期關係（權重 TIE_WEIGHT）就算核心', () => {
    expect(estimateCamp('a', people, events, rels, ties).stance).toEqual({ kind: 'core', camp: 'lu' });
  });
  it('兩邊都有正向 → 游離；只和手動核心成員互動 → 偏向', () => {
    expect(estimateCamp('b', people, events, rels, ties).stance).toEqual({ kind: 'swing' });
    expect(estimateCamp('c', people, events, rels, ties).stance).toEqual({ kind: 'lean', camp: 'lu' });
  });
  it('since 之前的新聞不算；手動設定優先', () => {
    expect(estimateCamp('d', people, events, rels, ties, '2026-01-01').stance).toEqual({ kind: 'none' });
    expect(estimateCamp('d', people, events, rels, ties).stance).toEqual({ kind: 'lean', camp: 'zheng' });
    const m = stancesOf(people, events, rels, ties);
    expect(m.get('ally')).toMatchObject({ stance: { kind: 'core', camp: 'lu' }, manual: true });
    expect(m.get('a')).toMatchObject({ manual: false });
  });
  it('parseCamp 與 anchorOf：第一個陣營在左、第二個在右', () => {
    expect(parseCamp(null)).toBeNull();
    expect(parseCamp('lu:lean')).toEqual({ kind: 'lean', camp: 'lu' });
    expect(parseCamp('none')).toEqual({ kind: 'none' });
    expect(parseCamp('nope')).toBeNull();
    expect(anchorOf({ kind: 'core', camp: 'zheng' }).x).toBeLessThan(anchorOf({ kind: 'lean', camp: 'zheng' }).x);
    expect(anchorOf({ kind: 'lean', camp: 'zheng' }).x).toBeLessThan(anchorOf({ kind: 'swing' }).x);
    expect(anchorOf({ kind: 'swing' }).x).toBeLessThan(anchorOf({ kind: 'lean', camp: 'lu' }).x);
  });
  it('forceLayout：有陣營位置時，左陣營的人在右陣營的人左邊', () => {
    const nodes = ['l1', 'l2', 'r1', 'r2'].map((id) => ({ id, count: 1 }));
    const anchors = new Map([
      ['l1', anchorOf({ kind: 'core', camp: 'zheng' })],
      ['l2', anchorOf({ kind: 'core', camp: 'zheng' })],
      ['r1', anchorOf({ kind: 'core', camp: 'lu' })],
      ['r2', anchorOf({ kind: 'core', camp: 'lu' })],
    ]);
    const p = forceLayout(nodes, [], 1000, 300, anchors);
    expect(Math.max(p.get('l1')!.x, p.get('l2')!.x)).toBeLessThan(Math.min(p.get('r1')!.x, p.get('r2')!.x));
  });
});

describe('同標籤擺一起', () => {
  it('tagGroups：至少兩人、只看圖上的人', () => {
    const ps = [person('a', { tags: ['盧媽三子', 'x'] }), person('b', { tags: ['盧媽三子'] }), person('c', { tags: ['x'] }), person('d', { tags: ['盧媽三子'] })];
    expect(tagGroups(ps, ['a', 'b', 'c'])).toEqual([['a', 'b'], ['a', 'c']]);
  });
  it('forceLayout：同一組的人比不同組的人靠近', () => {
    const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, count: 1 }));
    const p = forceLayout(nodes, [], 1000, 300, undefined, [['a', 'd']]);
    const dist = (x: string, y: string) => Math.hypot(p.get(x)!.x - p.get(y)!.x, p.get(x)!.y - p.get(y)!.y);
    const q = forceLayout(nodes, [], 1000, 300);
    const dist0 = (x: string, y: string) => Math.hypot(q.get(x)!.x - q.get(y)!.x, q.get(x)!.y - q.get(y)!.y);
    expect(dist('a', 'd')).toBeLessThan(dist0('a', 'd'));
  });
});

describe('roleRank（職位位階）', () => {
  it('roleRank：總統、副總統、行政院長排在黨主席附近；總統府秘書長算秘書長', () => {
    const r = (role: string) => roleRank({ role, tags: [] });
    expect(r('總統')).toBeLessThan(r('副總統'));
    expect(r('副總統')).toBeLessThan(r('民進黨主席'));
    expect(r('民進黨主席')).toBe(r('國民黨主席'));
    expect(r('行政院長')).toBeLessThan(r('立法院長'));
    expect(r('總統府秘書長')).toBe(r('秘書長'));
    expect(r('勞動部長')).toBeLessThan(r('立委'));
  });

  it('roleRank：候選人不算縣市長、民間團體秘書長不算、黨內委員會主委排在立委之後', () => {
    const r = (role: string, tags: string[] = []) => roleRank({ role, tags });
    const rank = (name: string) => ROLE_RANKS.findIndex(([n]) => n === name);
    expect(r('立委（高雄市長候選人）')).toBe(rank('立委'));
    expect(r('彰化縣長候選人')).toBe(ROLE_RANKS.length + 1);
    expect(r('立法院副院長（2026 台中市長候選人，落選）')).toBe(rank('立法院長'));
    expect(r('新北市長當選人（12/25 就任）')).toBe(rank('六都市長'));
    expect(r('基隆市長')).toBe(rank('縣市長'));
    expect(r('高雄青工總會秘書長', ['中常委'])).toBe(rank('中常委'));
    expect(r('副秘書長兼組發會主委')).toBe(rank('秘書長'));
    expect(r('立委・文傳會主委')).toBe(rank('立委'));
    expect(r('文傳會主委')).toBe(rank('黨務主管'));
    expect(r('台中市黨部主委')).toBe(rank('黨務主管'));
    expect(r('台中市黨部主任委員')).toBe(rank('黨務主管'));
    expect(r('海委會主委')).toBe(rank('部會首長'));
    expect(r('陸委會主委')).toBe(rank('部會首長'));
    expect(rank('黨務主管')).toBeGreaterThan(rank('立委'));
  });
});

describe('dropGap', () => {
  // 一排三張、第二排一張
  const centers = [
    { x: 50, y: 50 },
    { x: 150, y: 50 },
    { x: 250, y: 50 },
    { x: 50, y: 150 },
  ];
  it('指標在卡的左半＝插在前面、右半＝插在後面', () => {
    expect(dropGap(centers, 3, 140, 50)).toEqual({ gap: 1, card: 1, side: 'before' });
    expect(dropGap(centers, 3, 160, 50)).toEqual({ gap: 2, card: 1, side: 'after' });
  });
  it('可以插到最前面與最後面', () => {
    expect(dropGap(centers, 2, 10, 50)).toEqual({ gap: 0, card: 0, side: 'before' });
    expect(dropGap(centers, 0, 90, 150)).toEqual({ gap: 4, card: 3, side: 'after' });
  });
  it('放回原位（自己的前後）＝null', () => {
    expect(dropGap(centers, 1, 140, 50)).toBeNull();
    expect(dropGap(centers, 1, 160, 50)).toBeNull();
    expect(dropGap(centers, 1, 260, 50)).not.toBeNull();
    expect(dropGap(centers, 2, 160, 50)).toBeNull(); // 卡 1 右半＝插在 2 前面＝原位
  });
  it('gapToIndex 換算成 moveItem 的位置', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, gapToIndex(0, 3))).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, gapToIndex(3, 1))).toEqual(['a', 'd', 'b', 'c']);
    expect(moveItem(['a', 'b', 'c', 'd'], 1, gapToIndex(1, 4))).toEqual(['a', 'c', 'd', 'b']);
  });
});

describe('dropSpot（跨層）', () => {
  // 第 0 組兩張、第 1 組一張、第 2 組是空的
  const slots = [
    { group: 0, index: 0, x: 50, y: 50 },
    { group: 0, index: 1, x: 150, y: 50 },
    { group: 1, index: 0, x: 50, y: 200 },
    { group: 2, index: -1, x: 100, y: 350 },
  ];
  it('拖到另一層的卡前後', () => {
    expect(dropSpot(slots, { group: 1, index: 0 }, 140, 55)).toEqual({ group: 0, gap: 1, index: 1, side: 'before' });
    expect(dropSpot(slots, { group: 1, index: 0 }, 160, 55)).toEqual({ group: 0, gap: 2, index: 1, side: 'after' });
  });
  it('拖到空的一層＝放進去', () => {
    expect(dropSpot(slots, { group: 0, index: 0 }, 100, 340)).toEqual({ group: 2, gap: 0, index: -1, side: 'into' });
  });
  it('同一層放回原位＝null；別層同樣位置不是原位', () => {
    expect(dropSpot(slots, { group: 1, index: 0 }, 40, 200)).toBeNull();
    expect(dropSpot(slots, { group: 0, index: 0 }, 40, 200)).toEqual({ group: 1, gap: 0, index: 0, side: 'before' });
  });
});
