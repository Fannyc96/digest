import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddButton } from './components/AddButton';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DatePicker } from './components/DatePicker';
import { EventDetail } from './components/EventDetail';
import { EventForm, type FormMode } from './components/EventForm';
import { EventList } from './components/EventList';
import { FactionPage } from './components/FactionPage';
import { DppPage } from './components/DppPage';
import { OptionsMenu } from './components/OptionsMenu';
import { ReviewPage } from './components/ReviewPage';
import { SearchSheet } from './components/SearchSheet';
import { Timeline } from './components/Timeline';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import { useEvents } from './hooks/useEvents';
import { useTab } from './hooks/useTab';
import { applyUpdate, createEvent, deleteEvent, setManualOrder, setStatus, updateEvent } from './lib/api';
import { overlapsWindow } from './lib/layout';
import { shiftAnchor, titleFull, titleShort, todayIso, windowOf } from './lib/dates';
import { emptyForm, formFromEvent, type FormState } from './lib/form';
import type { EventInput, EventRow, Scale } from './lib/types';

type Popover = 'picker' | 'menu' | null;
interface ListState {
  title: string;
  ids: string[];
  /** +N 清單可長按拖曳排序 */
  reorderable: boolean;
}
interface FormOpen {
  mode: FormMode;
  refId: string | null;
  initial: FormState;
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function App() {
  const today = todayIso();
  const { events, pending, loading, error, reload } = useEvents();

  const [scale, setScale] = useState<Scale>('month');
  const [anchor, setAnchor] = useState(today);
  const [onlyImportant, setOnlyImportant] = useState(false);
  const [popover, setPopover] = useState<Popover>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [list, setList] = useState<ListState | null>(null);
  const [form, setForm] = useState<FormOpen | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<EventRow | null>(null);
  /** 按瀏覽器上一頁／下一頁時收起面板；填到一半的表單不收，避免內容不見 */
  const closePanels = useCallback(() => {
    setPopover(null);
    setDetailId(null);
    setList(null);
    setSearchOpen(false);
    setConfirmDel(null);
  }, []);
  /** factions＝國民黨派系、dpp＝民進黨派系（兩個分頁完全分開），各有自己的網址 */
  const [tab, setTab] = useTab(closePanels);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // toast
  const [toast, setToast] = useState('');
  const timer = useRef<number>();
  const flash = useCallback((msg: string, ms = 1800) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), ms);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const reloadQuiet = useCallback(() => void reload(), [reload]);

  const win = useMemo(() => windowOf(scale, anchor), [scale, anchor]);
  const visible = useMemo(() => (onlyImportant ? events.filter((e) => e.important) : events), [events, onlyImportant]);
  const byId = useMemo(() => new Map([...events, ...pending].map((e) => [e.id, e])), [events, pending]);
  const detail = detailId ? byId.get(detailId) : undefined;
  /** 已核准事件（更新建議要對照的原事件） */
  const approvedById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const eventIds = useMemo(() => new Set(events.map((e) => e.id)), [events]);

  const openEvent = useCallback((id: string) => {
    setList(null);
    setDetailId(id);
  }, []);
  const openList = useCallback((title: string, ids: string[], reorderable = false) => {
    setDetailId(null);
    setList({ title, ids, reorderable });
  }, []);
  const listEvents = useMemo(
    () => (list ? list.ids.map((id) => byId.get(id)).filter((e): e is EventRow => !!e) : []),
    [list, byId],
  );
  const onReorder = useCallback(
    async (ids: string[]) => {
      try {
        await setManualOrder(ids);
        await reload();
        flash('已更新順序');
      } catch (e) {
        flash(`順序儲存失敗：${errText(e)}`, 4000);
        await reload();
      }
    },
    [reload, flash],
  );
  const closeDetail = useCallback(() => setDetailId(null), []);
  const closeList = useCallback(() => setList(null), []);
  const closeForm = useCallback(() => setForm(null), []);
  const closePopover = useCallback(() => setPopover(null), []);

  const openForm = (mode: FormMode, initial: FormState, refId: string | null = null) => {
    setDetailId(null);
    setList(null);
    setForm({ mode, initial, refId });
  };

  const saveForm = async (value: EventInput) => {
    if (!form) return;
    setBusy(true);
    try {
      if (form.mode === 'add') await createEvent(value);
      else if (form.mode === 'edit') await updateEvent(form.refId!, value);
      else {
        // 審核：一般候選＝核准；更新建議＝把編輯後的內容寫回原事件
        const proposal = byId.get(form.refId!);
        if (proposal?.update_of) await applyUpdate(proposal, eventIds.has(proposal.update_of), value);
        else await updateEvent(form.refId!, { ...value, status: 'approved' });
      }
      await reload();
      if (form.mode === 'add') setAnchor(value.start_date);
      setForm(null);
      flash(form.mode === 'edit' ? '已更新' : '已加入時間軸');
    } catch (e) {
      flash(`儲存失敗：${errText(e)}`, 4000);
    } finally {
      setBusy(false);
    }
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    setBusy(true);
    try {
      await deleteEvent(confirmDel.id);
      await reload();
      setConfirmDel(null);
      setDetailId(null);
      flash('已刪除');
    } catch (e) {
      flash(`刪除失敗：${errText(e)}`, 4000);
    } finally {
      setBusy(false);
    }
  };

