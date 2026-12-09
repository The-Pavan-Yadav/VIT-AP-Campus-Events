import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';
import { OdBadge } from './OdBadge';

interface MobileEventCardProps {
  event: CampusEvent;
  slideMode?: boolean;
}

export function MobileEventCard({ event, slideMode = false }: MobileEventCardProps) {
  const { savedEventIds, toggleBookmark } = useAppState();
  const isSaved = savedEventIds.includes(event.id);
  const shortDate = event.dateLabel.replace(/,?\s*20\d{2}$/, '');

  if (slideMode) {
    return (
      <article className="w-[86%] sm:w-[82%] shrink-0 snap-start relative flex flex-col rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-2 shadow-xs">
        <Link
          to={`/events/${event.id}`}
          className="flex flex-col gap-2 group focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none rounded-lg"
        >
          <div className="relative h-[172px] sm:h-[192px] w-full rounded-lg overflow-hidden bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-center p-1">
            <EventPosterImage
              src={event.posterUrl}
              alt={event.title}
              className="w-full h-full object-contain group-active:scale-[0.99] transition-transform duration-state-change"
            />
            <div className="absolute top-1.5 right-1.5">
              <OdBadge status={event.odStatus} compact overlay />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
              <div className="flex items-center gap-1 font-mono text-[10px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                <span className="text-light-primary dark:text-dark-primary font-medium shrink-0">
                  {event.category}
                </span>
                <span>·</span>
                <span className="truncate">{shortDate}</span>
                {event.venue && (
                  <>
                    <span>·</span>
                    <span className="truncate">{event.venue}</span>
                  </>
                )}
              </div>
              <h3 className="font-title text-[13px] sm:text-[14px] leading-[17px] font-semibold text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                {event.title}
              </h3>
            </div>
            <span className="shrink-0 inline-flex items-center justify-center h-7 px-2.5 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[11px] font-medium whitespace-nowrap">
              Register Now
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => toggleBookmark(event.id)}
          aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
          aria-pressed={isSaved}
          className={`absolute top-3.5 left-3.5 z-10 w-7 h-7 rounded-full text-white inline-flex items-center justify-center active:scale-90 transition-all duration-state-change ${
            isSaved ? 'bg-light-primary dark:bg-dark-primary' : 'bg-black/55 hover:bg-black/75'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[14px] ${
              isSaved ? 'material-symbols-filled' : ''
            }`}
            aria-hidden="true"
          >
            bookmark
          </span>
        </button>
      </article>
    );
  }

  return (
    <article className="relative flex flex-col h-full rounded-xl bg-light-surface dark:bg-dark-surface border border-light-outline-variant/80 dark:border-dark-outline-variant/80 overflow-hidden shadow-2xs">
      <Link
        to={`/events/${event.id}`}
        className="flex flex-col flex-1 group focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
      >
        <div className="relative h-[164px] sm:h-[184px] w-full bg-light-surface-container dark:bg-dark-surface-container border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex items-center justify-center p-1 overflow-hidden">
          <EventPosterImage
            src={event.posterUrl}
            alt={event.title}
            className="w-full h-full object-contain group-active:scale-[0.99] transition-transform duration-state-change"
          />
        </div>

        <div className="p-2 flex-1 flex flex-col justify-between gap-1.5 min-w-0">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center justify-between gap-1 font-mono text-[10px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="text-light-primary dark:text-dark-primary font-medium truncate">
                {event.category}
              </span>
              <span className="shrink-0 tabular-nums">{shortDate}</span>
            </div>

            <h3 className="font-title text-[12px] sm:text-[13px] leading-[16px] font-semibold text-light-on-surface dark:text-dark-on-surface line-clamp-2">
              {event.title}
            </h3>
          </div>

          <div className="flex flex-col gap-1 pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <OdBadge status={event.odStatus} compact />
              <span
                className={`shrink-0 font-mono text-[9.5px] font-medium ${
                  event.lifecycleStatus === 'Registration Closed'
                    ? 'text-light-error dark:text-dark-error'
                    : 'text-light-primary dark:text-dark-primary'
                }`}
              >
                {event.lifecycleStatus === 'Registration Closed' ? 'Closed' : 'Open'}
              </span>
            </div>
            <span className="font-body text-[10px] leading-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {event.venue || event.organizer}
            </span>
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={() => toggleBookmark(event.id)}
        aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
        aria-pressed={isSaved}
        className={`absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full text-white inline-flex items-center justify-center active:scale-90 transition-all duration-state-change ${
          isSaved ? 'bg-light-primary dark:bg-dark-primary' : 'bg-black/55 hover:bg-black/75'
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
    </article>
  );
}
