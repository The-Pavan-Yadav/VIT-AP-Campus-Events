import { Link } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventMonetaryDetails } from '../../lib/eventFormatting';
import { getEventRegistrationState } from '../../lib/eventLifecycle';
import { CampusEvent } from '../../types';
import { EventPosterImage } from './EventPosterImage';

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
  const shortDate = event.dateLabel.replace(/,?\s*20\d{2}$/, '');
  const { entryFee, prizePool } = getEventMonetaryDetails(event);
  const feeOrPrize = entryFee ? entryFee.display : prizePool || '';

  const odChip =
    event.odStatus === 'available'
      ? {
          label: 'OD',
          title: 'OD Available',
          cls: 'bg-light-success-container/85 dark:bg-dark-success-container/80 text-light-on-success-container dark:text-dark-on-success-container',
        }
      : event.odStatus === 'none'
        ? {
            label: 'No OD',
            title: 'No OD',
            cls: 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant',
          }
        : {
            label: 'OD?',
            title: 'OD Not Confirmed',
            cls: 'bg-light-warning-container/85 dark:bg-dark-warning-container/80 text-light-on-warning-container dark:text-dark-on-warning-container',
          };

  return (
    <article
      className={`${
        slideMode ? 'w-[54%] sm:w-[44%] shrink-0 snap-start' : 'w-full'
      } flex flex-col h-full rounded-[11px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant/90 dark:border-dark-outline-variant overflow-hidden transition-[border-color] duration-200 ease-out motion-reduce:transition-none`}
    >
      <Link
        to={`/events/${event.id}`}
        className="flex flex-col flex-1 group active:bg-light-surface-container-low/60 dark:active:bg-dark-surface-container-low/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary min-w-0 transition-colors duration-200 ease-out motion-reduce:transition-none"
      >
        {showPosterFrame ? (
          <div className="relative h-[168px] sm:h-[180px] w-full bg-light-surface-container/60 dark:bg-dark-surface-container/60 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-center p-1 overflow-hidden">
            <EventPosterImage
              src={event.posterUrl}
              alt={event.title}
              sizes="(max-width: 480px) 46vw, 220px"
              priority={priority}
              width={280}
              height={373}
              className="max-w-full max-h-full w-auto h-auto object-contain rounded-[6px] ring-1 ring-black/5 dark:ring-white/10 group-active:scale-[0.985] motion-reduce:group-active:scale-100"
            />
          </div>
        ) : (
          !isCompleted && (
            <div className="relative h-[168px] sm:h-[180px] w-full bg-light-surface-container/45 dark:bg-dark-surface-container/45 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-center p-1.5 overflow-hidden">
              <div className="w-full h-full rounded-[6px] bg-light-surface dark:bg-dark-surface/60 border border-dashed border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-primary dark:text-dark-primary">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    calendar_month
                  </span>
                </span>
                {event.category && (
                  <span className="font-label text-[10.5px] leading-3.5 font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant truncate max-w-full">
                    {event.category}
                  </span>
                )}
              </div>
            </div>
          )
        )}

        <div className={`${isCompleted ? 'p-2.5' : 'px-2 pt-2 pb-1.5'} flex-1 flex flex-col gap-1.5 min-w-0`}>
          {/* Row 1: Category left, date right */}
          {(event.category || shortDate) && (
            <div className="flex items-center justify-between gap-1.5 font-label text-[10.5px] leading-[14px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {event.category ? (
                <span className="text-light-primary dark:text-dark-primary font-medium truncate">
                  {event.category}
                </span>
              ) : (
                <span />
              )}
              {shortDate && <span className="shrink-0 tabular-nums font-normal">{shortDate}</span>}
            </div>
          )}

          {/* Row 2: Title (2 lines max, reserved height for row alignment) */}
          <h3 className="font-title text-[12.5px] leading-[16.5px] font-semibold tracking-[-0.01em] text-light-on-surface dark:text-dark-on-surface line-clamp-2 min-h-[33px]">
            {event.title}
          </h3>

          {/* Row 3: OD status + Registration status + Fee/Prize integrated cleanly */}
          <div className="mt-auto flex items-center justify-between gap-1 min-w-0 pt-0.5">
            <div className="flex items-center gap-1 min-w-0">
              <span
                title={odChip.title}
                className={`inline-flex items-center gap-0.5 px-1.5 py-[2px] rounded-full font-label text-[10px] leading-[13px] font-medium whitespace-nowrap shrink-0 ${odChip.cls}`}
              >
                {event.odStatus === 'available' && (
                  <span className="material-symbols-outlined text-[10px]" aria-hidden="true">
                    verified_user
                  </span>
                )}
                <span>{odChip.label}</span>
              </span>
              {feeOrPrize && (
                <span
                  className={`font-label text-[10.5px] leading-[13px] tabular-nums truncate ${
                    entryFee?.isFree
                      ? 'text-light-on-success-container dark:text-dark-on-success-container font-medium'
                      : entryFee
                        ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium'
                        : 'text-light-primary dark:text-dark-primary font-medium'
                  }`}
                >
                  {feeOrPrize}
                </span>
              )}
            </div>
            <span
              className={`shrink-0 font-label text-[10px] leading-[13px] font-medium whitespace-nowrap ${
                regState.isClosed
                  ? 'text-light-error dark:text-dark-error'
                  : regState.status === 'closing-soon'
                    ? 'text-light-on-warning-container dark:text-dark-on-warning-container'
                    : 'text-light-primary dark:text-dark-primary'
              }`}
            >
              {regState.shortLabel}
            </span>
          </div>
        </div>
      </Link>

      {/* Action row: compact bookmark left, View occupies remaining width */}
      <div className="px-2 pt-1.5 pb-2 border-t border-light-outline-variant/55 dark:border-dark-outline-variant/55 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => toggleBookmark(event.id)}
          aria-label={isSaved ? `Unsave ${event.title}` : `Save ${event.title}`}
          aria-pressed={isSaved}
          className={`relative shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-[8px] border active:scale-95 transition-[background-color,color,border-color,transform] duration-200 ease-out motion-reduce:transition-none after:absolute after:-inset-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
            isSaved
              ? 'border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
              : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant'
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
          data-card-cta="true"
          className={`relative flex-1 inline-flex items-center justify-center h-8 px-2.5 rounded-[8px] font-label text-[12px] leading-none font-medium whitespace-nowrap active:scale-[0.98] transition-[background-color,color,border-color,opacity,transform] duration-200 ease-out motion-reduce:transition-none after:absolute after:-inset-y-1 after:inset-x-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
            regState.isClosed
              ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
              : slideMode
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90'
                : 'bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary hover:opacity-90'
          }`}
        >
          {!regState.isClosed && slideMode ? 'Register' : 'View'}
        </Link>
      </div>
    </article>
  );
}
