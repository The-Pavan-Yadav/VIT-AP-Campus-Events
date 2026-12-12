import React, { useEffect, useMemo, useState } from 'react';
import { EventPosterImage } from '../../components/common/EventPosterImage';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { OdBadge } from '../../components/common/OdBadge';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import {
  clampAutoplaySeconds,
  isEligibleForFeaturedCarousel,
  MAX_FEATURED_AUTOPLAY_SECONDS,
  MIN_FEATURED_AUTOPLAY_SECONDS,
} from '../../lib/featuredEvents';

export function AdminFeaturedEventsPage() {
  const {
    events,
    pastEvents,
    eventsLoading,
    eventsError,
    hasMoreEvents,
    loadingMoreEvents,
    loadMoreEvents,
    featuredConfig,
    orderedFeaturedEvents,
    ensureCollectionLoaded,
    toggleEventFeatured,
    reorderFeaturedEvents,
    updateFeaturedAutoplayInterval,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('events');
  }, [ensureCollectionLoaded]);

  const [intervalInput, setIntervalInput] = useState<number>(
    featuredConfig.featuredAutoplayIntervalSec,
  );
  const [savingInterval, setSavingInterval] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setIntervalInput(featuredConfig.featuredAutoplayIntervalSec);
  }, [featuredConfig.featuredAutoplayIntervalSec]);

  const eligibleEvents = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.publishState === 'Published' &&
          ev.lifecycleStatus !== 'Cancelled' &&
          ev.lifecycleStatus !== 'Completed',
      ),
    [events],
  );

  const ineligibleFeaturedCount = useMemo(() => {
    const all = [...events, ...pastEvents];
    return all.filter((ev) => ev.featured && !isEligibleForFeaturedCarousel(ev)).length;
  }, [events, pastEvents]);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return eligibleEvents.filter((ev) => {
      if (!q) return true;
      return `${ev.title} ${ev.organizer} ${ev.category} ${ev.venue}`
        .toLowerCase()
        .includes(q);
    });
  }, [eligibleEvents, search]);

  const handleSaveInterval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingInterval) return;
    setSavingInterval(true);
    try {
      await updateFeaturedAutoplayInterval(intervalInput);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save autoplay interval', 'error');
    } finally {
      setSavingInterval(false);
    }
  };

  const applyOrder = async (nextIds: string[]) => {
    if (reordering) return;
    setReordering(true);
    try {
      await reorderFeaturedEvents(nextIds);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save carousel order', 'error');
    } finally {
      setReordering(false);
    }
  };

  const moveByOffset = async (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= orderedFeaturedEvents.length) return;
    const ids = orderedFeaturedEvents.map((ev) => ev.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIndex, 0, moved);
    await applyOrder(ids);
  };

  const handleDropOnTarget = async (targetId: string, transferredId?: string) => {
    const sourceId = draggedId || transferredId || '';
    setDraggedId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;

    const ids = orderedFeaturedEvents.map((ev) => ev.id);
    const fromIndex = ids.indexOf(sourceId);
    const toIndex = ids.indexOf(targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const [moved] = ids.splice(fromIndex, 1);
    ids.splice(toIndex, 0, moved);
    await applyOrder(ids);
  };

  const handleToggleFeatured = async (eventId: string, nextFeatured: boolean) => {
    if (busyId) return;
    setBusyId(eventId);
    try {
      await toggleEventFeatured(eventId, nextFeatured);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update featured status', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout
      title="Featured Events Carousel"
      breadcrumb="Featured Events"
      subtitle="Choose which published events appear in the public Featured Carousel, reorder positions via drag-and-drop, and configure the autoplay interval."
    >
      <div className="max-w-5xl space-y-gutter-lg">
        {/* Carousel Autoplay Configuration */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                slideshow
              </span>
              <h2 className="font-title text-title-md">Autoplay Timing</h2>
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Active slides: {orderedFeaturedEvents.length} · Saved interval:{' '}
              {featuredConfig.featuredAutoplayIntervalSec}s
            </span>
          </div>

          <form
            onSubmit={handleSaveInterval}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md"
          >
            <div className="flex-1 space-y-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md">
                  Slide Interval ({MIN_FEATURED_AUTOPLAY_SECONDS}–{MAX_FEATURED_AUTOPLAY_SECONDS} seconds)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={MIN_FEATURED_AUTOPLAY_SECONDS}
                    max={MAX_FEATURED_AUTOPLAY_SECONDS}
                    value={intervalInput}
                    onChange={(e) => setIntervalInput(clampAutoplaySeconds(e.target.value))}
                    className="w-24 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant font-mono text-body-md"
                  />
                  {[3, 5, 8, 10, 15].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setIntervalInput(sec)}
                      className={`px-2.5 py-1 rounded border font-mono text-mono-sm transition-colors ${
                        intervalInput === sec
                          ? 'bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                          : 'bg-light-surface dark:bg-dark-surface border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </label>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Autoplay slides continuously whenever 2 or more eligible featured events exist, and pauses automatically on hover, touch swipe, or manual control.
              </p>
            </div>

            <button
              type="submit"
              disabled={savingInterval}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50 shrink-0"
            >
              {savingInterval ? 'Saving...' : 'Save Interval'}
            </button>
          </form>

          {ineligibleFeaturedCount > 0 && (
            <p className="rounded bg-light-surface-container dark:bg-dark-surface-container px-gutter-md py-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {ineligibleFeaturedCount} cancelled, completed, or unpublished event(s) are automatically excluded from the live public carousel.
            </p>
          )}
        </section>

        {/* Ordered Featured Carousel Queue (Drag & Drop) */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <h2 className="font-title text-title-md">Active Carousel Order (Drag &amp; Drop)</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Drag rows or use the arrow buttons to set Position #1, #2, #3 on the public homepage.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">
              {orderedFeaturedEvents.length} Featured
            </span>
          </div>

          {eventsError ? (
            <div className="rounded bg-light-error-container/30 dark:bg-dark-error-container/30 border border-light-error/40 dark:border-dark-error/40 p-gutter-md font-body text-body-sm text-light-error dark:text-dark-error">
              {eventsError}
            </div>
          ) : eventsLoading && events.length === 0 ? (
            <div className="space-y-2">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="h-20 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container animate-pulse"
                />
              ))}
            </div>
          ) : orderedFeaturedEvents.length === 0 ? (
            <div className="rounded bg-light-surface-container dark:bg-dark-surface-container p-gutter-lg text-center space-y-1">
              <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                No active featured events
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Feature one or more published events below to activate the public homepage carousel.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {orderedFeaturedEvents.map((ev, index) => {
                const isDragging = draggedId === ev.id;
                const isDropTarget = dragOverId === ev.id && draggedId !== ev.id;
                const isBusy = busyId === ev.id;

                return (
                  <div
                    key={ev.id}
                    draggable={!reordering}
                    onDragStart={(e) => {
                      setDraggedId(ev.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', ev.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverId !== ev.id) setDragOverId(ev.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverId === ev.id) setDragOverId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const transferred = e.dataTransfer.getData('text/plain');
                      void handleDropOnTarget(ev.id, transferred);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-md border transition-colors ${
                      isDropTarget
                        ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/25 dark:bg-dark-primary-container/25'
                        : isDragging
                          ? 'opacity-60 border-dashed border-light-outline dark:border-dark-outline bg-light-surface-container dark:bg-dark-surface-container'
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-grab shrink-0"
                        title="Drag to reorder"
                        aria-hidden="true"
                      >
                        drag_indicator
                      </span>

                      <span className="w-7 h-7 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-mono text-mono-sm font-semibold inline-flex items-center justify-center shrink-0">
                        #{index + 1}
                      </span>

                      <div className="w-11 aspect-[2/3] rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                        <EventPosterImage
                          src={ev.posterUrl}
                          alt={ev.title}
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                            {ev.title}
                          </h3>
                          <span className="px-2 py-0.5 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-[10px] leading-3.5 shrink-0">
                            Featured
                          </span>
                        </div>
                        {(ev.organizer || ev.dateLabel || ev.venue) && (
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {[ev.organizer, ev.dateLabel, ev.venue].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void moveByOffset(index, -1)}
                        disabled={reordering || index === 0}
                        aria-label={`Move ${ev.title} up`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-35"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          arrow_upward
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void moveByOffset(index, 1)}
                        disabled={reordering || index === orderedFeaturedEvents.length - 1}
                        aria-label={`Move ${ev.title} down`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-35"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          arrow_downward
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleFeatured(ev.id, false)}
                        disabled={isBusy || reordering}
                        className="inline-flex items-center gap-1 px-gutter-sm h-8 rounded border border-light-error/40 dark:border-dark-error/40 font-label text-label-sm text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/40 disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                          star_border
                        </span>
                        {isBusy ? 'Removing...' : 'Unfeature'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* All Eligible Published Events Directory */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg space-y-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div>
              <h2 className="font-title text-title-md">Published Events Directory</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Toggle Featured status for any active published campus event.
              </p>
            </div>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search published events..."
              aria-label="Search published events"
              className="w-full sm:w-64 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-sm"
            />
          </div>

          {filteredDirectory.length === 0 ? (
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant py-4 text-center">
              No eligible published events match your search.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredDirectory.map((ev) => {
                const pos = orderedFeaturedEvents.findIndex((item) => item.id === ev.id);
                const isFeatured = pos !== -1;
                const isBusy = busyId === ev.id;

                return (
                  <div
                    key={ev.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 aspect-[2/3] rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                        <EventPosterImage
                          src={ev.posterUrl}
                          alt={ev.title}
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                            {ev.title}
                          </h3>
                          <LifecycleBadge status={ev.lifecycleStatus} compact />
                          <OdBadge status={ev.odStatus} compact />
                        </div>
                        {(ev.category || ev.organizer || ev.dateLabel) && (
                          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {[ev.category, ev.organizer, ev.dateLabel].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isFeatured ? (
                        <>
                          <span className="px-2 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">
                            Pos #{pos + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleToggleFeatured(ev.id, false)}
                            disabled={isBusy}
                            className="px-gutter-sm h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-error dark:hover:border-dark-error hover:text-light-error dark:hover:text-dark-error disabled:opacity-50"
                          >
                            {isBusy ? 'Updating...' : 'Unfeature'}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleToggleFeatured(ev.id, true)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 px-gutter-sm h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm hover:opacity-90 disabled:opacity-50"
                        >
                          <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                            star
                          </span>
                          {isBusy ? 'Adding...' : 'Feature Event'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {hasMoreEvents && (
            <div className="pt-3 flex justify-center">
              <button
                type="button"
                disabled={loadingMoreEvents}
                onClick={() => void loadMoreEvents()}
                className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:border-light-primary dark:hover:border-dark-primary disabled:opacity-50"
              >
                {loadingMoreEvents ? 'Loading...' : 'Load More Published Events'}
              </button>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
