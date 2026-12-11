import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EventPosterImage } from '../../components/common/EventPosterImage';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { PosterLightboxModal } from '../../components/common/PosterLightboxModal';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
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
    showToast,
  } = useAppState();
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [posterZoomOpen, setPosterZoomOpen] = useState(false);

  const event = [...events, ...pastEvents].find((e) => e.id === id);
  const eventId = event?.id ?? '';
  const eventPublishState = event?.publishState;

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
  const hasExternalRegistration = /^https?:\/\//i.test((event.registrationUrl || '').trim());
  const isRegistrationUnavailable =
    event.lifecycleStatus === 'Registration Closed' ||
    event.lifecycleStatus === 'Completed' ||
    event.lifecycleStatus === 'Cancelled';

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Event link copied to clipboard', 'success');
    } catch {
      showToast('Link ready to share');
    }
  };

  const hasValidOrganizer = isValidOrganizerValue(event.organizer);
  const validOrganizerContacts = [
    event.organizerContactName,
    event.organizerEmail,
    event.organizerPhone,
  ].filter(isValidOrganizerValue);

  const dateTimeDisplay = [event.dateLabel, event.timeLabel].filter(Boolean).join(' · ');
  const odTimeSlotsDisplay = event.odTimeSlots?.trim() || dateTimeDisplay;
  const hasAboutContent = Boolean(
    event.shortDescription?.trim() ||
      event.description?.trim() ||
      event.eligibility?.trim() ||
      event.minTeamSize ||
      event.maxTeamSize ||
      event.capacity,
  );
  const hasSidebarDetails = Boolean(
    dateTimeDisplay || event.venue || event.registrationDeadline || event.prizeOrFee,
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

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-3 md:px-gutter-lg py-3 md:py-gutter-lg flex flex-col gap-3 md:gap-gutter-lg">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 md:gap-gutter-sm font-label text-[12px] md:text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
          <Link to="/" className="hover:text-light-on-surface dark:hover:text-dark-on-surface inline-flex items-center gap-1 shrink-0">
            <span className="material-symbols-outlined text-[15px] md:text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            Discover
          </Link>
          {event.category && (
            <>
              <span className="shrink-0">/</span>
              <span className="text-light-primary dark:text-dark-primary shrink-0">{event.category}</span>
            </>
          )}
          <span className="shrink-0">/</span>
          <span className="text-light-on-surface dark:text-dark-on-surface truncate">{event.title}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-gutter-lg items-start">
          {/* Left Column: Poster + Narrative + Schedule + OD Info */}
          <div className="lg:col-span-8 flex flex-col gap-3.5 md:gap-gutter-lg min-w-0">
            <button
              type="button"
              onClick={() => event.posterUrl && setPosterZoomOpen(true)}
              disabled={!event.posterUrl}
              aria-label={event.posterUrl ? `View full-screen poster for ${event.title}` : event.title}
              className="w-full max-w-[260px] sm:max-w-[300px] md:max-w-[360px] mx-auto lg:mx-0 rounded-xl md:rounded-md overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex flex-col group disabled:cursor-default"
            >
              <div className="w-full aspect-[2/3] p-1.5 md:p-2 flex items-center justify-center overflow-hidden">
                <EventPosterImage
                  src={event.posterUrl}
                  alt={event.title}
                  sizes="(max-width: 768px) 300px, 360px"
                  className="w-full h-full object-contain group-hover:scale-[1.01] transition-transform duration-surface-enter"
                />
              </div>
              {event.posterUrl && (
                <span className="w-full px-3 py-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-[11px] inline-flex items-center justify-center gap-1.5">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    zoom_in
                  </span>
                  Tap poster to zoom full screen
                </span>
              )}
            </button>

            <div className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center gap-gutter-sm">
                {event.category && (
                  <span className="font-label text-label-md text-light-primary dark:text-dark-primary">
                    {event.category}
                  </span>
                )}
                <LifecycleBadge status={event.lifecycleStatus} />
                <OdBadge status={event.odStatus} />
                {event.mode && (
                  <span className="px-gutter-sm py-0.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {event.mode}
                  </span>
                )}
              </div>

              <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                {event.title}
              </h1>

              {hasValidOrganizer && (
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Organized by <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">{event.organizer}</strong>
                </p>
              )}

              <div className="lg:hidden flex flex-col gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={isRegistrationUnavailable || !hasExternalRegistration}
                  onClick={() => {
                    if (isRegistrationUnavailable || !hasExternalRegistration) return;
                    trackRegistrationClick(event.id);
                    window.open(event.registrationUrl, '_blank', 'noopener,noreferrer');
                    showToast('Opened official registration portal in a new tab', 'success');
                  }}
                  className="w-full h-10 px-4 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-all duration-state-change font-label text-[13px] font-medium inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span>
                    {isRegistrationUnavailable
                      ? event.lifecycleStatus === 'Cancelled'
                        ? 'Event Cancelled'
                        : event.lifecycleStatus === 'Completed'
                          ? 'Event Completed'
                          : 'Registration Closed'
                      : 'Register on Official Portal'}
                  </span>
                  {!isRegistrationUnavailable && hasExternalRegistration && (
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      open_in_new
                    </span>
                  )}
                </button>
                {!isRegistrationUnavailable && !hasExternalRegistration && (
                  <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No registration link available yet. Please check the organizer contact details below.
                  </p>
                )}
              </div>

              {event.tags && event.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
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
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 md:p-gutter-lg flex flex-col gap-2.5 md:gap-gutter-sm">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  About the Event
                </h2>
                {event.shortDescription && (
                  <p className="font-body text-body-md font-medium text-light-on-surface dark:text-dark-on-surface">
                    {event.shortDescription}
                  </p>
                )}
                {event.description && event.description !== event.shortDescription && (
                  <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {event.description}
                  </p>
                )}

                {(event.eligibility || event.minTeamSize || event.maxTeamSize || event.capacity) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm pt-gutter-sm mt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant">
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
              <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  Schedule &amp; Rules
                </h2>
                {event.schedule.length > 0 && (
                  <div className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant border border-light-outline-variant dark:border-dark-outline-variant rounded">
                    {event.schedule.map((slot) => (
                      <div
                        key={slot.time + slot.title}
                        className="p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs"
                      >
                        <div className="flex items-center gap-gutter-md">
                          {slot.time && (
                            <span className="font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums shrink-0">
                              {slot.time}
                            </span>
                          )}
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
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
                  <ul className="flex flex-col gap-gutter-xs pt-gutter-xs list-disc pl-5">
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

            {/* On Duty (OD) Information */}
            <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  On Duty (OD) Information
                </h2>
                <OdBadge status={event.odStatus} />
              </div>

              {(event.odAuthority || odTimeSlotsDisplay) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  {event.odAuthority && (
                    <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
                      <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Approval Authority
                      </span>
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                        {event.odAuthority}
                      </span>
                    </div>
                  )}
                  {odTimeSlotsDisplay && (
                    <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant">
                      <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Covered Time Slots
                      </span>
                      <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {odTimeSlotsDisplay}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {(event.odConfirmationSource || event.odEligibilityConditions || event.odNotes) && (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {event.odConfirmationSource && (
                    <>
                      <strong>Confirmation Source:</strong> {event.odConfirmationSource}.{' '}
                    </>
                  )}
                  {event.odEligibilityConditions && (
                    <>
                      <strong>Eligibility:</strong> {event.odEligibilityConditions}.{' '}
                    </>
                  )}
                  {event.odNotes}
                </p>
              )}

              {(event.odApplicationUrl || event.odApplicationDeadline) && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                  {event.odApplicationDeadline && (
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      OD Deadline: {event.odApplicationDeadline.replace('T', ' · ')}
                    </span>
                  )}
                  {event.odApplicationUrl && (
                    <a
                      href={event.odApplicationUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline inline-flex items-center gap-1"
                    >
                      Open OD Application Form
                      <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                    </a>
                  )}
                </div>
              )}

              {(validOrganizerContacts.length > 0 || event.officialAnnouncementUrl) && (
                <div className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1">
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

          {/* Right Sidebar: Registration & Quick Actions */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 flex flex-col gap-gutter-md">
            <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              {hasSidebarDetails && (
                <div className="flex flex-col gap-gutter-sm">
                  {dateTimeDisplay && (
                    <div className="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                      <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                        calendar_today
                      </span>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Date &amp; Time
                        </span>
                        <span className="font-mono text-mono-md tabular-nums">
                          {dateTimeDisplay}
                        </span>
                      </div>
                    </div>
                  )}

                  {event.venue && (
                    <div className="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                      <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                        location_on
                      </span>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Venue
                        </span>
                        <span className="font-body text-body-md">{event.venue}</span>
                      </div>
                    </div>
                  )}

                  {event.registrationDeadline && (
                    <div className="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                      <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                        schedule
                      </span>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Registration Deadline
                        </span>
                        <span className="font-mono text-mono-md tabular-nums">
                          {event.registrationDeadline}
                        </span>
                      </div>
                    </div>
                  )}

                  {event.prizeOrFee && (
                    <div className="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface">
                      <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary">
                        verified
                      </span>
                      <div>
                        <span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Prize Pool / Entry Fee
                        </span>
                        <span className="font-mono text-mono-md tabular-nums">{event.prizeOrFee}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div
                className={`flex flex-col gap-gutter-sm ${
                  hasSidebarDetails
                    ? 'pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant'
                    : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => setRegisterModalOpen(true)}
                  disabled={isRegistrationUnavailable}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity duration-state-change font-label text-label-lg disabled:opacity-40"
                >
                  {event.lifecycleStatus === 'Cancelled'
                    ? 'Event Cancelled'
                    : event.lifecycleStatus === 'Completed'
                    ? 'Event Completed'
                    : event.lifecycleStatus === 'Registration Closed'
                    ? 'Registration Closed'
                    : 'Register on Official Portal'}
                </button>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => toggleBookmark(event.id)}
                    className={`inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded border font-label text-label-md transition-colors duration-state-change ${
                      isSaved
                        ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[16px] ${
                        isSaved ? 'material-symbols-filled' : ''
                      }`}
                    >
                      bookmark
                    </span>
                    {isSaved ? 'Saved' : 'Save Event'}
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline font-label text-label-md"
                  >
                    <span className="material-symbols-outlined text-[16px]">share</span>
                    Share
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-label text-label-md"
                >
                  <span className="material-symbols-outlined text-[18px]">calendar_add_on</span>
                  Add to Calendar (.ics)
                </button>
              </div>
            </div>

            <Link
              to={`/report-issue?event=${encodeURIComponent(event.title)}`}
              className="inline-flex items-center justify-center gap-gutter-xs py-gutter-sm font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
            >
              <span className="material-symbols-outlined text-[16px]">bug_report</span>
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
            {hasExternalRegistration
              ? 'Registrations are completed directly on the organizer’s official portal. Opening the link logs an anonymous registration click and does not guarantee or confirm your seat.'
              : 'No external registration URL was provided for this event. Please contact the organizer listed on this page for registration instructions.'}
          </p>
          <div className="p-gutter-md rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
            <span className="font-label text-label-md">OD Eligibility</span>
            <OdBadge status={event.odStatus} />
          </div>
          {hasExternalRegistration && (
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
            {hasExternalRegistration && (
              <button
                type="button"
                onClick={() => {
                  trackRegistrationClick(event.id);
                  window.open(event.registrationUrl, '_blank', 'noopener,noreferrer');
                  showToast('Opened official registration portal in a new tab', 'success');
                  setRegisterModalOpen(false);
                }}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md inline-flex items-center gap-1.5"
              >
                <span>Open Registration Portal</span>
                <span className="material-symbols-outlined text-[16px]">open_in_new</span>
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
