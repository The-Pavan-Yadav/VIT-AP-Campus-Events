import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { OdBadge } from '../../components/common/OdBadge';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { dedupeFilterCategories, matchesEventCategory } from '../../lib/categoryMatching';
import { formatEventCount } from '../../lib/eventFormatting';
import {
  formatEventDateRange,
  formatEventDateTimeText,
  formatIstDisplayDate,
  getEventIstCalendarDays,
  getEventRegistrationState,
  getNowIst,
} from '../../lib/eventLifecycle';
import { FALLBACK_PUBLIC_FILTER_CATEGORIES } from '../../lib/firestoreData';
import { CampusEvent, EventCategory } from '../../types';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_MON_FIRST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_MON_COMPACT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const CALENDAR_STATE_KEY = 'vitap-calendar-state-v1';

interface CalendarCell {
  iso: string;
  year: number;
  month: number;
  day: number;
  isCurrentMonth: boolean;
  isWeekend: boolean;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function buildMonthCells(year: number, month: number): CalendarCell[] {
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const leadingCount = (firstDow + 6) % 7; // Monday = 0
  const totalSlots = Math.ceil((leadingCount + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const d = new Date(Date.UTC(year, month, 1 - leadingCount + i));
    const cy = d.getUTCFullYear();
    const cm = d.getUTCMonth();
    const cd = d.getUTCDate();
    const dow = d.getUTCDay();
    cells.push({
      iso: toIsoDate(cy, cm, cd),
      year: cy,
      month: cm,
      day: cd,
      isCurrentMonth: cy === year && cm === month,
      isWeekend: dow === 0 || dow === 6,
    });
  }
  return cells;
}

function getEventDotColorClass(ev: CampusEvent): string {
  if (ev.lifecycleStatus === 'Completed') {
    return 'bg-light-outline/60 dark:bg-dark-outline/70';
  }
  if (ev.lifecycleStatus === 'Closing Soon') {
    return 'bg-warning dark:bg-dark-on-warning-container';
  }
  if (ev.lifecycleStatus === 'Registration Closed') {
    return 'bg-light-error/75 dark:bg-dark-error/75';
  }
  return 'bg-light-primary dark:bg-dark-primary';
}

function getEventPillClass(ev: CampusEvent): string {
  if (ev.lifecycleStatus === 'Completed') {
    return 'bg-light-surface-container-high/90 dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';
  }
  if (ev.lifecycleStatus === 'Closing Soon') {
    return 'bg-light-warning-container/80 dark:bg-dark-warning-container/70 text-light-on-warning-container dark:text-dark-on-warning-container';
  }
  if (ev.lifecycleStatus === 'Registration Closed') {
    return 'bg-light-error-container/70 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container';
  }
  return 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary';
}

export function CalendarPage() {
  const {
    events,
    pastEvents,
    eventsLoading,
    pastEventsLoading,
    eventsError,
    categories,
    ensureCollectionLoaded,
    loadEventsForMonth,
  } = useAppState();
  const navigationType = useNavigationType();

  useEffect(() => {
    void ensureCollectionLoaded('events');
    void ensureCollectionLoaded('past_events');
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded]);

  const istNow = useMemo(() => getNowIst(), []);
  const istNowDate = useMemo(() => new Date(istNow.nowMs), [istNow.nowMs]);
  const [istYear, istMonthNum] = istNow.todayIso.split('-').map(Number);

  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: istYear,
    month: istMonthNum - 1,
  });
  const [selectedIso, setSelectedIso] = useState<string | null>(istNow.todayIso);
  const [category, setCategory] = useState<'All' | EventCategory>('All');
  const [viewMode, setViewMode] = useState<'week' | 'month'>('month');
  const restoredRef = useRef(false);

