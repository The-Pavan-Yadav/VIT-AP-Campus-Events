import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { OdBadge } from '../../components/common/OdBadge';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { formatEventCount } from '../../lib/eventFormatting';
import {
  formatIstDisplayDate,
  getEventIstCalendarDays,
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
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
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

  useEffect(() => {
    void ensureCollectionLoaded('events');
    void ensureCollectionLoaded('past_events');
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded]);
  const istNow = useMemo(() => getNowIst(), []);
  const [istYear, istMonthNum, istDayNum] = istNow.todayIso.split('-').map(Number);

  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: istYear,
    month: istMonthNum - 1,
  });
  const [selectedIso, setSelectedIso] = useState<string | null>(istNow.todayIso);
  const [category, setCategory] = useState<'All' | EventCategory>('All');
  const [viewMode, setViewMode] = useState<'week' | 'month'>('month');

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
    const seen = new Set<string>(base);
    const extra: EventCategory[] = [];
    for (const ev of published) {
      if (ev.category && !seen.has(ev.category)) {
        seen.add(ev.category);
        extra.push(ev.category);
      }
    }
    return ['All', ...base, ...extra];
  }, [categories, published]);

  const monthLabel = `${MONTH_NAMES[cursor.month]} ${cursor.year}`;
  const daysInMonth = useMemo(
    () => new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate(),
    [cursor.year, cursor.month],
  );
  const firstMondayOffset = useMemo(() => {
    const utcDay = new Date(Date.UTC(cursor.year, cursor.month, 1)).getUTCDay();
    return (utcDay + 6) % 7;
  }, [cursor.year, cursor.month]);

  const monthDays = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth],
  );

  const weekDays = useMemo(() => {
    const isCurrentMonth = cursor.year === istYear && cursor.month === istMonthNum - 1;
    const anchorDate = isCurrentMonth
      ? new Date(Date.UTC(istYear, istMonthNum - 1, istDayNum))
      : new Date(Date.UTC(cursor.year, cursor.month, 1));
    const anchorDow = (anchorDate.getUTCDay() + 6) % 7;
    const mondayMs = anchorDate.getTime() - anchorDow * 86_400_000;
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mondayMs + i * 86_400_000);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      return {
        iso: toIsoDate(y, m, day),
        label: `${WEEKDAY_SHORT[d.getUTCDay()]} ${String(day).padStart(2, '0')}`,
        shortDate: `${String(day).padStart(2, '0')} ${MONTH_SHORT[m]}`,
      };
    });
  }, [cursor.year, cursor.month, istYear, istMonthNum, istDayNum]);

  const weekRangeLabel = `Week of ${weekDays[0].shortDate} – ${weekDays[6].shortDate} ${cursor.year}`;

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
      if (category !== 'All' && ev.category !== category) continue;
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
      if (category !== 'All' && ev.category !== category) return false;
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
      return viewMode === 'week' ? weekRangeLabel : `${monthLabel} Agenda`;
    }
    const formatted = formatIstDisplayDate(selectedIso).dateLabel || selectedIso;
    return selectedIso === istNow.todayIso
      ? `Agenda for ${formatted} (Today)`
      : `Agenda for ${formatted}`;
  }, [istNow.todayIso, monthLabel, selectedIso, viewMode, weekRangeLabel]);

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-3 md:px-gutter-lg py-3.5 md:py-gutter-xl flex flex-col gap-3.5 md:gap-gutter-lg">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 md:gap-gutter-md pb-3 md:pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-col gap-0.5 md:gap-1">
            <span className="font-mono text-[10px] md:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
              {monthLabel}
            </span>
            <h1 className="font-headline text-[20px] leading-7 md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Campus Event Calendar
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 md:gap-gutter-sm">
            <div className="inline-flex items-center rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-0.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="px-2 py-1 rounded-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedIso(istNow.todayIso);
                  setCursor({ year: istYear, month: istMonthNum - 1 });
                }}
                className="px-2.5 py-1 rounded-sm font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="px-2 py-1 rounded-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>

            <div className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={`px-3 py-1 rounded-sm font-label text-label-md ${
                  viewMode === 'week'
                    ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Week
              </button>
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`px-3 py-1 rounded-sm font-label text-label-md ${
                  viewMode === 'month'
                    ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                Month
              </button>
            </div>
            {selectedIso !== null && (
              <button
                type="button"
                onClick={() => setSelectedIso(null)}
                className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
              >
                Show all days
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 md:gap-gutter-sm overflow-x-auto no-scrollbar -mx-3 px-3 md:mx-0 md:px-0 md:flex-wrap">
          {filterCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 h-7 md:h-auto px-2.5 md:px-gutter-md md:py-1 rounded-full border font-label text-[11px] md:text-label-md transition-colors duration-state-change ${
                category === cat
                  ? 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary border-light-secondary dark:border-dark-secondary'
                  : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-gutter-lg items-start">
          {/* Calendar Grid */}
          <section className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3 md:p-gutter-lg flex flex-col gap-3 md:gap-gutter-md min-w-0">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {viewMode === 'week' ? weekRangeLabel : monthLabel}
            </h2>

            {viewMode === 'week' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-gutter-sm">
                {weekDays.map((wd) => {
                  const dayEvents = eventDayMap.get(wd.iso) ?? [];
                  const active = selectedIso === wd.iso;
                  return (
                    <button
                      key={wd.iso}
                      type="button"
                      onClick={() => setSelectedIso(active ? null : wd.iso)}
                      className={`p-gutter-sm rounded border text-left flex flex-col gap-2 min-h-[110px] transition-colors duration-state-change ${
                        active
                          ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/40'
                          : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline'
                      }`}
                    >
                      <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">
                        {wd.label}
                      </span>
                      <div className="flex flex-col gap-1">
                        {dayEvents.map((ev) => (
                          <span
                            key={ev.id}
                            className={`px-1.5 py-0.5 rounded font-label text-[10px] truncate ${
                              ev.lifecycleStatus === 'Completed'
                                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                : 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                            }`}
                          >
                            {ev.title}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div>
                <div className="grid grid-cols-7 gap-1 pb-2 text-center font-mono text-[10px] md:text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: firstMondayOffset }, (_, i) => (
                    <div
                      key={`pad-${i}`}
                      className="min-h-[64px] md:min-h-[96px] rounded bg-light-surface-container-low/50 dark:bg-dark-surface-container-low/50"
                    />
                  ))}
                  {monthDays.map((day) => {
                    const iso = toIsoDate(cursor.year, cursor.month, day);
                    const dayEvents = eventDayMap.get(iso) ?? [];
                    const isToday = iso === istNow.todayIso;
                    const active = selectedIso === iso;
                    const visibleTitles = dayEvents.slice(0, 2);
                    const overflowCount = Math.max(0, dayEvents.length - visibleTitles.length);
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedIso(active ? null : iso)}
                        className={`min-h-[64px] md:min-h-[96px] min-w-0 p-1 md:p-1.5 rounded border flex flex-col justify-between gap-1 text-left transition-colors duration-state-change overflow-hidden ${
                          active
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/60 dark:bg-dark-primary-container/40'
                            : isToday
                            ? 'border-light-primary/60 dark:border-dark-primary/60 bg-light-surface-container-low dark:bg-dark-surface-container-low'
                            : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-0.5 w-full">
                          <span
                            className={`font-mono text-[11px] md:text-mono-sm tabular-nums ${
                              isToday
                                ? 'text-light-primary dark:text-dark-primary font-semibold'
                                : 'text-light-on-surface dark:text-dark-on-surface'
                            }`}
                          >
                            {String(day).padStart(2, '0')}
                          </span>
                          {isToday && (
                            <span className="hidden md:inline font-mono text-[9px] uppercase tracking-wide text-light-primary dark:text-dark-primary">
                              Today
                            </span>
                          )}
                        </div>
                        {dayEvents.length > 0 && (
                          <div className="flex flex-col gap-0.5 min-w-0 w-full">
                            {visibleTitles.map((ev) => (
                              <span
                                key={ev.id}
                                title={ev.title}
                                className={`block w-full truncate rounded px-1 py-[1px] font-label text-[8.5px] leading-[1.2] md:text-[10px] md:leading-tight ${
                                  ev.lifecycleStatus === 'Completed'
                                    ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                    : 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                                }`}
                              >
                                {ev.title}
                              </span>
                            ))}
                            {overflowCount > 0 && (
                              <span className="font-mono text-[8.5px] md:text-[9.5px] leading-none text-light-on-surface-variant dark:text-dark-on-surface-variant px-0.5">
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
          </section>

          {/* Agenda List */}
          <aside className="lg:col-span-5 flex flex-col gap-gutter-md">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {agendaHeading}
              </h2>
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                {formatEventCount(agendaEvents.length)}
              </span>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              {(eventsLoading || pastEventsLoading) && published.length === 0 ? (
                <div className="p-gutter-lg rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Loading...
                </div>
              ) : eventsError && published.length === 0 ? (
                <div className="p-gutter-lg rounded-md border border-error/40 bg-light-surface dark:bg-dark-surface font-body text-body-md text-error">
                  {eventsError}
                </div>
              ) : agendaEvents.length === 0 ? (
                <div className="p-gutter-lg rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface flex flex-col items-start gap-2.5">
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No published events scheduled for this selection.
                  </p>
                  {selectedIso !== null && (
                    <button
                      type="button"
                      onClick={() => setSelectedIso(null)}
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Show all {monthLabel} events →
                    </button>
                  )}
                </div>
              ) : (
                agendaEvents.map((ev) => (
                  <Link
                    key={ev.id}
                    to={`/events/${ev.id}`}
                    className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline rounded-md p-gutter-md flex items-start justify-between gap-gutter-md transition-colors duration-state-change"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                        {(ev.dateLabel || ev.isoDate || ev.timeLabel) && (
                          <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
                            {[ev.dateLabel || ev.isoDate, ev.timeLabel].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {ev.lifecycleStatus === 'Completed' ? (
                          <LifecycleBadge status="Completed" compact />
                        ) : (
                          ev.lifecycleStatus === 'Happening Today' && (
                            <LifecycleBadge status="Happening Today" compact />
                          )
                        )}
                        <OdBadge status={ev.odStatus} compact />
                      </div>
                      <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        {ev.title}
                      </h3>
                      {(ev.venue || ev.category) && (
                        <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                          {[ev.venue, ev.category].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                      chevron_right
                    </span>
                  </Link>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    </PublicLayout>
  );
}
