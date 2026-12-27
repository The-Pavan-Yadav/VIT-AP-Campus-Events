import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventMonetaryDetails } from '../../lib/eventFormatting';
import { formatEventDateRange, getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { OdBadge } from './OdBadge';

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
  const shortDate = formatEventDateRange(event, { compact: true }).label;
  const { entryFee, prizePool } = getEventMonetaryDetails(event);
  const compactMonetary = entryFee ? entryFee.display : prizePool || '';

  return (
    <article
      className={`${
        slideMode ? 'w-[54%] sm:w-[44%] shrink-0 snap-start' : 'w-full'
      } flex flex-col h-full rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)] transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none`}
    >
      <Link
        to={`/events/${event.id}`}
        className="flex flex-col flex-1 group active:bg-light-surface-container-low/60 dark:active:bg-dark-surface-container-low/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-w-0 transition-colors duration-200 ease-out motion-reduce:transition-none"
      >
        {showPosterFrame ? (
          <div className="relative aspect-[2/3] w-full bg-light-surface-container/70 dark:bg-dark-surface-container/70 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center p-1 overflow-hidden">
            <EventPosterImage
              src={event.posterUrl}
              alt={event.title}
              sizes="(max-width: 480px) 46vw, 240px"
              priority={priority}
              width={320}
              height={480}
              className="max-w-full max-h-full w-auto h-auto object-contain rounded-[5px] shadow-[0_1px_6px_rgba(24,24,27,0.10)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.45)] ring-1 ring-black/5 dark:ring-white/10 group-active:scale-[0.985] motion-reduce:group-active:scale-100"
            />
          </div>
        ) : (
          !isCompleted && (
            <div className="relative aspect-[2/3] w-full bg-light-surface-container/50 dark:bg-dark-surface-container/50 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-center p-1 overflow-hidden">
              <div className="w-full h-full rounded-[5px] bg-light-surface dark:bg-dark-surface/60 border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    calendar_month
                  </span>
                </span>
                {event.category && (
                  <span className="font-mono text-[9.5px] leading-3 uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-full">
                    {event.category}
                  </span>
                )}
              </div>
            </div>
          )
        )}

        <div className={`${isCompleted ? 'p-2.5' : 'px-2 py-1.5'} flex-1 flex flex-col justify-between gap-1 min-w-0`}>
          <div className="flex flex-col gap-1 min-w-0">
            {(event.category || shortDate) && (
              <div className="flex items-center justify-between gap-1 font-mono text-[10.5px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {event.category ? (
                  <span className="text-light-primary dark:text-dark-primary font-medium truncate">
                    {event.category}
                  </span>
                ) : (
                  <span />
                )}
                {shortDate && <span className="shrink-0 tabular-nums">{shortDate}</span>}
              </div>
            )}

            <h3 className="font-title text-[13px] leading-[17px] font-semibold tracking-[-0.01em] text-light-on-surface dark:text-dark-on-surface line-clamp-2 min-h-[34px]">
              {event.title}
            </h3>

            {event.venue && (
              <div className="flex items-center gap-1 min-w-0 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                  location_on
                </span>
                <span className="font-body text-[11px] leading-3.5 truncate">
                  {event.venue}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-1 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 min-w-0">
              <OdBadge status={event.odStatus} compact />
              <span
                className={`inline-flex items-center gap-1 shrink-0 font-mono text-[10px] leading-3.5 font-medium whitespace-nowrap ${
                  regState.isClosed
                    ? 'text-light-error dark:text-dark-error'
                    : regState.status === 'closing-soon'
                      ? 'text-warning dark:text-dark-on-warning-container'
                      : 'text-light-primary dark:text-dark-primary'
                }`}
              >
                {regState.shortLabel}
              </span>
            </div>
            {compactMonetary && (
              <span
                className={`font-mono text-[10.5px] leading-3.5 tabular-nums truncate ${
                  entryFee?.isFree
                    ? 'text-success dark:text-dark-on-success-container font-semibold'
                    : entryFee
                      ? 'text-light-on-surface dark:text-dark-on-surface font-medium'
                      : 'text-light-primary dark:text-dark-primary font-medium'
                }`}
              >
                {entryFee ? entryFee.display : `${prizePool} prize`}
              </span>
            )}
          </div>
        </div>
      </Link>

      <div className="px-2 py-1.5 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => toggleBookmark(event.id)}
          aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
          aria-pressed={isSaved}
          className={`relative shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-[8px] border active:scale-95 transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none after:absolute after:-inset-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
            isSaved
              ? 'border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant'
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

        <Link
          to={`/events/${event.id}`}
          className={`relative flex-1 inline-flex items-center justify-center h-9 px-3.5 rounded-[8px] font-label text-[12px] leading-none font-medium whitespace-nowrap active:scale-[0.97] transition-[background-color,color,border-color,opacity,transform] duration-200 ease-out motion-reduce:transition-none after:absolute after:-inset-y-1 after:inset-x-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
            regState.isClosed
              ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
              : slideMode
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90'
                : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary hover:opacity-90'
          }`}
        >
          {!regState.isClosed && slideMode ? 'Register Now' : 'View'}
        </Link>
      </div>
    </article>
  );
}
