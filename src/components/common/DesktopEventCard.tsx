import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventMonetaryDetails } from '../../lib/eventFormatting';
import { getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { LifecycleBadge } from './LifecycleBadge';
import { OdBadge } from './OdBadge';

interface DesktopEventCardProps {
  event: CampusEvent;
  featuredAction?: boolean;
  previewOnly?: boolean;
  priority?: boolean;
}

export function DesktopEventCard({
  event,
  featuredAction = false,
  previewOnly = false,
  priority = false,
}: DesktopEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = previewOnly ? false : savedEventIds.includes(event.id);
  const regState = getEventRegistrationState(event, now);
  const isCompleted = regState.status === 'completed';
  const showPosterFrame = !isCompleted && Boolean(event.posterUrl);
  const shortDeadline = event.registrationDeadline.split('·')[0].trim();
  const { entryFee, prizePool } = getEventMonetaryDetails(event);
  const dateTimeText = [event.dateLabel, event.timeLabel].filter(Boolean).join(' · ');

  return (
    <article className="w-full h-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline/70 dark:hover:border-dark-outline/70 rounded-md overflow-hidden flex flex-col justify-between shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)] hover:shadow-[0_8px_20px_-6px_rgba(24,24,27,0.10),0_2px_6px_-2px_rgba(24,24,27,0.04)] dark:hover:shadow-[0_10px_24px_-6px_rgba(0,0,0,0.52)] hover:-translate-y-0.5 transition-[transform,border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="flex flex-col min-w-0 flex-1">
        {showPosterFrame ? (
          <Link
            to={`/events/${event.id}`}
            onClick={previewOnly ? (e) => e.preventDefault() : undefined}
            className="relative aspect-[2/3] max-h-[300px] w-full p-1.5 bg-light-surface-container/70 dark:bg-dark-surface-container/70 overflow-hidden border-b border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <EventPosterImage
              src={event.posterUrl}
              alt={event.title}
              sizes="(max-width: 1024px) 33vw, 240px"
              priority={priority}
              width={280}
              height={420}
              className="max-w-full max-h-full w-auto h-auto object-contain rounded-[6px] shadow-[0_2px_10px_rgba(24,24,27,0.10)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.45)] ring-1 ring-black/5 dark:ring-white/10 group-hover:scale-[1.015] motion-reduce:group-hover:scale-100"
            />
          </Link>
        ) : (
          !isCompleted && (
            <Link
              to={`/events/${event.id}`}
              onClick={previewOnly ? (e) => e.preventDefault() : undefined}
              className="relative aspect-[2/3] max-h-[300px] w-full p-1.5 bg-light-surface-container/50 dark:bg-dark-surface-container/50 overflow-hidden border-b border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <div className="w-full h-full rounded-[6px] bg-light-surface dark:bg-dark-surface/60 border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center gap-2 p-4 text-center">
                <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    calendar_month
                  </span>
                </span>
                {event.category && (
                  <span className="font-mono text-[11px] leading-4 uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {event.category}
                  </span>
                )}
              </div>
            </Link>
          )
        )}

        <div className={`${isCompleted ? 'p-4' : 'p-2.5'} flex flex-col gap-1.5 min-w-0 flex-1`}>
          <div className="flex items-center justify-between gap-2 min-w-0">
            {event.category ? (
              <span className="font-label text-[11.5px] leading-4 font-medium tracking-[-0.01em] text-light-primary dark:text-dark-primary truncate">
                {event.category}
              </span>
            ) : (
              <span />
            )}
            <LifecycleBadge status={event.lifecycleStatus} compact />
          </div>

          <header className="min-w-0">
            <Link
              to={`/events/${event.id}`}
              onClick={previewOnly ? (e) => e.preventDefault() : undefined}
              className="rounded-sm hover:text-light-primary dark:hover:text-dark-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 transition-colors duration-200 ease-out motion-reduce:transition-none"
            >
              <h3 className="font-title text-[15px] leading-[20px] font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                {event.title}
              </h3>
            </Link>
          </header>

          {isCompleted && event.shortDescription && (
            <p className="font-body text-[12.5px] leading-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
              {event.shortDescription}
            </p>
          )}

          <div className="flex flex-col gap-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0 mt-auto">
            {dateTimeText && (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                  calendar_today
                </span>
                <span className="font-mono text-[12px] leading-[17px] tabular-nums truncate">
                  {dateTimeText}
                </span>
              </div>
            )}
            {event.venue && (
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="material-symbols-outlined text-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
                  location_on
                </span>
                <span className="font-body text-[12px] leading-[17px] truncate">{event.venue}</span>
              </div>
            )}
            {shortDeadline && (
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`material-symbols-outlined text-[14px] shrink-0 ${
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
                  className={`font-mono text-[12px] leading-[17px] tabular-nums truncate ${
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

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-2 mt-0.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <OdBadge status={event.odStatus} compact />
              {(entryFee || prizePool) && (
                <div className="flex items-center gap-1.5 font-mono text-[12px] leading-4 tabular-nums min-w-0">
                  {entryFee && (
                    <span
                      className={`truncate ${
                        entryFee.isFree
                          ? 'text-success dark:text-dark-on-success-container font-semibold'
                          : 'text-light-on-surface dark:text-dark-on-surface font-medium'
                      }`}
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
                    <span className="text-light-primary dark:text-dark-primary font-medium truncate">
                      {prizePool}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="px-3 py-2.5 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80 flex items-center justify-between gap-2 bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80">
        <button
          type="button"
          onClick={() => {
            if (!previewOnly) toggleBookmark(event.id);
          }}
          aria-disabled={previewOnly || undefined}
          aria-label={isSaved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
          aria-pressed={isSaved}
          title={isSaved ? 'Saved' : 'Save event'}
          className={`inline-flex items-center justify-center w-8 h-8 rounded-[8px] border active:scale-95 transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
            isSaved
              ? 'border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline/70 dark:hover:border-dark-outline/70 hover:text-light-primary dark:hover:text-dark-primary'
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
          onClick={previewOnly ? (e) => e.preventDefault() : undefined}
          className={`group/cta inline-flex items-center justify-center gap-1 h-8 px-3 rounded-[8px] font-label text-[12px] leading-none font-medium whitespace-nowrap active:scale-[0.98] transition-[background-color,color,border-color,opacity,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-1 focus-visible:ring-offset-light-surface-container-low dark:focus-visible:ring-offset-dark-surface-container-low ${
            regState.isClosed
              ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 hover:text-light-primary dark:hover:text-dark-primary'
              : featuredAction
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90'
                : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary hover:opacity-90'
          }`}
        >
          <span>{!regState.isClosed && featuredAction ? 'Register Now' : 'View Details'}</span>
          <span
            className="material-symbols-outlined text-[14px] transition-transform duration-200 ease-out group-hover/cta:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover/cta:translate-x-0"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </Link>
      </footer>
    </article>
  );
}