  // Restore saved calendar position when navigating back (POP), keeping Today IST default on fresh visits
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    if (navigationType !== 'POP') return;
    try {
      const raw = sessionStorage.getItem(CALENDAR_STATE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        year?: number;
        month?: number;
        selectedIso?: string | null;
        category?: 'All' | EventCategory;
        viewMode?: 'week' | 'month';
      };
      if (
        typeof saved.year === 'number' &&
        typeof saved.month === 'number' &&
        saved.month >= 0 &&
        saved.month <= 11
      ) {
        setCursor({ year: saved.year, month: saved.month });
      }
      if (saved.selectedIso === null || typeof saved.selectedIso === 'string') {
        setSelectedIso(saved.selectedIso);
      }
      if (saved.category) setCategory(saved.category);
      if (saved.viewMode === 'week' || saved.viewMode === 'month') {
        setViewMode(saved.viewMode);
      }
    } catch {
      // Ignore malformed sessionStorage state
    }
  }, [navigationType]);

  // Persist current selection so navigating to Event Details and back preserves position
  useEffect(() => {
    try {
      sessionStorage.setItem(
        CALENDAR_STATE_KEY,
        JSON.stringify({
          year: cursor.year,
          month: cursor.month,
          selectedIso,
          category,
          viewMode,
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [category, cursor.month, cursor.year, selectedIso, viewMode]);

  useEffect(() => {
    void loadEventsForMonth(cursor.year, cursor.month);
  }, [cursor.month, cursor.year, loadEventsForMonth]);

  const published = useMemo(() => {
    const byId = new Map<string, CampusEvent>();
    for (const ev of [...events, ...pastEvents]) {
      if (ev.publishState === 'Published' && ev.lifecycleStatus !== 'Cancelled') {
        byId.set(ev.id, ev);
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      const dateCmp = (a.isoDate || '').localeCompare(b.isoDate || '');
      if (dateCmp !== 0) return dateCmp;
      return (
        (a.startDateTime || '').localeCompare(b.startDateTime || '') ||
        a.title.localeCompare(b.title)
      );
    });
  }, [events, pastEvents]);

  const filterCategories = useMemo<Array<'All' | EventCategory>>(() => {
    const enabledNames = categories.filter((c) => c.enabled).map((c) => c.name);
    const base = (enabledNames.length > 0 ? enabledNames : FALLBACK_PUBLIC_FILTER_CATEGORIES) as EventCategory[];
    const eventCats = published
      .map((ev) => ev.category)
      .filter((c): c is EventCategory => Boolean(c));
    return ['All', ...dedupeFilterCategories<EventCategory>([...base, ...eventCats])];
  }, [categories, published]);

  const monthLabel = `${MONTH_NAMES[cursor.month]} ${cursor.year}`;
  const monthCells = useMemo(
    () => buildMonthCells(cursor.year, cursor.month),
    [cursor.year, cursor.month],
  );

  const weekDays = useMemo(() => {
    const isCurrentMonth = cursor.year === istYear && cursor.month === istMonthNum - 1;
    const anchorIso =
      selectedIso && selectedIso.startsWith(`${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`)
        ? selectedIso
        : isCurrentMonth
          ? istNow.todayIso
          : toIsoDate(cursor.year, cursor.month, 1);
    const [ay, am, ad] = anchorIso.split('-').map(Number);
    const anchorDate = new Date(Date.UTC(ay, am - 1, ad));
    const anchorDow = (anchorDate.getUTCDay() + 6) % 7;
    const mondayMs = anchorDate.getTime() - anchorDow * 86_400_000;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mondayMs + i * 86_400_000);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      const dow = d.getUTCDay();
      return {
        iso: toIsoDate(y, m, day),
        dayNum: day,
        weekday: WEEKDAY_SHORT[dow],
        isWeekend: dow === 0 || dow === 6,
        shortDate: `${String(day).padStart(2, '0')} ${MONTH_SHORT[m]}`,
      };
    });
  }, [cursor.year, cursor.month, istMonthNum, istNow.todayIso, istYear, selectedIso]);

  const weekRangeLabel = `${weekDays[0].shortDate} – ${weekDays[6].shortDate}, ${cursor.year}`;

  const shiftMonth = (delta: number) => {
    setSelectedIso(null);
    setCursor((prev) => {
      const d = new Date(Date.UTC(prev.year, prev.month + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
    });
  };

  const eventDayMap = useMemo(() => {
    const map = new Map<string, CampusEvent[]>();
    for (const ev of published) {
      if (!matchesEventCategory(ev.category, category)) continue;
      const spannedDays = getEventIstCalendarDays(ev);
      for (const dayIso of spannedDays) {
        const list = map.get(dayIso) ?? [];
        if (!list.some((existing) => existing.id === ev.id)) {
          list.push(ev);
          map.set(dayIso, list);
        }
      }
    }
    return map;
  }, [published, category]);

  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;

  const agendaEvents = useMemo(() => {
    return published.filter((ev) => {
      if (!matchesEventCategory(ev.category, category)) return false;
      const spannedDays = getEventIstCalendarDays(ev);
      if (spannedDays.length === 0) return false;
      if (selectedIso !== null) {
        return spannedDays.includes(selectedIso);
      }
      if (viewMode === 'week') {
        return weekDays.some((wd) => spannedDays.includes(wd.iso));
      }
      return spannedDays.some((d) => d.startsWith(monthPrefix));
    });
  }, [published, category, selectedIso, viewMode, weekDays, monthPrefix]);

  const agendaHeading = useMemo(() => {
    if (selectedIso === null) {
      return viewMode === 'week' ? `Week of ${weekRangeLabel}` : `${monthLabel}`;
    }
    const formatted = formatIstDisplayDate(selectedIso).dateLabel || selectedIso;
    return selectedIso === istNow.todayIso ? `${formatted} · Today` : formatted;
  }, [istNow.todayIso, monthLabel, selectedIso, viewMode, weekRangeLabel]);

  const handleCellClick = (cell: CalendarCell) => {
    if (!cell.isCurrentMonth) {
      setCursor({ year: cell.year, month: cell.month });
      setSelectedIso(cell.iso);
      return;
    }
    setSelectedIso(selectedIso === cell.iso ? null : cell.iso);
  };

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-3.5 md:px-gutter-lg pt-2.5 pb-20 md:py-6 flex flex-col gap-2.5 md:gap-5">
        {/* Mobile Compact Header + Segmented View Control (hidden on md+ to preserve desktop header) */}
        <div className="flex md:hidden items-center justify-between gap-2">
          <h1 className="font-display text-[20px] leading-7 font-semibold tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
            Calendar
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedIso(istNow.todayIso);
                setCursor({ year: istYear, month: istMonthNum - 1 });
              }}
              className="inline-flex items-center justify-center h-8 px-3 rounded-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-label text-[12px] font-medium text-light-primary dark:text-dark-primary active:scale-[0.97] active:bg-light-primary-container/50 dark:active:bg-dark-primary-container/40 transition-[background-color,color,transform] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
            >
              Today
            </button>

            <div
              role="group"
              aria-label="Calendar view mode"
              className="inline-flex h-8 rounded-full bg-light-surface-container/90 dark:bg-dark-surface-container/90 p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'week'}
                onClick={() => setViewMode('week')}
                className={`px-3 h-full rounded-full font-label text-[12px] font-medium transition-[background-color,color,transform] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  viewMode === 'week'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'month'}
                onClick={() => setViewMode('month')}
                className={`px-3 h-full rounded-full font-label text-[12px] font-medium transition-[background-color,color,transform] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  viewMode === 'month'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Month
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Header (preserved verbatim on md+) */}
        <div className="hidden md:flex md:items-end justify-between gap-3 pb-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] leading-4 uppercase tracking-[0.08em] text-light-primary dark:text-dark-primary">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-light-primary dark:bg-dark-primary shrink-0"
              />
              <span>{monthLabel} · IST</span>
            </span>
            <h1 className="font-display text-[30px] leading-[36px] font-semibold tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface">
              Campus Event Calendar
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center h-9 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-0.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28)]">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="inline-flex items-center justify-center w-8 h-full rounded-[6px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chevron_left
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedIso(istNow.todayIso);
                  setCursor({ year: istYear, month: istMonthNum - 1 });
                }}
                className="px-2.5 h-full rounded-[6px] font-label text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-[0.97] transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="inline-flex items-center justify-center w-8 h-full rounded-[6px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container/70 dark:hover:bg-dark-surface-container/70 active:scale-95 transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Calendar view mode"
              className="inline-flex h-9 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-0.5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.28)]"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'week'}
                onClick={() => setViewMode('week')}
                className={`px-3 h-full rounded-[6px] font-label text-[12px] font-medium transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  viewMode === 'week'
                    ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary shadow-[0_1px_2px_rgba(24,24,27,0.12)]'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'month'}
                onClick={() => setViewMode('month')}
                className={`px-3 h-full rounded-[6px] font-label text-[12px] font-medium transition-[background-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  viewMode === 'month'
                    ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary shadow-[0_1px_2px_rgba(24,24,27,0.12)]'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Month
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div
          role="group"
          aria-label="Filter calendar by category"
          className="flex items-center gap-1.5 md:gap-2 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 scroll-px-3.5 py-0.5 snap-x md:mx-0 md:px-0 md:scroll-px-0 md:py-0 md:flex-wrap"
        >
          {filterCategories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat)}
                className={`shrink-0 snap-start h-8 px-3 md:px-3.5 rounded-full border font-label text-[12px] leading-none font-medium tracking-[-0.01em] whitespace-nowrap active:scale-[0.97] transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                  active
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary md:shadow-[0_1px_2px_rgba(124,29,46,0.22)]'
                    : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5 xl:gap-6 items-start">
          {/* Calendar Grid */}
          <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant/65 dark:border-dark-outline-variant/65 md:border-light-outline-variant md:dark:border-dark-outline-variant rounded-xl md:rounded-md overflow-hidden md:shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] md:dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)] min-w-0">
            <div className="flex items-center justify-between gap-2 px-3.5 md:px-5 py-2 md:py-3 md:border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70">
              <div className="flex items-center gap-1 min-w-0">
                <h2 className="font-title text-[16px] md:text-[17px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface truncate">
                  {viewMode === 'week' ? weekRangeLabel : monthLabel}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {selectedIso !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedIso(null)}
                    className="inline-flex items-center gap-1 h-8 md:h-7 px-2.5 rounded-full md:rounded-[6px] font-label text-[12px] md:text-[11.5px] font-medium text-light-primary dark:text-dark-primary hover:bg-light-primary-container/70 dark:hover:bg-dark-primary-container/50 active:scale-[0.97] transition-[background-color,color,transform] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                  >
                    Show all
                  </button>
                )}

                {/* Mobile inline month chevrons (keeps single cohesive toolbar, avoids duplicate header) */}
                <div className="flex md:hidden items-center">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    aria-label="Previous month"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant active:bg-light-surface-container/80 dark:active:bg-dark-surface-container/80 active:scale-95 transition-[background-color,color,transform] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    aria-label="Next month"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant active:bg-light-surface-container/80 dark:active:bg-dark-surface-container/80 active:scale-95 transition-[background-color,color,transform] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      chevron_right
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {viewMode === 'week' ? (
              <div
                key={`week-${weekDays[0].iso}`}
                className="px-2.5 pb-2.5 pt-1 md:p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 transition-opacity duration-200 ease-out motion-reduce:transition-none"
              >
                {weekDays.map((wd) => {
                  const dayEvents = eventDayMap.get(wd.iso) ?? [];
                  const isToday = wd.iso === istNow.todayIso;
                  const active = selectedIso === wd.iso;
                  return (
                    <button
                      key={wd.iso}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedIso(active ? null : wd.iso)}
                      className={`p-2 rounded-[10px] md:rounded-[8px] border text-left flex flex-col gap-2 min-h-[84px] md:min-h-[104px] transition-[background-color,border-color,box-shadow] duration-[180ms] ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                        active
                          ? 'border-light-primary/70 md:border-light-primary dark:border-dark-primary/70 md:dark:border-dark-primary bg-light-primary-container/35 md:bg-light-primary-container/50 dark:bg-dark-primary-container/30 md:dark:bg-dark-primary-container/40 md:ring-1 md:ring-light-primary/20 md:dark:ring-dark-primary/25'
                          : wd.isWeekend
                            ? 'border-light-outline-variant/60 md:border-light-outline-variant/80 dark:border-dark-outline-variant/60 md:dark:border-dark-outline-variant bg-transparent md:bg-light-surface-container-low/70 md:dark:bg-dark-surface-container-low/70 hover:border-light-outline/60 dark:hover:border-dark-outline/60'
                            : 'border-light-outline-variant/60 md:border-light-outline-variant/80 dark:border-dark-outline-variant/60 md:dark:border-dark-outline-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 w-full">
                        <span
                          className={`font-label md:font-mono text-[11px] md:text-[10px] font-medium uppercase tracking-wider ${
                            wd.isWeekend
                              ? 'text-light-outline dark:text-dark-outline'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {wd.weekday}
                        </span>
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 md:w-auto md:min-w-[22px] md:h-[22px] md:px-1 rounded-full font-label md:font-mono text-[12px] md:text-[11px] tabular-nums font-medium transition-colors duration-[180ms] ease-out ${
                            active && isToday
                              ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold'
                              : active
                                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary md:bg-transparent md:dark:bg-transparent md:text-light-on-surface md:dark:text-dark-on-surface font-semibold'
                                : isToday
                                  ? 'border border-light-primary/70 dark:border-dark-primary/70 text-light-primary dark:text-dark-primary md:border-0 md:bg-light-primary md:dark:bg-dark-primary md:text-light-on-primary md:dark:text-dark-on-primary font-semibold'
                                  : 'text-light-on-surface dark:text-dark-on-surface'
                          }`}
                        >
                          {String(wd.dayNum).padStart(2, '0')}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1 min-w-0 w-full">
                        {dayEvents.map((ev) => (
                          <span
                            key={ev.id}
                            title={ev.title}
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] font-label text-[10px] leading-tight min-w-0 ${getEventPillClass(
                              ev,
                            )}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${getEventDotColorClass(ev)}`}
                            />
                            <span className="truncate">{ev.title}</span>
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div key={monthPrefix} className="transition-opacity duration-200 ease-out motion-reduce:transition-none">
                {/* Weekday Header Row */}
                <div className="grid grid-cols-7 px-1.5 md:px-0 md:border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70 md:bg-light-surface-container-low/60 md:dark:bg-dark-surface-container-low/60">
                  {WEEKDAY_MON_FIRST.map((d, idx) => {
                    const isWeekend = idx >= 5;
                    return (
                      <div
                        key={d}
                        className={`pt-0.5 pb-1 md:py-2 text-center font-label md:font-mono text-[11px] leading-4 font-medium md:uppercase md:tracking-[0.06em] ${
                          isWeekend
                            ? 'text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70 md:text-light-outline md:dark:text-dark-outline'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        <span className="hidden sm:inline">{d}</span>
                        <span className="sm:hidden">{WEEKDAY_MON_COMPACT[idx]}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Borderless Apple-style grid on mobile, hairline 7-col spreadsheet grid on md+ */}
                <div className="grid grid-cols-7 gap-y-0.5 md:gap-px px-1.5 pb-1.5 md:p-0 bg-transparent md:bg-light-outline-variant/50 md:dark:bg-dark-outline-variant/70">
                  {monthCells.map((cell) => {
                    const dayEvents = eventDayMap.get(cell.iso) ?? [];
                    const isToday = cell.iso === istNow.todayIso;
                    const active = selectedIso === cell.iso;
                    const visibleTitles = dayEvents.slice(0, 2);
                    const overflowCount = Math.max(0, dayEvents.length - visibleTitles.length);
                    const mobileDots = dayEvents.slice(0, 3);

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${formatIstDisplayDate(cell.iso).dateLabel || cell.iso}${
                          isToday ? ', Today' : ''
                        }${dayEvents.length > 0 ? `, ${formatEventCount(dayEvents.length)}` : ''}`}
                        onClick={() => handleCellClick(cell)}
                        className={`relative min-h-[46px] sm:min-h-[52px] md:min-h-[94px] min-w-0 py-1 px-0.5 md:p-2 flex flex-col items-center md:items-stretch justify-center md:justify-between gap-[3px] md:gap-1 text-left touch-manipulation rounded-lg md:rounded-none transition-colors duration-[180ms] ease-out motion-reduce:transition-none overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                          active
                            ? 'bg-transparent md:bg-light-primary-container/70 md:dark:bg-dark-primary-container/50 md:z-[1] md:ring-2 md:ring-inset md:ring-light-primary md:dark:ring-dark-primary'
                            : !cell.isCurrentMonth
                              ? 'bg-transparent active:bg-light-surface-container/60 dark:active:bg-dark-surface-container/60 md:bg-light-surface-container-low/70 md:dark:bg-dark-surface-container-low/60 md:hover:bg-light-surface-container md:dark:hover:bg-dark-surface-container/80'
                              : cell.isWeekend
                                ? 'bg-transparent active:bg-light-surface-container/60 dark:active:bg-dark-surface-container/60 md:bg-light-surface-container-low/40 md:dark:bg-dark-surface-container-low/40 md:hover:bg-light-surface-container/80 md:dark:hover:bg-dark-surface-container/70'
                                : 'bg-transparent active:bg-light-surface-container/60 dark:active:bg-dark-surface-container/60 md:bg-light-surface md:dark:bg-dark-surface md:hover:bg-light-surface-container-low/80 md:dark:hover:bg-dark-surface-container/60'
                        }`}
                      >
                        {/* Date Number: pure circle selection on mobile, desktop preserved */}
                        <div className="flex items-center justify-center md:justify-between gap-1 w-full">
                          <span
                            className={`inline-flex items-center justify-center w-8 h-8 md:w-6 md:h-6 rounded-full font-label md:font-mono text-[13.5px] md:text-[12px] leading-none tabular-nums transition-[background-color,color,border-color,transform] duration-[180ms] ease-out motion-reduce:transition-none ${
                              active && isToday
                                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold md:shadow-[0_1px_2px_rgba(124,29,46,0.3)]'
                                : active
                                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-semibold md:bg-transparent md:dark:bg-transparent md:text-light-primary md:dark:text-dark-primary'
                                  : isToday
                                    ? 'border border-light-primary/70 dark:border-dark-primary/70 text-light-primary dark:text-dark-primary font-semibold md:border-0 md:bg-light-primary md:dark:bg-dark-primary md:text-light-on-primary md:dark:text-dark-on-primary md:shadow-[0_1px_2px_rgba(124,29,46,0.3)]'
                                    : !cell.isCurrentMonth
                                      ? 'text-light-outline/75 dark:text-dark-outline/75 md:text-light-on-surface-variant md:dark:text-dark-on-surface-variant font-normal'
                                      : cell.isWeekend
                                        ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium'
                                        : 'text-light-on-surface dark:text-dark-on-surface font-medium'
                            }`}
                          >
                            {cell.day}
                          </span>
                          {isToday && (
                            <span className="hidden md:inline font-mono text-[9px] uppercase tracking-[0.06em] font-medium text-light-primary dark:text-dark-primary">
                              Today
                            </span>
                          )}
                        </div>

                        {/* Mobile compact dot indicators (fixed 8px slot keeps date rows evenly aligned; dots stay dead-center under date) */}
                        <div className="relative flex md:hidden items-center justify-center w-full h-[8px]">
                          {dayEvents.length > 0 && (
                            <span className="inline-flex items-center justify-center gap-[3px]">
                              {mobileDots.map((ev) => (
                                <span
                                  key={ev.id}
                                  aria-hidden="true"
                                  className={`w-[5px] h-[5px] rounded-full ${getEventDotColorClass(ev)} ${
                                    !cell.isCurrentMonth ? 'opacity-45' : ''
                                  }`}
                                />
                              ))}
                            </span>
                          )}
                          {dayEvents.length > 3 && (
                            <span className="absolute left-[calc(50%+12px)] font-label text-[9px] leading-none font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              +{dayEvents.length - 3}
                            </span>
                          )}
                        </div>

                        {/* Desktop event text pills */}
                        {dayEvents.length > 0 && (
                          <div
                            className={`hidden md:flex flex-col gap-0.5 min-w-0 w-full ${
                              !cell.isCurrentMonth ? 'opacity-60' : ''
                            }`}
                          >
                            {visibleTitles.map((ev) => (
                              <span
                                key={ev.id}
                                title={ev.title}
                                className={`flex items-center gap-1 w-full rounded-[4px] px-1.5 py-[2px] font-label text-[10px] leading-[13px] min-w-0 ${getEventPillClass(
                                  ev,
                                )}`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${getEventDotColorClass(ev)}`}
                                />
                                <span className="truncate">{ev.title}</span>
                              </span>
                            ))}
                            {overflowCount > 0 && (
                              <span className="font-mono text-[9.5px] leading-tight text-light-on-surface-variant dark:text-dark-on-surface-variant px-1">
                                +{overflowCount} more
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Legend Footer: clean 2x2 grid on mobile, inline flex wrap on desktop */}
            <div className="px-3.5 md:px-5 py-2 md:py-2.5 border-t border-light-outline-variant/45 md:border-light-outline-variant/60 dark:border-dark-outline-variant/45 md:dark:border-dark-outline-variant/60 bg-transparent md:bg-light-surface-container-low/50 md:dark:bg-dark-surface-container-low/50 grid grid-cols-2 gap-x-3 gap-y-1.5 md:flex md:flex-wrap md:items-center md:gap-x-4 md:gap-y-1 font-label md:font-mono text-[11px] md:text-[10.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-[7px] h-[7px] md:w-2 md:h-2 rounded-full bg-light-primary dark:bg-dark-primary shrink-0" aria-hidden="true" />
                Active
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-[7px] h-[7px] md:w-2 md:h-2 rounded-full bg-warning dark:bg-dark-on-warning-container shrink-0" aria-hidden="true" />
                Closing Soon
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-[7px] h-[7px] md:w-2 md:h-2 rounded-full bg-light-error/75 dark:bg-dark-error/75 shrink-0" aria-hidden="true" />
                Registration Closed
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-[7px] h-[7px] md:w-2 md:h-2 rounded-full bg-light-outline/60 dark:bg-dark-outline/70 shrink-0" aria-hidden="true" />
                Completed
              </span>
            </div>
          </section>

          {/* Agenda List */}
          <aside className="lg:col-span-5 flex flex-col gap-2.5 md:gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="font-title text-[16px] md:text-[17px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface truncate">
                {agendaHeading}
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/70 md:border-light-outline-variant/80 dark:border-dark-outline-variant/70 md:dark:border-dark-outline-variant/80 font-label md:font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                {formatEventCount(agendaEvents.length)}
              </span>
            </div>

            <div className="flex flex-col gap-2 md:gap-2.5">
              {(eventsLoading || pastEventsLoading) && published.length === 0 ? (
                <div className="p-4 md:p-6 rounded-xl md:rounded-md border border-light-outline-variant/70 md:border-light-outline-variant dark:border-dark-outline-variant/70 md:dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant md:shadow-[0_1px_2px_rgba(24,24,27,0.04)] md:dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]">
                  Loading...
                </div>
              ) : eventsError && published.length === 0 ? (
                <div className="p-4 md:p-6 rounded-xl md:rounded-md border border-light-error/30 bg-light-surface dark:bg-dark-surface font-body text-[14px] text-light-error dark:text-dark-error md:shadow-[0_1px_2px_rgba(24,24,27,0.04)] md:dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]">
                  {eventsError}
                </div>
              ) : agendaEvents.length === 0 ? (
                <div className="p-4 md:p-6 rounded-xl md:rounded-md border border-light-outline-variant/70 md:border-light-outline-variant dark:border-dark-outline-variant/70 md:dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col items-center text-center gap-2 md:gap-2.5 md:shadow-[0_1px_2px_rgba(24,24,27,0.04)] md:dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]">
                  <span className="inline-flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-outline dark:text-dark-outline">
                    <span className="material-symbols-outlined text-[18px] md:text-[20px]" aria-hidden="true">
                      event_available
                    </span>
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <p className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      No events scheduled
                    </p>
                    <p className="font-body text-[12.5px] md:text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      No published events match this date and filter.
                    </p>
                  </div>
                  {selectedIso !== null && (
                    <button
                      type="button"
                      onClick={() => setSelectedIso(null)}
                      className="mt-0.5 md:mt-1 inline-flex items-center gap-1 h-8 px-3 rounded-full md:rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface hover:border-light-primary/50 dark:hover:border-dark-primary/50 font-label text-[12px] font-medium text-light-primary dark:text-dark-primary transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                    >
                      Show all {monthLabel} events
                    </button>
                  )}
                </div>
              ) : (
                agendaEvents.map((ev) => {
                  const regState = getEventRegistrationState(ev, istNowDate);
                  const dateRange = formatEventDateRange(ev);
                  const dateTimeText = formatEventDateTimeText(ev);
                  const spannedDays = dateRange.isMultiDay ? getEventIstCalendarDays(ev) : [];
                  const dayIdx =
                    selectedIso && spannedDays.length > 0
                      ? spannedDays.indexOf(selectedIso)
                      : -1;
                  const multiDayLabel = dateRange.isMultiDay
                    ? dayIdx >= 0
                      ? `Day ${dayIdx + 1} of ${dateRange.dayCount}`
                      : `${dateRange.dayCount} days`
                    : '';
                  return (
                    <Link
                      key={ev.id}
                      to={`/events/${ev.id}`}
                      className="group bg-light-surface dark:bg-dark-surface border border-light-outline-variant/75 md:border-light-outline-variant dark:border-dark-outline-variant/75 md:dark:border-dark-outline-variant hover:border-light-outline/70 dark:hover:border-dark-outline/70 rounded-xl md:rounded-md p-3 md:p-3.5 flex items-start justify-between gap-2.5 md:gap-3 md:shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] md:dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)] md:hover:shadow-[0_6px_16px_-6px_rgba(24,24,27,0.10),0_2px_4px_-2px_rgba(24,24,27,0.04)] md:dark:hover:shadow-[0_8px_20px_-6px_rgba(0,0,0,0.5)] md:hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:md:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                    >
                      <div className="flex flex-col gap-1 md:gap-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {dateTimeText && (
                            <span className="font-label md:font-mono text-[11.5px] md:text-[11px] leading-4 font-medium text-light-primary dark:text-dark-primary tabular-nums">
                              {dateTimeText}
                            </span>
                          )}
                          {multiDayLabel && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 font-mono text-[10px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                              {multiDayLabel}
                            </span>
                          )}
                          {ev.lifecycleStatus === 'Completed' ? (
                            <LifecycleBadge status="Completed" compact />
                          ) : ev.lifecycleStatus === 'Happening Today' ? (
                            <LifecycleBadge status="Happening Today" compact />
                          ) : regState.status === 'closed' ? (
                            <LifecycleBadge status="Registration Closed" compact />
                          ) : ev.lifecycleStatus === 'Closing Soon' ? (
                            <LifecycleBadge status="Closing Soon" compact />
                          ) : null}
                          <OdBadge status={ev.odStatus} compact />
                        </div>

                        <h3 className="font-title text-[14.5px] leading-[20px] font-semibold tracking-[-0.01em] text-light-on-surface dark:text-dark-on-surface group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors duration-200 ease-out motion-reduce:transition-none line-clamp-2">
                          {ev.title}
                        </h3>

                        {(ev.venue || ev.category) && (
                          <div className="flex items-center gap-1.5 min-w-0 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span
                              className="material-symbols-outlined text-[13px] text-light-outline dark:text-dark-outline shrink-0"
                              aria-hidden="true"
                            >
                              {ev.venue ? 'location_on' : 'label'}
                            </span>
                            <span className="font-body text-[12px] leading-4 truncate">
                              {[ev.venue, ev.category].filter(Boolean).join(' · ')}
                            </span>
                          </div>
                        )}
                      </div>

                      <span
                        aria-hidden="true"
                        className="material-symbols-outlined text-[18px] text-light-outline dark:text-dark-outline group-hover:text-light-primary dark:group-hover:text-dark-primary group-hover:translate-x-0.5 transition-[color,transform] duration-200 ease-out motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 shrink-0 mt-0.5"
                      >
                        chevron_right
                      </span>
                    </Link>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>
    </PublicLayout>
  );
}