  const review = async (e: EventRow, status: 'approved' | 'dismissed') => {
    setBusyId(e.id);
    try {
      if (status === 'approved' && e.update_of) {
        await applyUpdate(e, eventIds.has(e.update_of));
        await reload();
        flash('已更新事件');
      } else {
        await setStatus(e.id, status);
        await reload();
        flash(status === 'approved' ? '已加入時間軸' : '已略過');
      }
    } catch (err) {
      flash(`操作失敗：${errText(err)}`, 4000);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="app">

      <Timeline win={win} today={today} events={visible} onOpenEvent={openEvent} onOpenList={openList} />

      {/* 頁首放在畫面最下面 */}
      <TopBar
        title={titleShort(win)}
        titleFull={titleFull(win)}
        scale={scale}
        pendingCount={pending.length}
        pickerOpen={popover === 'picker'}
        menuOpen={popover === 'menu'}
        onPrev={() => setAnchor(shiftAnchor(scale, anchor, -1))}
        onNext={() => setAnchor(shiftAnchor(scale, anchor, 1))}
        onOpenPicker={() => setPopover(popover === 'picker' ? null : 'picker')}
        onScale={setScale}
        onReview={() => {
          setPopover(null);
          setTab('review');
        }}
        onMenu={() => setPopover(popover === 'menu' ? null : 'menu')}
        onlyImportant={onlyImportant}
        onToggleImportant={() => setOnlyImportant((v) => !v)}
      />

      {(loading && events.length === 0) || error ? (
        <div className="tl-status" role={error ? 'alert' : 'status'}>
          {error ? (
            <>
              <span>讀取失敗：{error}</span>
              <button className="btn" style={{ height: 40, padding: '0 20px' }} onClick={() => void reload()}>
                重試
              </button>
            </>
          ) : (
            <span>載入中…</span>
          )}
        </div>
      ) : null}

      {/* 派系頁有自己的 ＋（新增派系事件），時間軸的 ＋ 會疊在它上面，所以要藏起來 */}
      {tab !== 'factions' && tab !== 'dpp' && <AddButton onClick={() => openForm('add', emptyForm(today))} />}

      {popover === 'picker' && (
        <DatePicker
          scale={scale}
          anchor={anchor}
          today={today}
          onPick={(iso) => {
            setAnchor(iso);
            setPopover(null);
          }}
          onClose={closePopover}
        />
      )}
      {popover === 'menu' && (
        <OptionsMenu
          onSearch={() => {
            setPopover(null);
            setSearchOpen(true);
          }}
          onKmt={() => {
            setPopover(null);
            setTab('factions');
          }}
          onDpp={() => {
            setPopover(null);
            setTab('dpp');
          }}
          onClose={closePopover}
        />
      )}

      {tab === 'review' && (
        <>
          <ReviewPage
            pending={pending}
            originals={approvedById}
            busyId={busyId}
            onBack={() => setTab('timeline')}
            onSkip={(e) => void review(e, 'dismissed')}
            onApprove={(e) => void review(e, 'approved')}
            onEdit={(e) => openForm('review', formFromEvent(e), e.id)}
            onReload={reloadQuiet}
            flash={flash}
          />
          <AddButton onClick={() => openForm('add', emptyForm(today))} />
        </>
      )}

      {tab === 'factions' && (
        <FactionPage today={today} onGo={setTab} flash={flash} />
      )}
      {tab === 'dpp' && <DppPage today={today} onGo={setTab} flash={flash} />}

      {searchOpen && (
        <SearchSheet
          viewEvents={visible.filter((e) => overlapsWindow(e, win))}
          allEvents={events}
          today={today}
          onOpen={(id) => {
            setSearchOpen(false);
            openEvent(id);
          }}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {list && (
        <EventList
          title={list.title}
          events={listEvents}
          reorderable={list.reorderable}
          onOpen={openEvent}
          onClose={closeList}
          onReorder={(ids) => void onReorder(ids)}
        />
      )}

      {detail && (
        <EventDetail
          event={detail}
          onClose={closeDetail}
          onEdit={() => openForm('edit', formFromEvent(detail), detail.id)}
          onDelete={() => setConfirmDel(detail)}
        />
      )}

      {form && <EventForm mode={form.mode} initial={form.initial} busy={busy} onSave={(v) => void saveForm(v)} onClose={closeForm} />}

      {confirmDel && (
        <ConfirmDialog
          message={`確定要刪除「${confirmDel.title}」嗎？`}
          confirmText="刪除"
          busy={busy}
          onConfirm={() => void doDelete()}
          onCancel={() => setConfirmDel(null)}
        />
      )}

      <Toast message={toast} />
    </div>
  );
}
