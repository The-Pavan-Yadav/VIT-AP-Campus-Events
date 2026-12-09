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

  const odText =
    event.odStatus === 'available'
      ? 'OD Provided'
      : event.odStatus === 'pending'
      ? 'OD Pending'
      : event.odStatus === 'not-confirmed'
      ? 'OD Not Confirmed'
      : 'No OD';

  return (
    <article
      className={
        slideMode
          ? 'w-full shrink-0 snap-center px-4 relative flex flex-col'
          : 'relative flex flex-col'
      }
    >
      <Link
        to={`/events/${event.id}`}
        className="block group focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none rounded-xl"
      >
        <div
          className={
            slideMode
              ? 'relative h-[248px] w-full rounded-xl overflow-hidden bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-center p-1.5'
              : 'relative aspect-[2/3] max-h-[460px] w-full rounded-xl overflow-hidden bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-center'
          }
        >
          <EventPosterImage
            src={event.posterUrl}
            alt={event.title}
            className="w-full h-full object-contain group-active:scale-[0.99] transition-transform duration-state-change"
          />
          <div className="absolute top-2.5 right-2.5">
            <OdBadge status={event.odStatus} compact overlay />
          </div>
        </div>

        {slideMode ? (
          <div className="pt-2 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5 font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                <span className="text-light-primary dark:text-dark-primary font-medium shrink-0">
                  {event.category}
                </span>
                <span>·</span>
                <span className="truncate">
                  {event.dateLabel.replace(' 2026', '')} · {event.timeLabel}
                </span>
              </div>
              <h3 className="font-title text-[15px] leading-5 font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                {event.title}
              </h3>
            </div>
            <span className="shrink-0 inline-flex items-center justify-center h-8 px-3 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[12px] font-medium">
              Register Now
            </span>
          </div>
        ) : (
          <div className="pt-2.5 flex items-start gap-3">
            <span className="w-9 h-9 shrink-0 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary font-mono text-[11px] font-semibold inline-flex items-center justify-center">
              {event.organizerInitials}
            </span>
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <h3 className="font-title text-[15px] leading-5 font-semibold text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                {event.title}
              </h3>
              <p className="font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {event.organizer} · {event.timeLabel} · {event.venue}
              </p>
              <p className="font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="text-light-primary dark:text-dark-primary font-medium">
                  {event.lifecycleStatus === 'Registration Closed'
                    ? 'Registration Closed'
                    : 'Registration Open'}
                </span>{' '}
                · {odText}
              </p>
            </div>
          </div>
        )}
      </Link>

      <button
        type="button"
        onClick={() => toggleBookmark(event.id)}
        aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
        aria-pressed={isSaved}
        className={`absolute top-2.5 ${
          slideMode ? 'left-6' : 'left-2.5'
        } z-10 w-8 h-8 rounded-full text-white inline-flex items-center justify-center active:scale-90 transition-all duration-state-change ${
          isSaved ? 'bg-light-primary dark:bg-dark-primary' : 'bg-black/50 hover:bg-black/70'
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
    </article>
  );
}
