import { useEffect, useRef, useState, type ReactNode } from 'react';
// 民進黨人物卡格（和國民黨的 PersonCardGrid 各自一份，兩邊不連動）
import { dropSpot, gapToIndex, moveItem, type DppPerson, type DropSlot, type DropSpot } from '../lib/dpp';

/** 一組卡（例如一層）。people 是空的＝只在拖曳中出現，讓人可以拖進來 */
export interface DppCardGroup {
  key: string;
  people: DppPerson[];
  /** 組標題（層名、重設按鈕） */
  head: ReactNode;
}

interface Props {
  groups: DppCardGroup[];
  /** false＝不能拖曳（例如正在搜尋或篩選標籤，只看到部分人） */
  reorderable: boolean;
  renderCard: (p: DppPerson, opts: { dragging: boolean; onClick: () => void }) => ReactNode;
  onOpen: (id: string) => void;
  /** 同一組內換位置：這一組的新順序 */
  onReorder: (ids: string[]) => void;
  /** 換到另一組：被移動的人、目標組、目標組的新順序 */
  onMove: (id: string, toGroup: string, ids: string[]) => void;
}

const LONG_PRESS_MS = 400;
const MOVE_CANCEL_PX = 8;
const EDGE_PX = 70; // 拖到捲動區上下緣這麼近就自動捲動
const EDGE_SPEED = 14;

interface Drag {
  group: number;
  index: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
}

/** 往上找會捲動的容器（派系頁是 .review-scroll） */
function scrollerOf(el: HTMLElement): HTMLElement {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return document.scrollingElement as HTMLElement;
}

/**
 * 分組（分層）的人物卡格。長按卡片後可拖曳：被拖的卡跟著手指，兩張卡之間出現插入線，
 * 放開時插到那裡；可以拖到另一組（換層），拖到畫面上下緣會自動捲動。
 * 觸控用原生 touch 事件＋passive:false 才能擋住捲動。
 */
