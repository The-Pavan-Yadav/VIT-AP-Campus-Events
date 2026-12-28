import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import {
  getCardDateBadge,
  getCardOdMeta,
  getCardRegistrationMeta,
  getCardStartTimeText,
} from '../../lib/eventCardHelpers';
import { getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';

interface DesktopEventCardProps {
  event: CampusEvent;
  featuredAction?: boolean;
  previewOnly?: boolean;
  priority?: boolean;
}

export function DesktopEventCard({
  event,
  previewOnly = false,
  priority = false,
}: DesktopEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = previewOnly ? false : savedEventIds.includes(event.id);
  const regState = getEventRegistrationState(event, now);
  const isCompleted = regState.status === 'completed';
  const showPosterFrame = !isCompleted && Boolean(event.posterUrl);
  const dateBadge = getCardDateBadge(event);
  const startTimeText = getCardStartTimeText(event);
  const regMeta = getCardRegistrationMeta(regState, event.registrationDeadline);
  const odMeta = getCardOdMeta(event.odStatus);

  const bookmarkButton = (className: string) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (!previewOnly) toggleBookmark(event.id);
      }}
      aria-disabled={previewOnly || undefined}
      aria-label={isSaved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
      aria-pressed={isSaved}
      title={isSaved ? 'Saved' : 'Save event'}
      className={`z-[4] inline-flex items-center justify-center w-9 h-9 rounded-full bg-white dark:bg-[#1E1E22] border border-black/[0.06] dark:border-white/[0.12] shadow-[0_2px_8px_rgba(24,24,27,0.12)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)] hover:scale-[1.04] active:scale-95 transition-[transform,background-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
        isSaved
          ? 'text-[#7C1D2E] dark:text-[#E26B78]'
          : 'text-light-on-surface dark:text-dark-on-surface hover:text-[#7C1D2E] dark:hover:text-[#E26B78]'
      } ${className}`}
    >
      <span
        className={`material-symbols-outlined text-[18px] ${
          isSaved ? 'material-symbols-filled' : ''
        }`}
        aria-hidden="true"
      >
        bookmark
      </span>
    </button>
  );

  return (
    <article className="group/card relative w-full h-full flex flex-col cursor-pointer bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 rounded-[18px] overflow-hidden shadow-[0_2px_10px_rgba(24,24,27,0.05),0_1px_2px_rgba(24,24,27,0.03)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.34)] hover:shadow-[0_10px_24px_-8px_rgba(24,24,27,0.12),0_2px_6px_-2px_rgba(24,24,27,0.05)] dark:hover:shadow-[0_12px_28px_-8px_rgba(0,0,0,0.52)] hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      {/* Poster Section */}
      {showPosterFrame ? (
        <div className="relative aspect-[3/4] max-h-[380px] w-full bg-[#ECEAE4] dark:bg-[#232327] px-2 pt-2 pb-4 flex items-center justify-center overflow-hidden">
          <EventPosterImage
            src={event.posterUrl}
            alt={event.title}
            sizes="(max-width: 1024px) 33vw, 280px"
            priority={priority}
            width={280}
            height={373}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-[8px] ring-1 ring-black/[0.06] dark:ring-white/10 shadow-[0_2px_10px_rgba(24,24,27,0.10)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.45)]"
          />
          {bookmarkButton('absolute top-2.5 right-2.5')}
        </div>
      ) : (
        !isCompleted && (
          <div className="relative aspect-[3/4] max-h-[380px] w-full bg-[#ECEAE4] dark:bg-[#232327] px-2 pt-2 pb-4 flex items-center justify-center overflow-hidden">
            <div className="w-full h-full rounded-[8px] bg-light-surface/75 dark:bg-dark-surface/60 border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center gap-2 p-4 text-center">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#ECEAE4] dark:bg-[#232327] border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  calendar_month
                </span>
              </span>
              {event.category && (
                <span className="font-label text-[11px] leading-4 font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {event.category}
                </span>
              )}
            </div>
            {bookmarkButton('absolute top-2.5 right-2.5')}
          </div>
        )
      )}

      {/* Content Section (no relative so stretched Link covers entire article) */}
      <div className={`flex-1 flex flex-col px-4 ${isCompleted ? 'pt-4' : 'pt-2.5'} pb-3.5 min-w-0`}>
        {/* Category + Floating Date Badge Row */}
        <div className="flex items-end justify-between gap-2.5 min-w-0">
          {event.category ? (
            <span className="font-label text-[11px] leading-[15px] font-semibold uppercase tracking-[0.06em] text-light-primary dark:text-dark-primary pb-0.5 min-w-0">
              {event.category}
            </span>
          ) : (
            <span />
          )}

          <div className="flex items-start gap-2 shrink-0">
            {dateBadge && (
              <div
                aria-hidden="true"
                className={`${
                  !isCompleted ? '-mt-[34px]' : ''
                } relative z-[2] pointer-events-none shrink-0 rounded-[12px] bg-light-surface dark:bg-[#222227] border border-light-outline-variant/90 dark:border-white/[0.10] shadow-[0_4px_12px_rgba(24,24,27,0.08),0_1px_3px_rgba(24,24,27,0.04)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.45)] px-3 py-1.5 text-center min-w-[66px]`}
              >
                <div
                  className={`font-title font-bold leading-[1.08] tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap ${
                    dateBadge.isRangeCrossMonth ? 'text-[13.5px]' : 'text-[17px]'
                  }`}
                >
                  {dateBadge.primary}
                </div>
                <div className="font-label text-[10px] leading-[1.25] font-semibold uppercase tracking-[0.04em] text-light-primary dark:text-dark-primary whitespace-nowrap mt-0.5">
                  {dateBadge.secondary}
                </div>
              </div>
            )}
            {isCompleted && bookmarkButton('relative shrink-0')}
          </div>
        </div>

        {/* Event Title (stretched link makes entire card clickable with 1 keyboard stop) */}
        <h3 className="mt-2 font-title text-[16.5px] leading-[22px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface line-clamp-3 group-hover/card:text-light-primary dark:group-hover/card:text-dark-primary transition-colors duration-200 ease-out motion-reduce:transition-none">
          <Link
            to={`/events/${event.id}`}
            onClick={previewOnly ? (e) => e.preventDefault() : undefined}
            className="after:absolute after:inset-0 after:z-[3] rounded-sm focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-light-primary dark:focus-visible:after:ring-dark-primary focus-visible:after:rounded-[18px]"
          >
            {event.title}
          </Link>
        </h3>

        {/* Start Time */}
        {startTimeText && (
          <div className="mt-2.5 flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
            <span
              className="material-symbols-outlined text-[16px] leading-none text-light-on-surface dark:text-dark-on-surface/80 shrink-0"
              aria-hidden="true"
            >
              schedule
            </span>
            <span className="font-body text-[13px] leading-[18px] font-medium tabular-nums truncate">
              {startTimeText}
            </span>
          </div>
        )}

        {/* Registration Status & Deadline */}
        <div className="mt-auto pt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] leading-[17px] min-w-0">
          <span className="inline-flex items-center gap-1.5 font-label font-medium min-w-0">
            <span
              aria-hidden="true"
              className={`w-[7px] h-[7px] rounded-full shrink-0 ${regMeta.dotClass}`}
            />
            <span className={regMeta.textClass}>{regMeta.label}</span>
          </span>
          {regMeta.deadlineText && (
            <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <span aria-hidden="true" className="mr-1.5 opacity-60">
                ·
              </span>
              {regMeta.deadlineText}
            </span>
          )}
        </div>
      </div>

      {/* Minimal Footer: OD Status + Circular Burgundy Arrow */}
      <footer className="mx-4 py-3 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 font-label text-[13px] leading-[18px] font-semibold min-w-0 ${odMeta.colorClass}`}
        >
          <span
            className="material-symbols-outlined text-[18px] leading-none shrink-0"
            aria-hidden="true"
          >
            {odMeta.icon}
          </span>
          <span className="truncate">{odMeta.label}</span>
        </span>

        <span
          aria-hidden="true"
          className="shrink-0 inline-flex items-center justify-center w-[36px] h-[36px] rounded-full bg-[#7C1D2E] dark:bg-[#9E2A3F] text-white group-hover/card:bg-[#651523] dark:group-hover/card:bg-[#B2344B] group-hover/card:translate-x-0.5 group-active/card:scale-95 transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none"
        >
          <span className="material-symbols-outlined text-[18px] leading-none">
            arrow_forward
          </span>
        </span>
      </footer>
    </article>
  );
}
