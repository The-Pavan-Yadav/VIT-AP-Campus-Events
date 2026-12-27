import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { OdBadge } from './OdBadge';

interface FeaturedEventCardProps {
  event: CampusEvent;
}

export function FeaturedEventCard({ event }: FeaturedEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = savedEventIds.includes(event.id);
  const regState = getEventRegistrationState(event, now);
  const shortDeadline = event.registrationDeadline.split('·')[0].trim();
  const dateTimeText = [event.dateLabel, event.timeLabel].filter(Boolean).join(' · ');

  return (
    <article className="w-full flex flex-row items-stretch gap-2.5 sm:gap-3 md:gap-4 p-2.5 sm:p-3 md:p-3.5 rounded-xl md:rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline transition-colors duration-state-change shadow-2xs">
      {/* Left: Vertical 2:3 Portrait Poster */}
      <Link
        to={`/events/${event.id}`}
        aria-label={`View featured event ${event.title}`}
        className="w-[100px] sm:w-[112px] md:w-[132px] lg:w-[144px] shrink-0 aspect-[2/3] self-center rounded-lg md:rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-1 flex items-center justify-center overflow-hidden group focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
      >
        <EventPosterImage
          src={event.posterUrl}
          alt={event.title}
          className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-surface-enter"
        />
      </Link>

      {/* Right: Compact Event Info & Actions */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0">
            {event.category ? (
              <span className="font-label text-[10.5px] md:text-[11px] leading-4 text-light-primary dark:text-dark-primary font-medium truncate">
                {event.category}
              </span>
            ) : (
              <span />
            )}
            <OdBadge status={event.odStatus} compact />
          </div>

          <Link
            to={`/events/${event.id}`}
            className="hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change"
          >
            <h3 className="font-title text-[13.5px] sm:text-[14px] md:text-[16px] leading-[18px] md:leading-[22px] font-semibold text-light-on-surface dark:text-dark-on-surface line-clamp-2">
              {event.title}
            </h3>
          </Link>

          {(dateTimeText || event.venue || shortDeadline) && (
            <div className="flex flex-col gap-0.5 pt-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
              {dateTimeText && (
                <div className="flex items-center gap-1 min-w-0">
                  <span className="material-symbols-outlined text-[12px] md:text-[13px] shrink-0" aria-hidden="true">
                    calendar_today
                  </span>
                  <span className="font-mono text-[10.5px] md:text-[11.5px] leading-4 tabular-nums truncate">
                    {dateTimeText}
                  </span>
                </div>
              )}
              {event.venue && (
                <div className="flex items-center gap-1 min-w-0">
                  <span className="material-symbols-outlined text-[12px] md:text-[13px] shrink-0" aria-hidden="true">
                    location_on
                  </span>
                  <span className="font-body text-[10.5px] md:text-[11.5px] leading-4 truncate">
                    {event.venue}
                  </span>
                </div>
              )}
              {shortDeadline && (
                <div className="flex items-center gap-1 min-w-0">
                  <span className="material-symbols-outlined text-[12px] md:text-[13px] shrink-0" aria-hidden="true">
                    schedule
                  </span>
                  <span className="font-mono text-[10px] md:text-[11px] leading-4 tabular-nums truncate">
                    {regState.isClosed ? `Closed ${shortDeadline}` : `Closes ${shortDeadline}`}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <Link
            to={`/events/${event.id}`}
            className={`inline-flex items-center justify-center gap-1 h-7 md:h-8 px-3 md:px-4 rounded-md hover:opacity-90 transition-opacity duration-state-change font-label text-[11px] md:text-[12px] font-medium whitespace-nowrap ${
              regState.isClosed
                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant'
                : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
            }`}
          >
            {regState.buttonLabel}
          </Link>

          <button
            type="button"
            onClick={() => toggleBookmark(event.id)}
            aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
            aria-pressed={isSaved}
            className={`inline-flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-md border transition-all duration-state-change active:scale-95 shrink-0 ${
              isSaved
                ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[14px] md:text-[16px] ${
                isSaved ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              bookmark
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
