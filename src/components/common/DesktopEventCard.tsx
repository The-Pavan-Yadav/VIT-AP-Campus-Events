import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { LifecycleBadge } from './LifecycleBadge';
import { OdBadge } from './OdBadge';

interface DesktopEventCardProps {
  event: CampusEvent;
}

export function DesktopEventCard({ event }: DesktopEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const isSaved = savedEventIds.includes(event.id);

  return (
    <article className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-outline dark:hover:border-dark-outline rounded-md overflow-hidden flex flex-col justify-between transition-colors duration-state-change ease-state-change">
      <div className="flex flex-col">
        <Link
          to={`/events/${event.id}`}
          className="relative aspect-[2/3] bg-light-surface-container dark:bg-dark-surface-container overflow-hidden border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center group"
        >
          <EventPosterImage
            src={event.posterUrl}
            alt={event.title}
            className="w-full h-full object-contain group-hover:scale-[1.01] transition-transform duration-surface-enter"
          />
          <div className="absolute top-2.5 right-2.5">
            <OdBadge status={event.odStatus} compact overlay />
          </div>
        </Link>

        <div className="p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-sm">
            <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
              {event.category}
            </span>
            <LifecycleBadge status={event.lifecycleStatus} />
          </div>

          <header className="flex flex-col gap-gutter-xs">
            <Link
              to={`/events/${event.id}`}
              className="hover:text-light-primary dark:hover:text-dark-primary transition-colors duration-state-change"
            >
              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                {event.title}
              </h3>
            </Link>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {event.organizer}
            </p>
          </header>

          <div className="flex flex-col gap-gutter-xs pt-gutter-xs">
            <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                calendar_today
              </span>
              <span className="font-mono text-mono-md tabular-nums">
                {event.dateLabel} · {event.timeLabel}
              </span>
            </div>
            <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                location_on
              </span>
              <span className="font-body text-body-sm truncate">{event.venue}</span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
              <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                Closes {event.registrationDeadline.split('·')[0].trim()}
              </span>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                {event.prizeOrFee.split('·')[0].trim()}
              </span>
            </div>
          </div>
        </div>
      </div>

      <footer className="px-gutter-md py-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low">
        <button
          type="button"
          onClick={() => toggleBookmark(event.id)}
          aria-label={isSaved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
          aria-pressed={isSaved}
          className={`inline-flex items-center justify-center w-8 h-8 rounded border transition-all duration-state-change active:scale-95 ${
            isSaved
              ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary'
          }`}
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

        <Link
          to={`/events/${event.id}`}
          className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary hover:opacity-90 transition-opacity duration-state-change"
        >
          <span className="font-label text-label-md">View Details</span>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
      </footer>
    </article>
  );
}
