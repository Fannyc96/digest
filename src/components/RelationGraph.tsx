import { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape, { type Core, type EdgeSingular, type ElementDefinition, type LayoutOptions, type StylesheetJson } from 'cytoscape';
import cola from 'cytoscape-cola';
import { parseDate, toIso } from '../lib/dates';
import {
  anchorOf,
  tierOf,
  CAMPS,
  edgeTone,
  forceLayout,
  graphOf,
  stancesOf,
  stanceText,
  tagGroups,
  type Stance,
} from '../lib/factions';
import type { FacEvent, Person, Relation, Tie } from '../lib/types';

interface Props {
  people: Person[];
  events: FacEvent[];
  relations: Relation[];
  ties: Tie[];
  today: string;
  onOpenPerson: (id: string) => void;
}

type Range = 'all' | '1y' | '6m' | '3m';
const RANGES: [Range, string, number][] = [
  ['all', '全部', 0],
  ['1y', '近 1 年', 12],
  ['6m', '近 6 月', 6],
  ['3m', '近 3 月', 3],
];

function sinceOf(range: Range, today: string): string | undefined {
  const months = RANGES.find(([r]) => r === range)![2];
  if (!months) return undefined;
  const d = parseDate(today);
  d.setMonth(d.getMonth() - months);
  return toIso(d);
}

cytoscape.use(cola);

const SIZE = 1000;
const TONE = {
  positive: { stroke: '#006284', dash: undefined },
  negative: { stroke: '#C7802D', dash: '10 8' },
  unclear: { stroke: '#91989F', dash: undefined },
} as const;
const SWING = '#77969A';
const NONE = '#BDC0BA';

const campOf = (s: Stance) => (s.kind === 'core' || s.kind === 'lean' ? CAMPS.find((c) => c.id === s.camp)! : null);

/** 節點顏色：核心＝陣營色實心；偏向＝淺色底＋陣營色框；游離＝主色；未表態＝灰 */
function nodeStyle(s: Stance) {
  const c = campOf(s);
  if (c && s.kind === 'core') return { fill: c.color, stroke: '#FFFFFB', width: 3 };
  if (c) return { fill: c.light, stroke: c.color, width: 4 };
  return { fill: s.kind === 'swing' ? SWING : NONE, stroke: '#FFFFFB', width: 3 };
}

/** Cytoscape 樣式：名字在圓下方、線依傾向上色（負向虛線）、點選時其他人變淡 */
const CY_STYLE: StylesheetJson = [
  {
    selector: 'node',
    style: {
      width: 'data(size)',
      height: 'data(size)',
      'background-color': 'data(fill)',
      'border-color': 'data(stroke)',
      'border-width': 'data(bw)',
      label: 'data(label)',
      'font-size': 'data(font)',
      'font-weight': 600,
      color: '#1C1C1C',
      'text-valign': 'bottom',
      'text-margin-y': 4,
      'text-outline-color': '#FFFFFB',
      'text-outline-width': 2.5,
      'transition-property': 'opacity',
      'transition-duration': 200,
    },
  },
  {
    selector: 'edge',
    style: {
      width: 'data(width)',
      'line-color': 'data(color)',
      'curve-style': 'unbundled-bezier',
      'control-point-distances': 12,
      'control-point-weights': 0.5,
      opacity: 0.7,
      'transition-property': 'opacity',
      'transition-duration': 200,
    },
  },
  { selector: 'edge[tone = "negative"]', style: { 'line-style': 'dashed', 'line-dash-pattern': [8, 6] } },
  { selector: 'node[?big]', style: { 'font-weight': 800 } },
  { selector: '.faded', style: { opacity: 0.12 } },
  { selector: 'edge.hl', style: { opacity: 1 } },
  { selector: 'node:selected', style: { 'overlay-opacity': 0 } },
];

/**
 * 人物關係圖（Cytoscape.js＋cola 即時力導向，類似 ECharts 的 force graph）。
 * 起始位置：依陣營（左鄭、右盧、中游離、下未表態）；再由 cola 依關係即時調整，可拖曳、縮放、點人看相連的人。
 */
export function RelationGraph({ people, events, relations, ties, today, onOpenPerson }: Props) {
  const [range, setRange] = useState<Range>('all');
  const [showUnclear, setShowUnclear] = useState(true);
  const [withTies, setWithTies] = useState(true);
  const since = sinceOf(range, today);
  const usedTies = withTies ? ties : [];

  const byId = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const stances = useMemo(() => stancesOf(people, events, relations, usedTies, since), [people, events, relations, usedTies, since]);

  const graph = useMemo(() => {
    const g = graphOf(events, relations, since, usedTies);
    // 手動設了陣營的人即使期間內沒有新聞也畫出來
    const have = new Set(g.nodes.map((n) => n.id));
    const extra = people.filter((p) => (p.camp || tierOf(p) < 3) && !have.has(p.id)).map((p) => ({ id: p.id, count: 0 }));
    return { nodes: [...g.nodes, ...extra], edges: g.edges };
  }, [events, relations, since, usedTies, people]);

  const edges = useMemo(
    () => (showUnclear ? graph.edges : graph.edges.filter((e) => e.pos + e.neg + e.tiePos + e.tieNeg > 0)),
    [graph, showUnclear],
  );
  const anchors = useMemo(() => {
    const m = new Map<string, ReturnType<typeof anchorOf>>();
    for (const n of graph.nodes) {
      const s = stances.get(n.id)?.stance;
      if (s) m.set(n.id, anchorOf(s));
    }
    return m;
  }, [graph.nodes, stances]);
  const groups = useMemo(() => tagGroups(people, graph.nodes.map((n) => n.id)), [people, graph.nodes]);
  const pos = useMemo(() => forceLayout(graph.nodes, edges, SIZE, 300, anchors, groups), [graph.nodes, edges, anchors, groups]);

  const stanceOf = (id: string): Stance => stances.get(id)?.stance ?? { kind: 'none' };
  const styleOf = (id: string) => nodeStyle(stanceOf(id));
  const labelOf = (id: string) => stanceText(stanceOf(id));
  const maxCount = Math.max(1, ...graph.nodes.map((n) => n.count));
  const tierOfId = (id: string) => (byId.get(id) ? tierOf(byId.get(id)!) : 3);

  // 給 Cytoscape 的資料：起始位置用 forceLayout（陣營定錨），之後交給 cola 即時模擬
  const elements = useMemo<ElementDefinition[]>(() => {
    const nodes: ElementDefinition[] = graph.nodes.map((n) => {
      const t = tierOfId(n.id);
      const st = styleOf(n.id);
      const p = pos.get(n.id)!;
      return {
        group: 'nodes',
        data: {
          id: n.id,
          label: byId.get(n.id)?.name ?? '（已刪除）',
          size: t === 1 ? 58 : t === 2 ? 44 : 20 + 18 * Math.sqrt(n.count / maxCount),
          font: t === 1 ? 19 : t === 2 ? 16 : 13,
          big: t < 3,
          fill: st.fill,
          stroke: st.stroke,
          bw: st.width * 0.7,
        },
        position: { x: p.x, y: p.y },
      };
    });
    const out: ElementDefinition[] = edges.map((e) => {
      const tone = edgeTone(e);
      const ties = e.tiePos + e.tieNeg + (showUnclear ? e.tieUnclear : 0);
      const n = e.pos + e.neg + (showUnclear ? e.unclear : 0) + ties * 2;
      return {
        group: 'edges',
        data: {
          id: `${e.a}|${e.b}`,
          source: e.a,
          target: e.b,
          tone,
          color: TONE[tone].stroke,
          width: 1.5 + Math.min(n, 6) * 1.1,
          // 正向拉近、負向推遠
          len: tone === 'positive' ? 70 : tone === 'negative' ? 190 : 130,
        },
      };
    });
    return [...nodes, ...out];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graph.nodes, edges, pos, byId, stances, showUnclear, maxCount]);


  const boxRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const openRef = useRef(onOpenPerson);
  openRef.current = onOpenPerson;

  useEffect(() => {
    if (!boxRef.current || elements.length === 0) return;
    const cy = cytoscape({
      container: boxRef.current,
      elements,
      style: CY_STYLE,
      layout: { name: 'preset', fit: true, padding: 30 },
      minZoom: 0.2,
      maxZoom: 3,
    });
    cyRef.current = cy;
    const runLayout = (time: number) =>
      cy
        .layout({
          name: 'cola',
          animate: true,
          randomize: false,
          fit: false,
          maxSimulationTime: time,
          refresh: 1,
          nodeSpacing: () => 14,
          edgeLength: (e: EdgeSingular) => e.data('len'),
          handleDisconnected: true,
          avoidOverlap: true,
        } as LayoutOptions)
        .run();
    let first = runLayout(2500);
    first.one('layoutstop', () => cy.animate({ fit: { eles: cy.elements(), padding: 30 }, duration: 300 }));

    // 點人：只亮自己和直接相連的人（ECharts 的 focus adjacency）
    const focus = (id: string | null) => {
      cy.elements().removeClass('faded hl');
      if (id) {
        const hood = cy.getElementById(id).closedNeighborhood();
        cy.elements().not(hood).addClass('faded');
        hood.addClass('hl');
      }
      setPicked(id);
    };
    cy.on('tap', 'node', (ev) => focus(ev.target.id()));
    cy.on('tap', (ev) => ev.target === cy && focus(null));
    // 拖完一個點，其他點再鬆弛一下（像 ECharts 的 force 拖曳）
    cy.on('dragfree', 'node', () => {
      first.stop();
      first = runLayout(1200);
    });
    return () => {
      first.stop();
      cy.destroy();
      cyRef.current = null;
      setPicked(null);
    };
  }, [elements]);

  const fit = () => cyRef.current?.animate({ fit: { eles: cyRef.current.elements(), padding: 30 }, duration: 300 });
  const pickedCount = picked ? graph.nodes.find((n) => n.id === picked)?.count ?? 0 : 0;

  return (
    <div className="fac-graph-wrap">
      <div className="chips" role="group" aria-label="依哪段期間的新聞">
        {RANGES.map(([r, text]) => (
          <button key={r} type="button" className="chip fac-small-chip" aria-pressed={range === r} onClick={() => setRange(r)}>
            {text}
          </button>
        ))}
        <button type="button" className="chip fac-small-chip" aria-pressed={withTies} onClick={() => setWithTies((v) => !v)}>
          含長期關係
        </button>
        <button type="button" className="chip fac-small-chip" aria-pressed={showUnclear} onClick={() => setShowUnclear((v) => !v)}>
          顯示未明
        </button>
      </div>

      {graph.nodes.length === 0 ? (
        <p className="fac-muted">這段期間沒有事件</p>
      ) : (
        <div className="fac-graph">
          <div ref={boxRef} className="fac-cy" role="img" aria-label={`人物關係圖，${graph.nodes.length} 人、${edges.length} 組關係`} />
          <button type="button" className="fac-cy-fit" onClick={fit}>
            置中
          </button>
          {picked && (
            <div className="fac-cy-info">
              <span>
                <b>{byId.get(picked)?.name ?? '（已刪除）'}</b>
                <span className="fac-muted">
                  {' '}
                  {labelOf(picked)}・{pickedCount} 則事件
                </span>
              </span>
              <button type="button" className="fac-cy-open" onClick={() => openRef.current(picked)}>
                人物頁
              </button>
            </div>
          )}
        </div>
      )}

      <div className="fac-legend">
        {CAMPS.map((c) => (
          <span key={c.id}>
            <svg width="16" height="16" aria-hidden="true">
              <circle cx="8" cy="8" r="6" fill={c.color} />
            </svg>
            {c.name}
            <svg width="16" height="16" aria-hidden="true">
              <circle cx="8" cy="8" r="5.5" fill={c.light} stroke={c.color} strokeWidth="2" />
            </svg>
            偏{c.leader}
          </span>
        ))}
        <span>
          <svg width="16" height="16" aria-hidden="true">
            <circle cx="8" cy="8" r="6" fill={SWING} />
          </svg>
          游離
        </span>
        <span>
          <svg width="16" height="16" aria-hidden="true">
            <circle cx="8" cy="8" r="6" fill={NONE} />
          </svg>
          未表態
        </span>
      </div>
      <div className="fac-legend">
        <span>
          <svg width="28" height="8" aria-hidden="true">
            <line x1="2" y1="4" x2="26" y2="4" stroke="#006284" strokeWidth="3" strokeLinecap="round" />
          </svg>
          正向
        </span>
        <span>
          <svg width="28" height="8" aria-hidden="true">
            <line x1="2" y1="4" x2="26" y2="4" stroke="#C7802D" strokeWidth="3" strokeDasharray="6 5" strokeLinecap="round" />
          </svg>
          負向
        </span>
        <span>
          <svg width="28" height="8" aria-hidden="true">
            <line x1="2" y1="4" x2="26" y2="4" stroke="#91989F" strokeWidth="3" strokeLinecap="round" />
          </svg>
          未明／正負相當
        </span>
      </div>
      <p className="fac-muted" style={{ margin: 0 }}>
        <>一開始依陣營排（左鄭、右盧，中間游離，下方未表態），再依關係即時調整：正向拉近、負向推遠。陣營依「和兩位領袖及其核心成員的正負向互動」推估，長期關係（如盧媽三子）不論期間都算、一筆抵 3 則新聞；也可以在人物編輯裡手動指定。長期標籤相同的人（如盧媽三子、同屆縣市長）會被拉在一起。圓與名字的大小：第一層最大、第二層次之，一般人物依期間內事件數，線越粗＝互動越多。可拖曳、雙指縮放；點一個人只亮出和他相連的人。</>
      </p>
    </div>
  );
}
