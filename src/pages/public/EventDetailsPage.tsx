import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EventPosterImage } from '../../components/common/EventPosterImage';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { PosterLightboxModal } from '../../components/common/PosterLightboxModal';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useIstClock } from '../../hooks/useIstClock';
import { getEventMonetaryDetails } from '../../lib/eventFormatting';
import {
  calculateEventLifecycleStatus,
  getEventRegistrationState,
} from '../../lib/eventLifecycle';
import { isValidOrganizerValue } from '../../lib/firestoreData';

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const {
    events,
    pastEvents,
    eventsLoading,
    eventsError,
    savedEventIds,
    toggleBookmark,
    trackEventView,
    trackRegistrationClick,
    loadEventById,
    ensureCollectionLoaded,
    showToast,
  } = useAppState();
  const now = useIstClock();
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [posterZoomOpen, setPosterZoomOpen] = useState(false);

  const event = [...events, ...pastEvents].find((e) => e.id === id);
  const eventId = event?.id ?? '';
  const eventPublishState = event?.publishState;

  useEffect(() => {
    void ensureCollectionLoaded('events');
    if (id && !event && !eventsLoading) {
      void loadEventById(id);
    }
  }, [ensureCollectionLoaded, event, eventsLoading, id, loadEventById]);

  useEffect(() => {
    if (eventId && eventPublishState === 'Published') {
      trackEventView(eventId);
    }
  }, [eventId, eventPublishState, trackEventView]);

  if (!event) {
    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 md:px-gutter-lg py-gutter-xl">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline">
              {eventsLoading ? 'hourglass_top' : eventsError ? 'cloud_off' : 'event_busy'}
            </span>
            {eventsLoading ? (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Loading...
              </p>
            ) : (
              <>
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  {eventsError ? 'Unable to load event' : 'Event not found'}
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
                  {eventsError || 'This campus event may have been removed or is not yet published.'}
                </p>
              </>
            )}
            <Link
              to="/"
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Back to Campus Events
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  const isSaved = savedEventIds.includes(event.id);
  const liveLifecycleStatus = calculateEventLifecycleStatus(event, now);
  const regState = getEventRegistrationState(event, now);
  const { entryFee, prizePool } = getEventMonetaryDetails(event);
  const showPoster = Boolean(event.posterUrl) && liveLifecycleStatus !== 'Completed';

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Event link copied to clipboard', 'success');
    } catch {
      showToast('Link ready to share');
    }
  };

  const openOfficialRegistration = () => {
    if (!regState.canRegister) return;
    trackRegistrationClick(event.id);
    window.open(event.registrationUrl, '_blank', 'noopener,noreferrer');
    showToast('Opened official registration portal in a new tab', 'success');
  };

  const hasValidOrganizer = isValidOrganizerValue(event.organizer);
  const validOrganizerContacts = [
    event.organizerContactName,
    event.organizerEmail,
    event.organizerPhone,
  ].filter(isValidOrganizerValue);

  const dateTimeDisplay = [event.dateLabel, event.timeLabel].filter(Boolean).join(' · ');
  const hasAboutContent = Boolean(
    event.shortDescription?.trim() ||
      event.description?.trim() ||
      event.eligibility?.trim() ||
      event.minTeamSize ||
      event.maxTeamSize ||
      event.capacity,
  );

  const handleDownloadIcs = () => {
    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `SUMMARY:${event.title}`,
      ...(event.venue ? [`LOCATION:${event.venue}`] : []),
      `DESCRIPTION:${hasValidOrganizer ? `${event.organizer} - ` : ''}${event.odStatus}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ];
    const ics = icsLines.join('\n');
    const blob = new Blob([ics], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.id}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Calendar invite (.ics) downloaded', 'success');
  };

  const regStatusPillClass =
    regState.status === 'cancelled' || regState.status === 'closed'
      ? 'bg-light-error-container/75 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container border-light-error/25 dark:border-dark-error/25'
      : regState.status === 'completed'
        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
        : regState.status === 'closing-soon'
          ? 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border-warning/25'
          : 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-success/25';

  const essentialRows = (
    <div className="flex flex-col gap-3">
      {/* Registration Status */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70">
        <span className="font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Registration Status
        </span>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[11px] font-medium ${regStatusPillClass}`}
        >
          {regState.badgeLabel}
        </span>
      </div>

      {dateTimeDisplay && (
        <div className="flex items-start gap-2.5 text-light-on-surface dark:text-dark-on-surface">
          <span
            className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary mt-0.5 shrink-0"
            aria-hidden="true"
          >
            calendar_today
          </span>
          <div className="min-w-0">
            <span className="block font-label text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Date &amp; Time
            </span>
            <span className="font-mono text-[12.5px] leading-snug tabular-nums">
              {dateTimeDisplay}
            </span>
          </div>
        </div>
      )}

      {event.venue && (
        <div className="flex items-start gap-2.5 text-light-on-surface dark:text-dark-on-surface">
          <span
            className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary mt-0.5 shrink-0"
            aria-hidden="true"
          >
            location_on
          </span>
          <div className="min-w-0">
            <span className="block font-label text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Venue
            </span>
            <span className="font-body text-[13.5px] leading-snug">{event.venue}</span>
          </div>
        </div>
      )}

      {event.registrationDeadline && (
        <div className="flex items-start gap-2.5 text-light-on-surface dark:text-dark-on-surface">
          <span
            className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
              regState.isClosed
                ? 'text-light-error dark:text-dark-error'
                : 'text-light-primary dark:text-dark-primary'
            }`}
            aria-hidden="true"
          >
            schedule
          </span>
          <div className="min-w-0">
            <span className="block font-label text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Registration Deadline
            </span>
            <span
              className={`font-mono text-[12.5px] leading-snug tabular-nums ${
                regState.isClosed ? 'text-light-error dark:text-dark-error' : ''
              }`}
            >
              {event.registrationDeadline}
            </span>
          </div>
        </div>
      )}

      {/* Separated Entry Fee & Prize Pool */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 pt-2.5 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              confirmation_number
            </span>
            Entry Fee
          </span>
          <span
            className={`font-mono text-[13px] font-medium tabular-nums ${
              entryFee?.isFree
                ? 'text-success dark:text-dark-on-success-container'
                : entryFee
                  ? 'text-light-on-surface dark:text-dark-on-surface'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal'
            }`}
          >
            {entryFee ? entryFee.display : 'Not announced'}
          </span>
        </div>

        {prizePool && (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span
                className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              >
                emoji_events
              </span>
              Prize Pool
            </span>
            <span className="font-mono text-[13px] font-semibold tabular-nums text-light-primary dark:text-dark-primary">
              {prizePool}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-1">
          <span className="inline-flex items-center gap-2 font-label text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span
              className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              verified
            </span>
            OD Status
          </span>
          <OdBadge status={event.odStatus} compact />
        </div>
      </div>
    </div>
  );

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-3 md:px-gutter-lg py-3 md:py-5 flex flex-col gap-3 md:gap-5">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 md:gap-gutter-sm font-label text-[12px] md:text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0"
        >
          <Link
            to="/"
            className="hover:text-light-on-surface dark:hover:text-dark-on-surface inline-flex items-center gap-1 shrink-0"
          >
            <span className="material-symbols-outlined text-[15px] md:text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            Discover
          </Link>
          {event.category && (
            <>
              <span className="shrink-0">/</span>
              <span className="text-light-primary dark:text-dark-primary shrink-0">
                {event.category}
              </span>
            </>
          )}
          <span className="shrink-0">/</span>
          <span className="text-light-on-surface dark:text-dark-on-surface truncate">
            {event.title}
          </span>
        </nav>

        {/* Balanced 3-Column Desktop Layout: Left Poster · Middle Details · Right Sticky Registration */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 xl:gap-6 items-start">
          {/* Left Column: Complete Event Poster (omitted cleanly for completed / text-only events) */}
          {showPoster && (
            <div className="lg:col-span-3 lg:sticky lg:top-20">
              <button
                type="button"
                onClick={() => setPosterZoomOpen(true)}
                aria-label={`View full-screen poster for ${event.title}`}
                className="w-full max-w-[260px] sm:max-w-[290px] lg:max-w-none mx-auto rounded-xl lg:rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col group"
              >
                <div className="w-full aspect-[2/3] p-1.5 flex items-center justify-center overflow-hidden">
                  <EventPosterImage
                    src={event.posterUrl}
                    alt={event.title}
                    sizes="(max-width: 1024px) 290px, 300px"
                    className="w-full h-full object-contain group-hover:scale-[1.01] transition-transform duration-surface-enter"
                  />
                </div>
                <span className="w-full px-3 py-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[11px] inline-flex items-center justify-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    zoom_in
                  </span>
                  Tap poster to zoom
                </span>
              </button>
            </div>
          )}

          {/* Middle Column: Title, Organizer, Priority Badges, Description, Schedule & OD Info */}
          <div
            className={`${
              showPoster ? 'lg:col-span-5' : 'lg:col-span-8'
            } flex flex-col gap-3.5 md:gap-4 min-w-0`}
          >
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {event.category && (
                  <span className="font-label text-label-md font-medium text-light-primary dark:text-dark-primary">
                    {event.category}
                  </span>
                )}
                <LifecycleBadge status={liveLifecycleStatus} />
                <OdBadge status={event.odStatus} />
                {event.mode && (
                  <span className="px-2 py-0.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {event.mode}
                  </span>
                )}
              </div>

              <h1 className="font-headline text-headline-lg-mobile md:text-[28px] md:leading-[34px] font-semibold tracking-[-0.02em] text-light-on-surface dark:text-dark-on-surface">
                {event.title}
              </h1>

              {hasValidOrganizer && (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Organized by{' '}
                  <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {event.organizer}
                  </strong>
                </p>
              )}

              {/* Mobile / Tablet Priority Summary Card + Primary CTA (right below Title/Organizer) */}
              <div className="lg:hidden mt-1 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-3.5 flex flex-col gap-3">
                {essentialRows}

                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={!regState.canRegister}
                    onClick={openOfficialRegistration}
                    className="w-full h-10 px-4 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-all duration-state-change font-label text-[13px] font-medium inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span>
                      {regState.isUnavailable
                        ? regState.buttonLabel
                        : 'Register on Official Portal'}
                    </span>
                    {regState.canRegister && (
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        open_in_new
                      </span>
                    )}
                  </button>
                  {!regState.isUnavailable && !regState.hasExternalUrl && (
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      No registration link available yet. Please check organizer contact details below.
                    </p>
                  )}
                </div>
              </div>

              {event.tags && event.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {event.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* About the Event */}
            {hasAboutContent && (
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 md:p-5 flex flex-col gap-2.5">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  About the Event
                </h2>
                {event.shortDescription && (
                  <p className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface">
                    {event.shortDescription}
                  </p>
                )}
                {event.description && event.description !== event.shortDescription && (
                  <p className="font-body text-[15px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                    {event.description}
                  </p>
                )}

                {(event.eligibility || event.minTeamSize || event.maxTeamSize || event.capacity) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 mt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    {event.eligibility && (
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Eligibility
                        </span>
                        <span className="font-body text-body-sm">{event.eligibility}</span>
                      </div>
                    )}
                    {(event.minTeamSize || event.maxTeamSize) && (
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Team Size
                        </span>
                        <span className="font-mono text-mono-sm">
                          {event.minTeamSize && event.maxTeamSize
                            ? `${event.minTeamSize}–${event.maxTeamSize}`
                            : `${event.minTeamSize ?? event.maxTeamSize}`}{' '}
                          members
                        </span>
                      </div>
                    )}
                    {event.capacity && (
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Capacity
                        </span>
                        <span className="font-mono text-mono-sm">{event.capacity} seats/teams</span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Schedule & Rules */}
            {(event.schedule.length > 0 || event.rules.length > 0) && (
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 md:p-5 flex flex-col gap-3">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Schedule &amp; Rules
                </h2>
                {event.schedule.length > 0 && (
                  <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant border border-light-outline-variant dark:border-dark-outline-variant rounded">
                    {event.schedule.map((slot) => (
                      <div
                        key={slot.time + slot.title}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                      >
                        <div className="flex items-center gap-3">
                          {slot.time && (
                            <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums shrink-0">
                              {slot.time}
                            </span>
                          )}
                          <span className="font-title text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {slot.title}
                          </span>
                        </div>
                        {slot.detail && (
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {slot.detail}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {event.rules.length > 0 && (
                  <ul className="flex flex-col gap-1.5 pt-0.5 list-disc pl-5">
                    {event.rules.map((rule) => (
                      <li
                        key={rule}
                        className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                      >
                        {rule}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* On Duty (OD) Information & Organizer Contact */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 md:p-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  On Duty (OD) Status
                </h2>
                <OdBadge status={event.odStatus} />
              </div>

              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {event.odStatus === 'available'
                  ? 'On Duty (OD) is available for this event. Follow coordinator verification instructions at the venue.'
                  : event.odStatus === 'none'
                    ? 'On Duty (OD) is not provided for this event.'
                    : 'On Duty (OD) availability has not been confirmed yet. Check back or contact the organizers for updates.'}
              </p>

              {(validOrganizerContacts.length > 0 || event.officialAnnouncementUrl) && (
                <div className="pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
                  {validOrganizerContacts.length > 0 && (
                    <>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Organizer Contact
                      </span>
                      <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                        {validOrganizerContacts.join(' · ')}
                      </p>
                    </>
                  )}
                  {event.officialAnnouncementUrl && (
                    <a
                      href={event.officialAnnouncementUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline w-fit"
                    >
                      Official Announcement Link →
                    </a>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Sticky Registration, Date, Deadline, Fee & Quick Actions */}
          <aside className="lg:col-span-4 lg:sticky lg:top-20 flex flex-col gap-3">
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-xl lg:rounded-md p-4 lg:p-5 flex flex-col gap-4">
              <div className="hidden lg:block">{essentialRows}</div>

              <div className="flex flex-col gap-2.5 lg:pt-3 lg:border-t lg:border-light-outline-variant lg:dark:border-dark-outline-variant">
                <button
                  type="button"
                  onClick={() => {
                    if (regState.isUnavailable) return;
                    setRegisterModalOpen(true);
                  }}
                  disabled={regState.isUnavailable || !regState.hasExternalUrl}
                  className="hidden lg:inline-flex w-full h-10 items-center justify-center gap-1.5 px-4 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-all duration-state-change font-label text-label-lg disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>
                    {regState.isUnavailable ? regState.buttonLabel : 'Register on Official Portal'}
                  </span>
                  {regState.canRegister && (
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      open_in_new
                    </span>
                  )}
                </button>

                {!regState.isUnavailable && !regState.hasExternalUrl && (
                  <p className="hidden lg:block font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No registration link available yet. Please contact the organizer listed on this page.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => toggleBookmark(event.id)}
                    className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded border font-label text-label-md transition-colors duration-state-change ${
                      isSaved
                        ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60'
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
                    {isSaved ? 'Saved' : 'Save Event'}
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 font-label text-label-md transition-colors duration-state-change"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      share
                    </span>
                    Share
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-label text-label-md transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    calendar_add_on
                  </span>
                  Add to Calendar (.ics)
                </button>
              </div>
            </div>

            <Link
              to={`/report-issue?event=${encodeURIComponent(event.title)}`}
              className="inline-flex items-center justify-center gap-1.5 py-1.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                bug_report
              </span>
              Report an incorrect link, date, or OD detail
            </Link>
          </aside>
        </div>
      </div>

      <Modal
        open={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title={`Official Registration · ${event.title}`}
        subtitle={[hasValidOrganizer ? event.organizer : '', event.dateLabel].filter(Boolean).join(' · ')}
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {regState.isUnavailable
              ? 'Registration for this event is no longer available.'
              : regState.hasExternalUrl
                ? 'Registrations are completed directly on the organizer’s official portal. Opening the link logs an anonymous registration click and does not guarantee or confirm your seat.'
                : 'No external registration URL was provided for this event. Please contact the organizer listed on this page for registration instructions.'}
          </p>
          <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
            <span className="font-label text-label-md">OD Eligibility</span>
            <OdBadge status={event.odStatus} />
          </div>
          {regState.canRegister && (
            <div className="p-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant break-all">
              {event.registrationUrl}
            </div>
          )}
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setRegisterModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Close
            </button>
            {regState.canRegister && (
              <button
                type="button"
                onClick={() => {
                  openOfficialRegistration();
                  setRegisterModalOpen(false);
                }}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md inline-flex items-center gap-1.5"
              >
                <span>Open Registration Portal</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  open_in_new
                </span>
              </button>
            )}
          </div>
        </div>
      </Modal>

      <PosterLightboxModal
        open={posterZoomOpen}
        src={event.posterUrl}
        alt={event.title}
        onClose={() => setPosterZoomOpen(false)}
      />
    </PublicLayout>
  );
}
