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
}

export function DesktopEventCard({
  event,
  featuredAction = false,
  previewOnly = false,
}: DesktopEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const now = useIstClock();
  const isSaved = previewOnly ? false : savedEventIds.includes(event.id);
  const regState = getEventRegistrationState(event, now);
  const isCompleted = regState.status === 'completed';
  const showPosterFrame = !isCompleted && Boolean(event.posterUrl);
  const shortDeadline = event.registrationDeadline.split('·')[0].trim();
  const { entryFee, prizePool } = getEventMonetaryDetails(event);
  const compactMonetary = entryFee ? entryFee.display : prizePool ? `${prizePool} prize` : '';
  const dateTimeText = [event.dateLabel, event.timeLabel].filter(Boolean).join(' · ');

  return (
    <article className="w-full max-w-[260px] h-full bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline rounded-md overflow-hidden flex flex-col justify-between transition-colors duration-state-change ease-state-change">
      <div className="flex flex-col min-w-0">
        {showPosterFrame && (
          <Link
            to={`/events/${event.id}`}
            onClick={previewOnly ? (e) => e.preventDefault() : undefined}
            className="relative aspect-[2/3] w-full p-1.5 bg-light-surface-container dark:bg-dark-surface-container overflow-hidden border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center group"
          >
            <EventPosterImage
              src={event.posterUrl}
              alt={event.title}
              className="w-full h-full object-contain group-hover:scale-[1.01] transition-transform duration-surface-enter"
            />
          </Link>
        )}

        <div className={`${isCompleted ? 'p-3.5' : 'p-2.5'} flex flex-col gap-1.5 min-w-0`}>
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            {event.category ? (
              <span className="font-label text-[11px] leading-4 text-light-primary dark:text-dark-primary truncate">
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
              className="hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change"
            >
              <h3 className="font-title text-[13.5px] leading-[18px] font-semibold text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                {event.title}
              </h3>
            </Link>
          </header>

          {isCompleted && event.shortDescription && (
            <p className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant line-clamp-2">
              {event.shortDescription}
            </p>
          )}

          <div className="flex flex-col gap-1 pt-0.5 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
            {dateTimeText && (
              <div className="flex items-center gap-1 min-w-0">
                <span className="material-symbols-outlined text-[13px] shrink-0" aria-hidden="true">
                  calendar_today
                </span>
                <span className="font-mono text-[11px] leading-4 tabular-nums truncate">
                  {dateTimeText}
                </span>
              </div>
            )}
            {event.venue && (
              <div className="flex items-center gap-1 min-w-0">
                <span className="material-symbols-outlined text-[13px] shrink-0" aria-hidden="true">
                  location_on
                </span>
                <span className="font-body text-[11.5px] leading-4 truncate">{event.venue}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-1 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
              <OdBadge status={event.odStatus} compact />
              {(shortDeadline || compactMonetary) && (
                <div className="flex items-center gap-1 font-mono text-[10.5px] leading-4 tabular-nums truncate">
                  {shortDeadline && (
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {shortDeadline}
                    </span>
                  )}
                  {shortDeadline && compactMonetary && (
                    <span className="text-light-outline dark:text-dark-outline">·</span>
                  )}
                  {compactMonetary && (
                    <span
                      className={`truncate ${
                        entryFee?.isFree
                          ? 'text-success dark:text-dark-on-success-container font-medium'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {compactMonetary}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <footer className="px-2.5 py-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <button
          type="button"
          onClick={() => {
            if (!previewOnly) toggleBookmark(event.id);
          }}
          aria-disabled={previewOnly || undefined}
          aria-label={isSaved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
          aria-pressed={isSaved}
          className={`inline-flex items-center justify-center w-7 h-7 rounded border transition-all duration-state-change active:scale-95 ${
            isSaved
              ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[15px] ${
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
          className={`inline-flex items-center gap-1 h-7 px-3 rounded hover:opacity-90 transition-opacity duration-state-change ${
            regState.isClosed
              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant'
              : featuredAction
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary'
          }`}
        >
          <span className="font-label text-[11px] leading-4">
            {regState.isClosed
              ? regState.buttonLabel
              : featuredAction
                ? 'Register Now'
                : 'View Details'}
          </span>
          {!regState.isClosed && (
            <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
              arrow_forward
            </span>
          )}
        </Link>
      </footer>
    </article>
  );
}
