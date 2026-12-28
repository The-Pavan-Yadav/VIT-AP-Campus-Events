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

interface FeaturedEventCardProps {
  event: CampusEvent;
  priority?: boolean;
}

export function FeaturedEventCard({ event, priority = false }: FeaturedEventCardProps) {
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

  return (
    <article className="group/card relative w-full flex flex-row items-stretch cursor-pointer rounded-[16px] md:rounded-[18px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/60 dark:hover:border-dark-outline/60 overflow-hidden shadow-[0_2px_10px_rgba(24,24,27,0.05),0_1px_2px_rgba(24,24,27,0.03)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.34)] md:hover:shadow-[0_10px_24px_-8px_rgba(24,24,27,0.12),0_2px_6px_-2px_rgba(24,24,27,0.05)] dark:md:hover:shadow-[0_12px_28px_-8px_rgba(0,0,0,0.52)] md:hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:md:hover:translate-y-0">
      {/* Left: Warm Neutral Poster Container */}
      {showPosterFrame && (
        <div className="relative w-[112px] sm:w-[132px] md:w-[152px] shrink-0 aspect-[3/4] bg-[#ECEAE4] dark:bg-[#232327] p-2 flex items-center justify-center overflow-hidden">
          <EventPosterImage
            src={event.posterUrl}
            alt={event.title}
            sizes="(max-width: 640px) 132px, 152px"
            priority={priority}
            width={152}
            height={203}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-[6px] ring-1 ring-black/[0.06] dark:ring-white/10 shadow-[0_2px_8px_rgba(24,24,27,0.10)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleBookmark(event.id);
            }}
            aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
            aria-pressed={isSaved}
            title={isSaved ? 'Saved' : 'Save event'}
            className={`z-[4] absolute top-2 right-2 inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#1E1E22] border border-black/[0.06] dark:border-white/[0.12] shadow-[0_2px_8px_rgba(24,24,27,0.12)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)] hover:scale-[1.04] active:scale-95 transition-[transform,background-color,color,box-shadow] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
              isSaved
                ? 'text-[#7C1D2E] dark:text-[#E26B78]'
                : 'text-light-on-surface dark:text-dark-on-surface hover:text-[#7C1D2E] dark:hover:text-[#E26B78]'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[16px] ${
                isSaved ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              bookmark
            </span>
          </button>
        </div>
      )}

      {/* Right: Event Info & Minimal Footer */}
      <div className="flex-1 min-w-0 flex flex-col justify-between p-3 md:p-4">
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="flex items-start justify-between gap-2 min-w-0">
            {event.category ? (
              <span className="font-label text-[10px] md:text-[11px] leading-[14px] font-semibold uppercase tracking-[0.06em] text-light-primary dark:text-dark-primary pt-0.5 min-w-0">
                {event.category}
              </span>
            ) : (
              <span />
            )}

            <div className="flex items-start gap-2 shrink-0">
              {dateBadge && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none shrink-0 rounded-[10px] md:rounded-[11px] bg-light-surface dark:bg-[#222227] border border-light-outline-variant/90 dark:border-white/[0.10] shadow-[0_3px_10px_rgba(24,24,27,0.08)] dark:shadow-[0_3px_12px_rgba(0,0,0,0.4)] px-2 py-1 md:px-2.5 md:py-1.5 text-center min-w-[54px] md:min-w-[62px]"
                >
                  <div
                    className={`font-title font-bold leading-[1.08] tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap ${
                      dateBadge.isRangeCrossMonth
                        ? 'text-[11px] md:text-[12.5px]'
                        : 'text-[13.5px] md:text-[16px]'
                    }`}
                  >
                    {dateBadge.primary}
                  </div>
                  <div className="font-label text-[8px] md:text-[9.5px] leading-[1.2] font-semibold uppercase tracking-[0.04em] text-light-primary dark:text-dark-primary whitespace-nowrap mt-0.5">
                    {dateBadge.secondary}
                  </div>
                </div>
              )}

              {!showPosterFrame && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleBookmark(event.id);
                  }}
                  aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
                  aria-pressed={isSaved}
                  className={`z-[4] relative inline-flex items-center justify-center w-8 h-8 rounded-full bg-white dark:bg-[#1E1E22] border border-black/[0.06] dark:border-white/[0.12] shadow-[0_2px_8px_rgba(24,24,27,0.10)] active:scale-95 transition-[transform,color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                    isSaved
                      ? 'text-[#7C1D2E] dark:text-[#E26B78]'
                      : 'text-light-on-surface dark:text-dark-on-surface'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[16px] ${
                      isSaved ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    bookmark
                  </span>
                </button>
              )}
            </div>
          </div>

          <h3 className="font-title text-[14.5px] sm:text-[15.5px] md:text-[17px] leading-[20px] md:leading-[22.5px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface line-clamp-2 group-hover/card:text-light-primary dark:group-hover/card:text-dark-primary transition-colors duration-200 ease-out motion-reduce:transition-none">
            <Link
              to={`/events/${event.id}`}
              className="after:absolute after:inset-0 after:z-[3] rounded-sm focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-light-primary dark:focus-visible:after:ring-dark-primary focus-visible:after:rounded-[16px] md:focus-visible:after:rounded-[18px]"
            >
              {event.title}
            </Link>
          </h3>

          {startTimeText && (
            <div className="flex items-center gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
              <span
                className="material-symbols-outlined text-[14px] md:text-[15.5px] leading-none text-light-on-surface dark:text-dark-on-surface/80 shrink-0"
                aria-hidden="true"
              >
                schedule
              </span>
              <span className="font-body text-[12px] md:text-[13px] leading-[17px] font-medium tabular-nums truncate">
                {startTimeText}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] md:text-[12.5px] leading-[16px] min-w-0">
            <span className="inline-flex items-center gap-1.5 font-label font-medium min-w-0">
              <span
                aria-hidden="true"
                className={`w-[6.5px] h-[6.5px] rounded-full shrink-0 ${regMeta.dotClass}`}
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

        <footer className="mt-2.5 pt-2.5 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 font-label text-[12px] md:text-[13px] leading-4 font-semibold min-w-0 ${odMeta.colorClass}`}
          >
            <span
              className="material-symbols-outlined text-[16px] md:text-[18px] leading-none shrink-0"
              aria-hidden="true"
            >
              {odMeta.icon}
            </span>
            <span className="truncate">{odMeta.label}</span>
          </span>

          <span
            aria-hidden="true"
            className="shrink-0 inline-flex items-center justify-center w-[32px] h-[32px] md:w-[36px] md:h-[36px] rounded-full bg-[#7C1D2E] dark:bg-[#9E2A3F] text-white group-hover/card:bg-[#651523] dark:group-hover/card:bg-[#B2344B] group-hover/card:translate-x-0.5 group-active/card:scale-95 transition-[background-color,transform] duration-200 ease-out motion-reduce:transition-none"
          >
            <span className="material-symbols-outlined text-[17px] md:text-[18px] leading-none">
              arrow_forward
            </span>
          </span>
        </footer>
      </div>
    </article>
  );
}
