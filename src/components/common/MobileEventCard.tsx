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

interface MobileEventCardProps {
  event: CampusEvent;
  slideMode?: boolean;
  priority?: boolean;
}

export function MobileEventCard({
  event,
  slideMode = false,
  priority = false,
}: MobileEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = savedEventIds.includes(event.id);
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
        toggleBookmark(event.id);
      }}
      aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
      aria-pressed={isSaved}
      className={`z-[4] inline-flex items-center justify-center w-7 h-7 min-[390px]:w-8 min-[390px]:h-8 rounded-full bg-white dark:bg-[#1E1E22] border border-black/[0.06] dark:border-white/[0.12] shadow-[0_2px_8px_rgba(24,24,27,0.12)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)] active:scale-95 transition-[transform,background-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none after:absolute after:-inset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
        isSaved
          ? 'text-[#7C1D2E] dark:text-[#E26B78]'
          : 'text-light-on-surface dark:text-dark-on-surface'
      } ${className}`}
    >
      <span
        className={`material-symbols-outlined text-[15px] min-[390px]:text-[16px] ${
          isSaved ? 'material-symbols-filled' : ''
        }`}
        aria-hidden="true"
      >
        bookmark
      </span>
    </button>
  );

  return (
    <article
      className={`${
        slideMode ? 'w-[54%] sm:w-[44%] shrink-0 snap-start' : 'w-full'
      } group/card relative flex flex-col h-full cursor-pointer rounded-[16px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-[0_2px_8px_rgba(24,24,27,0.05),0_1px_2px_rgba(24,24,27,0.03)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.34)] active:bg-light-surface-container-low/40 dark:active:bg-dark-surface-container-low/40 transition-[background-color,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none`}
    >
      {/* Poster Section */}
      {showPosterFrame ? (
        <div className="relative aspect-[3/4] w-full bg-[#ECEAE4] dark:bg-[#232327] px-1.5 pt-1.5 pb-3 flex items-center justify-center overflow-hidden">
          <EventPosterImage
            src={event.posterUrl}
            alt={event.title}
            sizes="(max-width: 767px) 46vw, 240px"
            priority={priority}
            width={300}
            height={400}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-[6px] ring-1 ring-black/[0.06] dark:ring-white/10 shadow-[0_1px_6px_rgba(24,24,27,0.10)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
          />
          {bookmarkButton('absolute top-1.5 right-1.5')}
        </div>
      ) : (
        !isCompleted && (
          <div className="relative aspect-[3/4] w-full bg-[#ECEAE4] dark:bg-[#232327] px-1.5 pt-1.5 pb-3 flex items-center justify-center overflow-hidden">
            <div className="w-full h-full rounded-[6px] bg-light-surface/75 dark:bg-dark-surface/60 border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center gap-1.5 p-2 text-center">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#ECEAE4] dark:bg-[#232327] border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  calendar_month
                </span>
              </span>
              {event.category && (
                <span className="font-label text-[9px] leading-3 font-semibold uppercase tracking-[0.05em] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-full">
                  {event.category}
                </span>
              )}
            </div>
            {bookmarkButton('absolute top-1.5 right-1.5')}
          </div>
        )
      )}

      {/* Content Section (no relative so stretched Link covers entire article) */}
      <div className={`flex-1 flex flex-col px-2.5 ${isCompleted ? 'pt-3' : 'pt-1.5'} pb-2.5 min-w-0`}>
        {/* Category + Floating Date Badge Row */}
        <div className="flex items-end justify-between gap-1.5 min-w-0">
          {event.category ? (
            <span className="font-label text-[9px] min-[390px]:text-[9.5px] leading-[12.5px] font-semibold uppercase tracking-[0.04em] min-[390px]:tracking-[0.05em] text-light-primary dark:text-dark-primary pb-0.5 min-w-0 truncate min-[360px]:whitespace-normal min-[360px]:overflow-visible">
              {event.category}
            </span>
          ) : (
            <span />
          )}

          <div className="flex items-start gap-1.5 shrink-0">
            {dateBadge && (
              <div
                aria-hidden="true"
                className={`${
                  !isCompleted ? '-mt-[24px]' : ''
                } relative z-[2] pointer-events-none shrink-0 rounded-[9px] min-[390px]:rounded-[10px] bg-light-surface dark:bg-[#222227] border border-light-outline-variant/90 dark:border-white/[0.10] shadow-[0_3px_10px_rgba(24,24,27,0.09),0_1px_2px_rgba(24,24,27,0.04)] dark:shadow-[0_4px_12px_rgba(0,0,0,0.45)] px-1.5 py-0.5 min-[360px]:py-1 min-[390px]:px-2 text-center min-w-[44px] min-[390px]:min-w-[52px]`}
              >
                <div
                  className={`font-title font-bold leading-[1.06] tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap ${
                    dateBadge.isRangeCrossMonth
                      ? 'text-[10.5px] min-[390px]:text-[11px]'
                      : 'text-[12.5px] min-[390px]:text-[13.5px]'
                  }`}
                >
                  {dateBadge.primary}
                </div>
                <div className="font-label text-[7.5px] min-[390px]:text-[8px] leading-[1.2] font-semibold uppercase tracking-[0.03em] text-light-primary dark:text-dark-primary whitespace-nowrap mt-0.5">
                  {dateBadge.secondary}
                </div>
              </div>
            )}
            {isCompleted && bookmarkButton('relative shrink-0')}
          </div>
        </div>

        {/* Event Title (stretched link makes entire card clickable with 1 keyboard stop) */}
        <h3 className="mt-1.5 font-title text-[13.5px] min-[360px]:text-[14px] leading-[18px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface line-clamp-3">
          <Link
            to={`/events/${event.id}`}
            className="after:absolute after:inset-0 after:z-[3] rounded-sm focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-light-primary dark:focus-visible:after:ring-dark-primary focus-visible:after:rounded-[16px]"
          >
            {event.title}
          </Link>
        </h3>

        {/* Start Time */}
        {startTimeText && (
          <div className="mt-1.5 flex items-center gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
            <span
              className="material-symbols-outlined text-[13.5px] leading-none text-light-on-surface dark:text-dark-on-surface/80 shrink-0"
              aria-hidden="true"
            >
              schedule
            </span>
            <span className="font-body text-[11px] min-[390px]:text-[11.5px] leading-[15px] font-medium tabular-nums truncate">
              {startTimeText}
            </span>
          </div>
        )}

        {/* Registration Status & Deadline (wraps cleanly to 2 lines on narrow mobile) */}
        <div className="mt-auto pt-1.5 flex flex-col gap-0.5 min-[412px]:flex-row min-[412px]:flex-wrap min-[412px]:items-center min-[412px]:gap-x-1 text-[10.5px] min-[390px]:text-[11px] leading-[14px] min-w-0">
          <span className="inline-flex items-center gap-1 font-label font-medium min-w-0">
            <span
              aria-hidden="true"
              className={`w-[5.5px] h-[5.5px] rounded-full shrink-0 ${regMeta.dotClass}`}
            />
            <span className={`${regMeta.textClass} whitespace-nowrap`}>{regMeta.label}</span>
          </span>
          {regMeta.deadlineText && (
            <span className="font-body text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums pl-[9.5px] min-[412px]:pl-0">
              <span aria-hidden="true" className="hidden min-[412px]:inline mr-1 opacity-60">
                ·
              </span>
              {regMeta.deadlineText}
            </span>
          )}
        </div>
      </div>

      {/* Minimal Footer: OD Status + Circular Burgundy Arrow */}
      <footer className="mx-2 min-[360px]:mx-2.5 py-2 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-between gap-1 min-[360px]:gap-1.5">
        <span
          className={`inline-flex items-center gap-0.5 min-[360px]:gap-1 font-label text-[10px] min-[360px]:text-[11px] min-[390px]:text-[11.5px] leading-[14px] font-semibold min-w-0 ${odMeta.colorClass}`}
        >
          <span
            className="material-symbols-outlined text-[13px] min-[360px]:text-[14px] min-[390px]:text-[15px] leading-none shrink-0"
            aria-hidden="true"
          >
            {odMeta.icon}
          </span>
          <span className="truncate">{odMeta.label}</span>
        </span>

        <span
          aria-hidden="true"
          className="shrink-0 inline-flex items-center justify-center w-[28px] h-[28px] min-[360px]:w-[30px] min-[360px]:h-[30px] min-[390px]:w-[32px] min-[390px]:h-[32px] rounded-full bg-[#7C1D2E] dark:bg-[#9E2A3F] text-white group-active/card:scale-95 transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none"
        >
          <span className="material-symbols-outlined text-[15px] min-[390px]:text-[16px] leading-none">
            arrow_forward
          </span>
        </span>
      </footer>
    </article>
  );
}
