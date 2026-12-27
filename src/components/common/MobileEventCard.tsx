import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { OdBadge } from './OdBadge';

interface MobileEventCardProps {
  event: CampusEvent;
  slideMode?: boolean;
}

export function MobileEventCard({ event, slideMode = false }: MobileEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = savedEventIds.includes(event.id);
  const regState = getEventRegistrationState(event, now);
  const isCompleted = regState.status === 'completed';
  const showPosterFrame = !isCompleted && Boolean(event.posterUrl);
  const shortDate = event.dateLabel.replace(/,?\s*20\d{2}$/, '');

  return (
    <article
      className={`${
        slideMode ? 'w-[54%] sm:w-[44%] shrink-0 snap-start' : 'w-full'
      } flex flex-col h-full rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant/80 dark:border-dark-outline-variant/80 overflow-hidden shadow-2xs`}
    >
      <Link
        to={`/events/${event.id}`}
        className="flex flex-col flex-1 group focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none min-w-0"
      >
        {showPosterFrame && (
          <div className="relative aspect-[2/3] w-full bg-light-surface-container dark:bg-dark-surface-container border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-center p-1 overflow-hidden">
            <EventPosterImage
              src={event.posterUrl}
              alt={event.title}
              className="w-full h-full object-contain group-active:scale-[0.99] transition-transform duration-state-change"
            />
          </div>
        )}

        <div className={`${isCompleted ? 'p-2.5' : 'p-2'} flex-1 flex flex-col justify-between gap-1.5 min-w-0`}>
          <div className="flex flex-col gap-1 min-w-0">
            {(event.category || shortDate) && (
              <div className="flex items-center justify-between gap-1 font-mono text-[10px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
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

            <h3 className="font-title text-[12px] sm:text-[13px] leading-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface line-clamp-2">
              {event.title}
            </h3>
          </div>

          <div className="flex flex-col gap-1 pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <OdBadge status={event.odStatus} compact />
              <span
                className={`shrink-0 font-mono text-[9.5px] font-medium ${
                  regState.isClosed
                    ? 'text-light-error dark:text-dark-error'
                    : regState.status === 'closing-soon'
                      ? 'text-warning'
                      : 'text-light-primary dark:text-dark-primary'
                }`}
              >
                {regState.shortLabel}
              </span>
            </div>
            {event.venue && (
              <span className="font-body text-[10px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {event.venue}
              </span>
            )}
          </div>
        </div>
      </Link>

      <div className="px-2 py-1.5 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => toggleBookmark(event.id)}
          aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
          aria-pressed={isSaved}
          className={`inline-flex items-center justify-center w-6 h-6 rounded border transition-all duration-state-change active:scale-95 ${
            isSaved
              ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[13px] ${
              isSaved ? 'material-symbols-filled' : ''
            }`}
            aria-hidden="true"
          >
            bookmark
          </span>
        </button>

        <Link
          to={`/events/${event.id}`}
          className={`inline-flex items-center justify-center h-6 px-2.5 rounded font-label text-[10.5px] font-medium transition-opacity hover:opacity-90 ${
            regState.isClosed
              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
              : slideMode
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
          }`}
        >
          {regState.isClosed ? regState.shortLabel : slideMode ? 'Register Now' : 'View'}
        </Link>
      </div>
    </article>
  );
}