export function DppCardGrid({ groups, reorderable, renderCard, onOpen, onReorder, onMove }: Props) {
  // 畫面上的順序只記 id：父元件每次重畫都會給新的陣列，只有 id 順序真的變了才同步，
  // 才不會在「放開 → 存檔中」時跳回舊順序；人的資料（姓名等）一律取最新的
  const sig = groups.map((g) => g.people.map((p) => p.id).join(',')).join('|');
  const [lists, setLists] = useState(() => groups.map((g) => g.people.map((p) => p.id)));
  useEffect(() => setLists(groups.map((g) => g.people.map((p) => p.id))), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = new Map(groups.flatMap((g) => g.people).map((p) => [p.id, p]));
  const [drag, setDrag] = useState<Drag | null>(null);
  const [spot, setSpot] = useState<DropSpot | null>(null);
  /** 自動捲動造成的位移（被拖的卡要跟著補回來） */
  const [scrolled, setScrolled] = useState(0);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  const press = useRef<{ group: number; index: number; x: number; y: number; timer: number } | null>(null);
  const suppressClick = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listsRef = useRef(lists);
  listsRef.current = lists;
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  const cbRef = useRef({ onReorder, onMove });
  cbRef.current = { onReorder, onMove };

  useEffect(() => {
    if (!reorderable) return;
    const el = rootRef.current;
    if (!el) return;
    const scroller = scrollerOf(el);
    /** 落點以「內容座標」記（量的時候的 client 座標＋當時的 scrollTop） */
    let slots: DropSlot[] = [];
    let baseTop = 0;
    let pointer = { x: 0, y: 0 };
    let raf = 0;
    /** 最新的落點（不等畫面更新，放開時直接用） */
    let last: DropSpot | null = null;

    const measure = () => {
      baseTop = scroller.scrollTop;
      slots = [...el.querySelectorAll<HTMLElement>('[data-g]')].map((n) => {
        const r = n.getBoundingClientRect();
        return { group: Number(n.dataset.g), index: Number(n.dataset.idx), x: r.left + r.width / 2, y: r.top + r.height / 2 + baseTop };
      });
    };
    const update = () => {
      const d = dragRef.current;
      if (!d) return;
      const top = scroller.scrollTop;
      setScrolled(top - baseTop);
      last = dropSpot(slots, d, pointer.x, pointer.y + top);
      setSpot(last);
    };
    // 指標靠近捲動區上下緣時自動捲動
    const tick = () => {
      raf = 0;
      if (!dragRef.current) return;
      const r = scroller === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
      let v = 0;
      if (pointer.y < r.top + EDGE_PX) v = -EDGE_SPEED;
      else if (pointer.y > r.bottom - EDGE_PX) v = EDGE_SPEED;
      if (v) {
        scroller.scrollTop += v;
        update();
      }
      raf = requestAnimationFrame(tick);
    };

    const itemOf = (t: EventTarget | null) => {
      const item = (t as HTMLElement | null)?.closest?.<HTMLElement>('[data-g]');
      return item && Number(item.dataset.idx) >= 0 ? { group: Number(item.dataset.g), index: Number(item.dataset.idx) } : null;
    };
    const cancelPress = () => {
      if (press.current) window.clearTimeout(press.current.timer);
      press.current = null;
    };
    const startPress = (it: { group: number; index: number }, x: number, y: number) => {
      cancelPress();
      const timer = window.setTimeout(() => {
        press.current = null;
        navigator.vibrate?.(10);
        pointer = { x, y };
        setScrolled(0);
        setSpot(null);
        last = null;
        const nd = { ...it, startX: x, startY: y, dx: 0, dy: 0 };
        dragRef.current = nd;
        setDrag(nd);
        // 拖曳開始後空的層才會出現，等畫面更新再量位置
        requestAnimationFrame(() => {
          measure();
          update();
          if (!raf) raf = requestAnimationFrame(tick);
        });
      }, LONG_PRESS_MS);
      press.current = { ...it, x, y, timer };
    };
    const moveTo = (x: number, y: number, e: Event) => {
      const d = dragRef.current;
      if (d) {
        e.preventDefault(); // 拖曳中不要捲動
        pointer = { x, y };
        const nd = { ...d, dx: x - d.startX, dy: y - d.startY };
        dragRef.current = nd;
        setDrag(nd);
        update();
      } else if (press.current && Math.hypot(x - press.current.x, y - press.current.y) > MOVE_CANCEL_PX) {
        cancelPress(); // 手指移動了＝要捲動，不是長按
      }
    };
    const finish = () => {
      cancelPress();
      const d = dragRef.current;
      if (!d) return;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      suppressClick.current = true;
      window.setTimeout(() => (suppressClick.current = false), 50);
      update();
      const s = last;
      last = null;
      setDrag(null);
      setSpot(null);
      setScrolled(0);
      if (!s) return;
      const cur = listsRef.current;
      const id = cur[d.group][d.index];
      const next = cur.map((l) => [...l]);
      if (s.group === d.group) {
        next[d.group] = moveItem(cur[d.group], d.index, gapToIndex(d.index, s.gap));
        setLists(next);
        cbRef.current.onReorder(next[d.group]);
      } else {
        next[d.group].splice(d.index, 1);
        next[s.group].splice(s.gap, 0, id);
        setLists(next);
        cbRef.current.onMove(id, groupsRef.current[s.group].key, next[s.group]);
      }
    };
    const onTouchStart = (e: TouchEvent) => {
      const it = itemOf(e.target);
      if (it && e.touches.length === 1) startPress(it, e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e: TouchEvent) => moveTo(e.touches[0].clientX, e.touches[0].clientY, e);
    const onMouseDown = (e: MouseEvent) => {
      const it = itemOf(e.target);
      if (it && e.button === 0) startPress(it, e.clientX, e.clientY);
    };
    const onMouseMove = (e: MouseEvent) => moveTo(e.clientX, e.clientY, e);
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', finish);
    el.addEventListener('touchcancel', finish);
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', finish);
    return () => {
      cancelPress();
      if (raf) cancelAnimationFrame(raf);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', finish);
      el.removeEventListener('touchcancel', finish);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', finish);
    };
  }, [reorderable]);

  return (
    <div ref={rootRef} className={`fac-pboard${drag ? ' dragging' : ''}`}>
      {groups.map((g, gi) => {
        const list = (lists[gi] ?? []).map((id) => byId.get(id)).filter((p): p is DppPerson => !!p);
        if (list.length === 0 && !drag) return null;
        return (
          <section key={g.key} className="fac-tier-section">
            {g.head}
            {list.length === 0 ? (
              <div data-g={gi} data-idx={-1} className={`fac-pcard-empty${spot?.group === gi ? ' is-target' : ''}`}>
                拖到這裡
              </div>
            ) : (
              <div className="fac-pcards dpp-pcards">
                {list.map((p, i) => {
                  const isDragged = drag?.group === gi && drag.index === i;
                  const mark = spot && spot.group === gi && spot.index === i ? ` drop-${spot.side}` : '';
                  return (
                      <div
                        key={p.id}
                        data-g={gi}
                        data-idx={i}
                        className={`fac-pcard-slot${isDragged ? ' is-dragged' : ''}${mark}`}
                        style={isDragged ? { transform: `translate(${drag.dx}px, ${drag.dy + scrolled}px) scale(1.04)` } : undefined}
                        onContextMenu={(ev) => reorderable && ev.preventDefault()}
                      >
                        {renderCard(p, {
                          dragging: isDragged,
                          onClick: () => {
                            if (suppressClick.current || dragRef.current) return;
                            onOpen(p.id);
                          },
                        })}
                      </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
