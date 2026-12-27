import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventMonetaryDetails } from '../../lib/eventFormatting';
import { getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { LifecycleBadge } from './LifecycleBadge';
import { OdBadge } from './OdBadge';

interface FeaturedEventCardProps {
  event: CampusEvent;
  priority?: boolean;
}

export function FeaturedEventCard({ event, priority = false }: FeaturedEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = savedEventIds.includes(event.id);
  const regState = getEventRegistrationState(event, now);
  const shortDeadline = event.registrationDeadline.split('·')[0].trim();
  const dateTimeText = [event.dateLabel, event.timeLabel].filter(Boolean).join(' · ');
  const { entryFee, prizePool } = getEventMonetaryDetails(event);

  return (
    <article className="w-full flex flex-row items-stretch gap-3 md:gap-4 p-3 md:p-3.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/70 dark:hover:border-dark-outline/70 shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)] md:hover:shadow-[0_8px_20px_-6px_rgba(24,24,27,0.10),0_2px_6px_-2px_rgba(24,24,27,0.04)] dark:md:hover:shadow-[0_10px_24px_-6px_rgba(0,0,0,0.52)] md:hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:md:hover:translate-y-0">
      {/* Left: Vertical 2:3 Portrait Poster Frame */}
      <Link
        to={`/events/${event.id}`}
        aria-label={`View featured event ${event.title}`}
        className="relative w-[100px] sm:w-[116px] md:w-[132px] lg:w-[144px] shrink-0 aspect-[2/3] self-center rounded-[8px] bg-light-surface-container/70 dark:bg-dark-surface-container/70 border border-light-outline-variant/70 dark:border-dark-outline-variant/70 p-1.5 flex items-center justify-center overflow-hidden group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
      >
        <EventPosterImage
          src={event.posterUrl}
          alt={event.title}
          sizes="(max-width: 640px) 116px, 144px"
          priority={priority}
          width={144}
          height={216}
          className="max-w-full max-h-full w-auto h-auto object-contain rounded-[5px] shadow-[0_2px_8px_rgba(24,24,27,0.10)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45)] ring-1 ring-black/5 dark:ring-white/10 group-hover:scale-[1.015] motion-reduce:group-hover:scale-100"
        />
      </Link>

      {/* Right: Compact Event Info & Actions */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {event.category && (
                <span className="font-label text-[11.5px] leading-4 text-light-primary dark:text-dark-primary font-medium tracking-[-0.01em] truncate">
                  {event.category}
                </span>
              )}
              {regState.isClosed && <LifecycleBadge status="Registration Closed" compact />}
            </div>
            <OdBadge status={event.odStatus} compact />
          </div>

          <Link
            to={`/events/${event.id}`}
            className="rounded-sm hover:text-light-primary dark:hover:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 transition-colors duration-200 ease-out motion-reduce:transition-none"
          >
            <h3 className="font-title text-[14.5px] sm:text-[15.5px] md:text-[17px] leading-[20px] md:leading-[23px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface line-clamp-2">
              {event.title}
            </h3>
          </Link>

          {(dateTimeText || event.venue || shortDeadline || entryFee || prizePool) && (
            <div className="flex flex-col gap-1 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
              {dateTimeText && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[13px] md:text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                    calendar_today
                  </span>
                  <span className="font-mono text-[11.5px] md:text-[12px] leading-4 tabular-nums truncate">
                    {dateTimeText}
                  </span>
                </div>
              )}
              {event.venue && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="material-symbols-outlined text-[13px] md:text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                    location_on
                  </span>
                  <span className="font-body text-[11.5px] md:text-[12.5px] leading-4 truncate">
                    {event.venue}
                  </span>
                </div>
              )}
              {shortDeadline && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[13px] md:text-[14px] shrink-0 ${
                      regState.isClosed
                        ? 'text-light-error dark:text-dark-error'
                        : regState.status === 'closing-soon'
                          ? 'text-warning dark:text-dark-on-warning-container'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                    aria-hidden="true"
                  >
                    schedule
                  </span>
                  <span
                    className={`font-mono text-[11.5px] md:text-[12px] leading-4 tabular-nums truncate ${
                      regState.isClosed
                        ? 'text-light-error dark:text-dark-error'
                        : regState.status === 'closing-soon'
                          ? 'text-warning dark:text-dark-on-warning-container'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {regState.isClosed ? `Closed ${shortDeadline}` : `Closes ${shortDeadline}`}
                  </span>
                </div>
              )}
              {(entryFee || prizePool) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 font-mono text-[11.5px] md:text-[12px] leading-4 tabular-nums min-w-0">
                  {entryFee && (
                    <span
                      className={
                        entryFee.isFree
                          ? 'text-success dark:text-dark-on-success-container font-semibold'
                          : 'text-light-on-surface dark:text-dark-on-surface font-medium'
                      }
                    >
                      {entryFee.display}
                    </span>
                  )}
                  {entryFee && prizePool && (
                    <span className="text-light-on-surface-variant/70 dark:text-dark-on-surface-variant/70" aria-hidden="true">
                      ·
                    </span>
                  )}
                  {prizePool && (
                    <span className="text-light-primary dark:text-dark-primary font-medium">
                      {prizePool} prize pool
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
          <Link
            to={`/events/${event.id}`}
            className={`group/cta inline-flex items-center justify-center gap-1 h-8 md:h-9 px-3.5 md:px-4 rounded-[8px] font-label text-[12px] md:text-[12.5px] leading-none font-medium whitespace-nowrap active:scale-[0.98] transition-[background-color,color,border-color,opacity,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-1 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface ${
              regState.isClosed
                ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 hover:text-light-primary dark:hover:text-dark-primary'
                : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90'
            }`}
          >
            <span>{regState.isClosed ? 'View Details' : regState.buttonLabel}</span>
            <span
              className="material-symbols-outlined text-[14px] transition-transform duration-200 ease-out group-hover/cta:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover/cta:translate-x-0"
              aria-hidden="true"
            >
              arrow_forward
            </span>
          </Link>

          <button
            type="button"
            onClick={() => toggleBookmark(event.id)}
            aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
            aria-pressed={isSaved}
            title={isSaved ? 'Saved' : 'Save event'}
            className={`inline-flex items-center justify-center w-8 h-8 md:w-9 md:h-9 rounded-[8px] border active:scale-95 transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
              isSaved
                ? 'border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline/70 dark:hover:border-dark-outline/70 hover:text-light-primary dark:hover:text-dark-primary'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[16px] md:text-[17px] ${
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
