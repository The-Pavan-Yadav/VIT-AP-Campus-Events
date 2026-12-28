import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
  buildEventIcsContent,
  calculateEventLifecycleStatus,
  formatEventDateRange,
  formatEventDateTimeText,
  formatIstDisplayDate,
  getEventRegistrationState,
} from '../../lib/eventLifecycle';
import { isValidOrganizerValue } from '../../lib/firestoreData';

function normalizeRuleForComparison(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/^eligibility\s*:\s*/i, '')
    .replace(/[.\s]+$/g, '')
    .replace(/\s+/g, ' ');
}

function MobileAccordion({
  id,
  title,
  defaultOpen = false,
  children,
}: {
  id: string;
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = `mobile-acc-${id}`;

  return (
    <div className="border-t border-light-outline-variant dark:border-dark-outline-variant">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 py-3 pr-0.5 text-left font-title text-[14px] leading-5 font-semibold text-light-on-surface dark:text-dark-on-surface active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 rounded-sm"
      >
        <span>{title}</span>
        <span
          aria-hidden="true"
          className={`material-symbols-outlined text-[20px] text-light-on-surface dark:text-dark-on-surface shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
            open ? 'rotate-180' : 'rotate-0'
          }`}
        >
          expand_more
        </span>
      </button>
      <div
        id={panelId}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="pb-3.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

function formatMobileTimeOnly(value?: string): string {
  if (!value) return '';
  const trimmed = value.trim();
  const isoMatch = trimmed.match(/T(\d{2}):(\d{2})/);
  if (isoMatch) {
    const h24 = Number(isoMatch[1]);
    const min = isoMatch[2];
    const ampm = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${min} ${ampm} IST`;
  }
  if (/^\d{1,2}:\d{2}/.test(trimmed)) {
    return /IST/i.test(trimmed) ? trimmed : `${trimmed} IST`;
  }
  return trimmed;
}

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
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
    if (eventsLoading) {
      return (
        <PublicLayout>
          <div className="max-w-7xl mx-auto px-3.5 md:px-gutter-lg pt-3.5 pb-20 md:py-6 min-h-[75dvh]" aria-busy="true" aria-label="Loading event details">
            <div className="h-4 w-48 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none mb-4" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 xl:gap-6 items-start">
              <div className="lg:col-span-3">
                <div className="w-full max-w-[216px] sm:max-w-[250px] lg:max-w-none mx-auto aspect-[2/3] rounded-md bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 border border-light-outline-variant dark:border-dark-outline-variant animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="lg:col-span-5 flex flex-col gap-3">
                <div className="h-5 w-40 rounded-full bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                <div className="h-8 w-5/6 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                <div className="h-4 w-1/2 rounded bg-light-surface-container-high/70 dark:bg-dark-surface-container-high/60 animate-pulse motion-reduce:animate-none" />
                <div className="h-52 w-full rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant animate-pulse motion-reduce:animate-none" />
                <div className="h-36 w-full rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant animate-pulse motion-reduce:animate-none" />
              </div>
              <div className="hidden lg:block lg:col-span-4">
                <div className="h-72 w-full rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant animate-pulse motion-reduce:animate-none" />
              </div>
            </div>
          </div>
        </PublicLayout>
      );
    }

    return (
      <PublicLayout>
        <div className="max-w-3xl mx-auto px-4 md:px-gutter-lg py-gutter-xl min-h-[60dvh]">
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl text-center flex flex-col items-center gap-gutter-md shadow-[0_1px_2px_rgba(24,24,27,0.04)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]">
            <span className="material-symbols-outlined text-[36px] text-light-outline dark:text-dark-outline" aria-hidden="true">
              {eventsError ? 'cloud_off' : 'event_busy'}
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {eventsError ? 'Unable to load event' : 'Event not found'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-md">
              {eventsError || 'This campus event may have been removed or is not yet published.'}
            </p>
            <Link
              to="/"
              className="px-gutter-md py-gutter-sm rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-90 transition-opacity duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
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
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: event.title, url: window.location.href });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('Event link copied to clipboard', 'success');
    } catch {
      showToast('Link ready to share');
    }
  };

  const handleMobileBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const openOfficialRegistration = () => {
    if (!regState.canRegister) return;
    trackRegistrationClick(event.id);
    window.open(event.registrationUrl, '_blank', 'noopener,noreferrer');
    showToast('Opened official registration portal in a new tab', 'success');
  };

  const hasValidOrganizer = isValidOrganizerValue(event.organizer);
  const hasContactName = isValidOrganizerValue(event.organizerContactName);
  const hasContactEmail = isValidOrganizerValue(event.organizerEmail);
  const hasContactPhone = isValidOrganizerValue(event.organizerPhone);
  const hasOrganizerSection = Boolean(
    hasValidOrganizer ||
      hasContactName ||
      hasContactEmail ||
      hasContactPhone ||
      event.officialAnnouncementUrl,
  );

  const dateRange = formatEventDateRange(event);
  const dateTimeDisplay = formatEventDateTimeText(event, { includeEndTime: true });
  const normalizedEligibility = event.eligibility
    ? normalizeRuleForComparison(event.eligibility)
    : '';
  const distinctRules = event.rules.filter((rule) => {
    const trimmed = rule.trim();
    if (!trimmed) return false;
    if (!normalizedEligibility) return true;
    return normalizeRuleForComparison(trimmed) !== normalizedEligibility;
  });
  const hasTeamSize = Boolean(event.minTeamSize || event.maxTeamSize);
  const hasCapacity = Boolean(event.capacity);
  const hasAboutContent = Boolean(
    event.shortDescription?.trim() ||
      event.description?.trim() ||
      event.eligibility?.trim() ||
      hasTeamSize ||
      hasCapacity,
  );

  const handleDownloadIcs = () => {
    const ics = buildEventIcsContent(event);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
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
      ? 'bg-light-error-container/80 dark:bg-dark-error-container/70 text-light-on-error-container dark:text-dark-on-error-container border-light-error/25 dark:border-dark-error/25'
      : regState.status === 'completed'
        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
        : regState.status === 'closing-soon'
          ? 'bg-light-warning-container/80 dark:bg-dark-warning-container/80 text-light-on-warning-container dark:text-dark-on-warning-container border-warning/25 dark:border-dark-on-warning-container/25'
          : 'bg-light-success-container/80 dark:bg-dark-success-container/80 text-light-on-success-container dark:text-dark-on-success-container border-success/20 dark:border-dark-on-success-container/20';

  const odPanelClass =
    event.odStatus === 'available'
      ? 'bg-light-success-container/40 dark:bg-dark-success-container/30 border-success/25 dark:border-dark-on-success-container/25'
      : event.odStatus === 'none'
        ? 'bg-light-surface-container/60 dark:bg-dark-surface-container/60 border-light-outline-variant dark:border-dark-outline-variant'
        : 'bg-light-warning-container/40 dark:bg-dark-warning-container/30 border-warning/25 dark:border-dark-on-warning-container/25';

  const odIconColorClass =
    event.odStatus === 'available'
      ? 'text-success dark:text-dark-on-success-container'
      : event.odStatus === 'none'
        ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
        : 'text-warning dark:text-dark-on-warning-container';

  const cardSurfaceClass =
    'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-[0_1px_2px_rgba(24,24,27,0.04),0_1px_1px_rgba(24,24,27,0.02)] dark:shadow-[0_1px_2px_rgba(0,0,0,0.32)]';

  const essentialRows = (
    <div className="flex flex-col gap-3">
      {/* Registration Status */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70">
        <span className="font-label text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Registration
        </span>
        <span
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[11px] font-medium whitespace-nowrap ${regStatusPillClass}`}
        >
          {regState.status === 'closing-soon' && (
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-warning dark:bg-dark-on-warning-container" />
          )}
          {regState.status === 'open' && (
            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-success dark:bg-dark-on-success-container" />
          )}
          {regState.badgeLabel}
        </span>
      </div>

      {dateTimeDisplay && (
        <div className="flex items-start gap-2.5 text-light-on-surface dark:text-dark-on-surface">
          <span
            className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary mt-0.5 shrink-0"
            aria-hidden="true"
          >
            calendar_today
          </span>
          <div className="min-w-0">
            <span className="block font-label text-[11px] leading-4 uppercase tracking-[0.04em] text-light-outline dark:text-dark-outline">
              Date &amp; Time
            </span>
            <span className="font-mono text-[12.5px] leading-snug tabular-nums font-medium">
              {dateTimeDisplay}
            </span>
          </div>
        </div>
      )}

      {event.venue && (
        <div className="flex items-start gap-2.5 text-light-on-surface dark:text-dark-on-surface">
          <span
            className="material-symbols-outlined text-[17px] text-light-primary dark:text-dark-primary mt-0.5 shrink-0"
            aria-hidden="true"
          >
            location_on
          </span>
          <div className="min-w-0">
            <span className="block font-label text-[11px] leading-4 uppercase tracking-[0.04em] text-light-outline dark:text-dark-outline">
              Venue
            </span>
            <span className="font-body text-[13.5px] leading-snug">{event.venue}</span>
          </div>
        </div>
      )}

      {event.registrationDeadline && (
        <div className="flex items-start gap-2.5 text-light-on-surface dark:text-dark-on-surface">
          <span
            className={`material-symbols-outlined text-[17px] mt-0.5 shrink-0 ${
              regState.isClosed
                ? 'text-light-error dark:text-dark-error'
                : regState.status === 'closing-soon'
                  ? 'text-warning dark:text-dark-on-warning-container'
                  : 'text-light-primary dark:text-dark-primary'
            }`}
            aria-hidden="true"
          >
            schedule
          </span>
          <div className="min-w-0">
            <span className="block font-label text-[11px] leading-4 uppercase tracking-[0.04em] text-light-outline dark:text-dark-outline">
              Registration Deadline
            </span>
            <span
              className={`font-mono text-[12.5px] leading-snug tabular-nums font-medium ${
                regState.isClosed
                  ? 'text-light-error dark:text-dark-error'
                  : regState.status === 'closing-soon'
                    ? 'text-warning dark:text-dark-on-warning-container'
                    : ''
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
              className="material-symbols-outlined text-[16px] text-light-outline dark:text-dark-outline"
              aria-hidden="true"
            >
              confirmation_number
            </span>
            Entry Fee
          </span>
          <span
            className={`font-mono text-[13px] font-medium tabular-nums ${
              entryFee?.isFree
                ? 'text-success dark:text-dark-on-success-container font-semibold'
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
                className="material-symbols-outlined text-[16px] text-light-outline dark:text-dark-outline"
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
      </div>
    </div>
  );

  const mobileStartTime =
    formatMobileTimeOnly(event.startDateTime) || formatMobileTimeOnly(event.timeLabel);
  const mobileEndTime = formatMobileTimeOnly(event.endDateTime);
  const mobileOdTitle =
    event.odStatus === 'available'
      ? 'OD Available'
      : event.odStatus === 'none'
        ? 'No OD'
        : 'OD Not Confirmed';
  const mobileOdSubtext =
    event.odStatus === 'available'
      ? 'Follow the organizer’s instructions at the venue to record your attendance.'
      : event.odStatus === 'none'
        ? 'On Duty (OD) is not provided for this event.'
        : 'On Duty (OD) availability has not been confirmed yet. Contact the organizer for updates.';
  const mobileLifecycleColorClass =
    liveLifecycleStatus === 'Completed'
      ? 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
      : liveLifecycleStatus === 'Closing Soon'
        ? 'text-warning dark:text-dark-on-warning-container'
        : liveLifecycleStatus === 'Registration Closed' || liveLifecycleStatus === 'Cancelled'
          ? 'text-light-error dark:text-dark-error'
          : 'text-[#086C43] dark:text-[#98EEC2]';
  const mobileOdBoxClass =
    event.odStatus === 'available'
      ? 'bg-[#D7FCE9] dark:bg-[#0D3427] border-[#098050] dark:border-[#267954] text-[#086C43] dark:text-[#98EEC2]'
      : event.odStatus === 'none'
        ? 'bg-light-surface-container/70 dark:bg-dark-surface-container/70 border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
        : 'bg-light-warning-container/45 dark:bg-dark-warning-container/30 border-warning/35 dark:border-dark-on-warning-container/35 text-light-on-warning-container dark:text-dark-on-warning-container';
  const mobileScheduleStartLabel = dateRange.startIso
    ? formatIstDisplayDate(dateRange.startIso).dateLabel
    : '';
  const mobileScheduleEndLabel = dateRange.endIso
    ? formatIstDisplayDate(dateRange.endIso).dateLabel
    : '';
  const mobileHasDerivedSchedule =
    event.schedule.length === 0 &&
    Boolean(mobileScheduleStartLabel && (mobileStartTime || dateRange.isMultiDay));
  const mobileHasSchedule = event.schedule.length > 0 || mobileHasDerivedSchedule;
  const mobileBottomSubline =
    liveLifecycleStatus === 'Completed'
      ? 'Event completed'
      : liveLifecycleStatus === 'Cancelled'
        ? 'Event cancelled'
        : regState.status === 'closed'
          ? 'Registration closed'
          : [
              event.odStatus === 'available'
                ? 'OD Available'
                : event.odStatus === 'none'
                  ? 'No OD'
                  : 'OD Not Confirmed',
              event.mode ? event.mode.split('(')[0].trim() : '',
            ]
              .filter(Boolean)
              .join(' · ');

  return (
    <PublicLayout hideHeaderOnMobile hideBottomNavOnMobile hideFooterOnMobile>
      {/* DEDICATED MOBILE EVENT DETAILS VIEW (matches approved reference spec; md+ desktop unchanged below) */}
      <div className="md:hidden min-h-[100dvh] flex flex-col bg-light-background dark:bg-dark-background text-light-on-surface dark:text-dark-on-surface">
        {/* 01. Dedicated Sticky Mobile Header */}
        <header
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
          className="sticky top-0 z-30 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant"
        >
          <div className="max-w-[500px] mx-auto px-4 min-h-[56px] flex items-center gap-0.5">
            <button
              type="button"
              onClick={handleMobileBack}
              aria-label="Back"
              className="w-11 h-11 -ml-[9px] inline-flex items-center justify-center rounded-full text-light-on-surface dark:text-dark-on-surface active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <strong className="flex-1 ml-0.5 font-title text-[14px] font-semibold tracking-[-0.01em] text-light-on-surface dark:text-dark-on-surface truncate">
              Event Details
            </strong>
            <button
              type="button"
              aria-pressed={isSaved}
              aria-label={isSaved ? 'Remove from saved events' : 'Save event'}
              onClick={() => toggleBookmark(event.id)}
              className={`w-11 h-11 inline-flex items-center justify-center rounded-full active:opacity-70 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                isSaved
                  ? 'text-[#850E2A] dark:text-[#FF91A7]'
                  : 'text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[21px] ${
                  isSaved ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                bookmark
              </span>
            </button>
            <button
              type="button"
              aria-label="Share event"
              onClick={() => void handleShare()}
              className="w-11 h-11 -mr-[10px] inline-flex items-center justify-center rounded-full text-light-on-surface dark:text-dark-on-surface active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
                share
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="w-full max-w-[500px] mx-auto px-4 pb-[calc(88px+env(safe-area-inset-bottom,0px))] flex-1">
          {/* 02. Centered Portrait Poster */}
          {showPoster && (
            <button
              type="button"
              onClick={() => setPosterZoomOpen(true)}
              aria-label={`View full poster for ${event.title}`}
              className="relative grid place-items-center w-[min(51vw,224px)] mx-auto mt-3 mb-3.5 rounded-[16px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container/45 dark:bg-dark-surface-container/45 overflow-hidden active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-background dark:focus-visible:ring-offset-dark-background"
            >
              <EventPosterImage
                src={event.posterUrl}
                alt={event.title}
                sizes="224px"
                priority
                width={224}
                height={336}
                className="w-full h-auto max-h-[336px] object-contain block"
              />
              <span
                aria-hidden="true"
                className="absolute z-[5] bottom-[7px] right-[7px] inline-flex items-center gap-[5px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-full px-[9px] py-[4px] font-label text-[11px] font-semibold leading-none text-light-on-surface dark:text-dark-on-surface"
              >
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                  zoom_in
                </span>
                Zoom
              </span>
            </button>
          )}

          {/* 03. Event Category, Status, Title & Organizer */}
          <div className={showPoster ? '' : 'pt-4'}>
            <div className="flex flex-wrap items-center gap-2 font-label text-[11px] font-semibold leading-4">
              {event.category && (
                <span className="text-[#850E2A] dark:text-[#FF91A7]">{event.category}</span>
              )}
              {event.category && (
                <span
                  aria-hidden="true"
                  className="w-[3px] h-[3px] rounded-full bg-light-on-surface-variant dark:bg-dark-on-surface-variant"
                />
              )}
              <span className={mobileLifecycleColorClass}>{liveLifecycleStatus}</span>
            </div>

            <h1 className="font-display text-[clamp(17px,4.52vw,21px)] leading-[1.25] tracking-[-0.028em] font-semibold text-light-on-surface dark:text-dark-on-surface mt-[9px] mb-[7px] [text-wrap:balance]">
              {event.title}
            </h1>

            {hasValidOrganizer && (
              <div className="flex items-center gap-1.5 font-body text-[12px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span
                  className="material-symbols-outlined text-[17px] text-[#850E2A] dark:text-[#FF91A7] shrink-0"
                  aria-hidden="true"
                >
                  groups
                </span>
                <span className="min-w-0">{event.organizer}</span>
              </div>
            )}
          </div>

          {/* 04. Dedicated OD Information Panel */}
          <div
            className={`mt-[13px] mb-3 rounded-[16px] border px-3 py-2 flex items-center gap-2.5 text-[11.5px] leading-[1.36] ${mobileOdBoxClass}`}
          >
            <span className="material-symbols-outlined text-[19px] shrink-0" aria-hidden="true">
              {event.odStatus === 'available'
                ? 'verified'
                : event.odStatus === 'none'
                  ? 'block'
                  : 'schedule'}
            </span>
            <div className="min-w-0">
              <strong className="block font-title text-[13px] leading-[1.25] font-semibold mb-[1px]">
                {mobileOdTitle}
              </strong>
              <span>{mobileOdSubtext}</span>
            </div>
          </div>

          {/* 05. Two-Column Event Information Card */}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-[9px] rounded-[17px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-3 mb-3 text-[12px] leading-[1.36]">
            {dateRange.label && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Date
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {dateRange.label}
                </dd>
              </div>
            )}
            {mobileStartTime && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  {event.startDateTime ? 'Start time' : 'Time'}
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {mobileStartTime}
                </dd>
              </div>
            )}
            {event.mode && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Mode
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface">{event.mode}</dd>
              </div>
            )}
            {event.registrationDeadline && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt
                  className={`font-label text-[11.5px] font-semibold mb-[1px] ${
                    regState.isClosed
                      ? 'text-[#A01C2B] dark:text-[#FFA3A4]'
                      : regState.status === 'closing-soon'
                        ? 'text-warning dark:text-dark-on-warning-container'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  Deadline
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {event.registrationDeadline}
                </dd>
              </div>
            )}
            {entryFee && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Registration fee
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {entryFee.display}
                </dd>
              </div>
            )}
            {event.eligibility && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Eligibility
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface">
                  {event.eligibility}
                </dd>
              </div>
            )}
            {event.venue && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Venue
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface">{event.venue}</dd>
              </div>
            )}
            {hasTeamSize && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Team size
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {event.minTeamSize && event.maxTeamSize
                    ? `${event.minTeamSize}–${event.maxTeamSize}`
                    : `${event.minTeamSize ?? event.maxTeamSize}`}{' '}
                  members
                </dd>
              </div>
            )}
            {hasCapacity && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Capacity
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {event.capacity} seats/teams
                </dd>
              </div>
            )}
            {prizePool && (
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <dt className="font-label text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant mb-[1px]">
                  Prize pool
                </dt>
                <dd className="m-0 text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {prizePool}
                </dd>
              </div>
            )}
          </dl>

          {/* 06. Expandable Accordion Sections */}
          <div className="border-b border-light-outline-variant dark:border-dark-outline-variant">
            {(event.shortDescription?.trim() || event.description?.trim()) && (
              <MobileAccordion id="about" title="About the Event" defaultOpen>
                <div className="flex flex-col gap-2 font-body text-[13px] leading-[1.6] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {event.shortDescription && (
                    <p className="text-light-on-surface dark:text-dark-on-surface font-medium">
                      {event.shortDescription}
                    </p>
                  )}
                  {event.description && event.description !== event.shortDescription && (
                    <p className="whitespace-pre-line">{event.description}</p>
                  )}
                </div>
              </MobileAccordion>
            )}

            {mobileHasSchedule && (
              <MobileAccordion id="schedule" title="Event Schedule">
                {event.schedule.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    {event.schedule.map((slot) => (
                      <div key={slot.time + slot.title} className="flex items-start gap-3">
                        {slot.time && (
                          <span className="font-mono text-[11.5px] leading-5 font-medium text-[#850E2A] dark:text-[#FF91A7] tabular-nums shrink-0 w-[68px]">
                            {slot.time}
                          </span>
                        )}
                        <div className="min-w-0">
                          <span className="block font-title text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {slot.title}
                          </span>
                          {slot.detail && (
                            <span className="block font-body text-[12.5px] leading-[1.5] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {slot.detail}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="font-body text-[13px] leading-[1.6] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {mobileScheduleStartLabel}
                    {mobileStartTime ? ` · ${mobileStartTime}` : ''}
                    {dateRange.isMultiDay ? ' — Begins' : ''}
                    {dateRange.isMultiDay && mobileScheduleEndLabel && (
                      <>
                        <br />
                        {mobileScheduleEndLabel}
                        {mobileEndTime ? ` · ${mobileEndTime}` : ''} — Ends
                      </>
                    )}
                  </p>
                )}
              </MobileAccordion>
            )}

            {distinctRules.length > 0 && (
              <MobileAccordion id="rules" title="Rules and Regulations">
                <ul className="list-disc pl-5 flex flex-col gap-1.5 font-body text-[13px] leading-[1.55] text-light-on-surface-variant dark:text-dark-on-surface-variant marker:text-[#850E2A]/70 dark:marker:text-[#FF91A7]/70">
                  {distinctRules.map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </MobileAccordion>
            )}

            <MobileAccordion id="od" title="OD Details">
              <p className="font-body text-[13px] leading-[1.6] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {event.odStatus === 'available'
                  ? 'On Duty (OD) is available for this event. Follow the organizer’s verification instructions at the venue to record your attendance.'
                  : event.odStatus === 'none'
                    ? 'On Duty (OD) is not provided for this event.'
                    : 'On Duty (OD) availability has not been confirmed yet. Check back later or contact the organizer for updates.'}
              </p>
            </MobileAccordion>

            {hasOrganizerSection && (
              <MobileAccordion id="organizer" title="Organizer and Contact">
                <div className="flex flex-col gap-1.5 font-body text-[13px] leading-[1.55] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {hasValidOrganizer && (
                    <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
                      {event.organizer}
                    </span>
                  )}
                  {hasContactName && <span>{event.organizerContactName}</span>}
                  {hasContactEmail && (
                    <a
                      href={`mailto:${event.organizerEmail}`}
                      className="text-[#850E2A] dark:text-[#FF91A7] hover:underline break-all"
                    >
                      {event.organizerEmail}
                    </a>
                  )}
                  {hasContactPhone && (
                    <a
                      href={`tel:${event.organizerPhone?.replace(/\s+/g, '')}`}
                      className="text-[#850E2A] dark:text-[#FF91A7] hover:underline tabular-nums"
                    >
                      {event.organizerPhone}
                    </a>
                  )}
                  {event.officialAnnouncementUrl && (
                    <a
                      href={event.officialAnnouncementUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 pt-1 font-label text-[12.5px] font-semibold text-[#850E2A] dark:text-[#FF91A7] hover:underline"
                    >
                      <span>Official announcement</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        open_in_new
                      </span>
                    </a>
                  )}
                </div>
              </MobileAccordion>
            )}
          </div>

          {/* Secondary Utility Links */}
          <div className="pt-1 flex flex-col">
            {regState.canRegister && (
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-2 min-h-[44px] font-label text-[13px] font-semibold text-[#850E2A] dark:text-[#FF91A7] active:opacity-75 text-left"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  calendar_add_on
                </span>
                Add to Calendar (.ics)
              </button>
            )}
            <Link
              to={`/report-issue?event=${encodeURIComponent(event.title)}`}
              className="inline-flex items-center gap-2 min-h-[44px] font-label text-[13px] font-semibold text-[#850E2A] dark:text-[#FF91A7] active:opacity-75"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                bug_report
              </span>
              Report an incorrect link, date, or OD detail
            </Link>
          </div>
        </div>

        {/* 07. Dedicated Fixed Bottom Action Bar */}
        <footer
          style={{ paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' }}
          className="fixed bottom-0 inset-x-0 z-40 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant pt-[10px]"
        >
          <div className="max-w-[500px] mx-auto px-4 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <strong className="block font-title text-[14px] leading-tight font-semibold text-light-on-surface dark:text-dark-on-surface tabular-nums truncate">
                {entryFee ? entryFee.display : regState.badgeLabel}
              </strong>
              <small className="block font-body text-[11px] leading-[1.3] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {mobileBottomSubline}
              </small>
            </div>

            {regState.canRegister ? (
              <button
                type="button"
                onClick={openOfficialRegistration}
                className="shrink-0 flex-1 max-w-[238px] min-h-[44px] px-2.5 min-[390px]:px-3 rounded-[12px] bg-[#890D2B] dark:bg-[#9D1537] text-white font-label text-[11.5px] min-[390px]:text-[12.5px] font-semibold inline-flex items-center justify-center gap-1 min-[390px]:gap-1.5 whitespace-nowrap active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface"
              >
                <span>Register on Official Portal</span>
                <span className="material-symbols-outlined text-[15px] min-[390px]:text-[16px] shrink-0" aria-hidden="true">
                  open_in_new
                </span>
              </button>
            ) : regState.status === 'closed' ? (
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="shrink-0 w-[54%] min-w-[152px] min-h-[44px] px-3 rounded-[12px] bg-[#890D2B] dark:bg-[#9D1537] text-white font-label text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface"
              >
                <span>Add to Calendar</span>
                <span className="material-symbols-outlined text-[17px] shrink-0" aria-hidden="true">
                  calendar_add_on
                </span>
              </button>
            ) : liveLifecycleStatus === 'Completed' || liveLifecycleStatus === 'Cancelled' ? (
              <button
                type="button"
                disabled
                className="shrink-0 w-[54%] min-w-[152px] min-h-[44px] px-3 rounded-[12px] bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
              >
                <span>{regState.buttonLabel}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="shrink-0 w-[54%] min-w-[152px] min-h-[44px] px-3 rounded-[12px] bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant font-label text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
              >
                <span>Link Unavailable</span>
              </button>
            )}
          </div>
        </footer>
      </div>

      {/* EXISTING TABLET & DESKTOP EVENT DETAILS VIEW (preserved verbatim on md+) */}
      <div className="hidden md:flex max-w-7xl mx-auto px-3.5 md:px-gutter-lg pt-3.5 pb-20 md:py-6 flex-col gap-4 md:gap-5">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-1.5 font-label text-[12px] md:text-[12.5px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0"
        >
          <Link
            to="/"
            className="hover:text-light-on-surface dark:hover:text-dark-on-surface inline-flex items-center gap-1 shrink-0 rounded-sm py-2 -my-1.5 transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              arrow_back
            </span>
            Discover
          </Link>
          {event.category && (
            <>
              <span className="text-light-outline/60 dark:text-dark-outline/60 shrink-0" aria-hidden="true">
                /
              </span>
              <span className="text-light-primary dark:text-dark-primary font-medium shrink-0">
                {event.category}
              </span>
            </>
          )}
          <span className="text-light-outline/60 dark:text-dark-outline/60 shrink-0" aria-hidden="true">
            /
          </span>
          <span className="text-light-on-surface dark:text-dark-on-surface font-medium truncate">
            {event.title}
          </span>
        </nav>

        {/* Balanced 3-Column Desktop Layout (Title + Priority Summary first on mobile/tablet) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-4 lg:gap-x-5 xl:gap-x-6 lg:gap-y-4 items-start">
          {/* Event Header: First on mobile/tablet, top of middle column on desktop */}
          <div
            className={`order-1 ${
              showPoster
                ? 'lg:col-start-4 lg:col-span-5'
                : 'lg:col-start-1 lg:col-span-8'
            } lg:row-start-1 flex flex-col gap-2.5 min-w-0`}
          >
            <div className="flex flex-wrap items-center gap-2">
              {event.category && (
                <span className="font-label text-[12px] font-medium tracking-[-0.01em] text-light-primary dark:text-dark-primary">
                  {event.category}
                </span>
              )}
              {liveLifecycleStatus !== 'Registration Closed' && (
                <LifecycleBadge status={liveLifecycleStatus} />
              )}
              <OdBadge status={event.odStatus} />
              {event.mode && (
                <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {event.mode}
                </span>
              )}
            </div>

            <h1 className="font-display text-[23px] leading-[29px] sm:text-[26px] sm:leading-[32px] lg:text-[29px] lg:leading-[35px] font-semibold tracking-[-0.025em] text-light-on-surface dark:text-dark-on-surface">
              {event.title}
            </h1>

            {hasValidOrganizer && (
              <p className="font-body text-[14px] leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Organized by{' '}
                <strong className="font-semibold text-light-on-surface dark:text-dark-on-surface">
                  {event.organizer}
                </strong>
              </p>
            )}
          </div>

          {/* Mobile / Tablet Priority Summary Card + Primary CTA (visible immediately above fold) */}
          <div className={`order-2 lg:hidden p-4 flex flex-col gap-3.5 ${cardSurfaceClass}`}>
            {essentialRows}

            <div className="flex flex-col gap-1.5 pt-1 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
              <button
                type="button"
                disabled={!regState.canRegister}
                onClick={openOfficialRegistration}
                className="w-full h-10 px-4 rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none font-label text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(124,29,46,0.2)] disabled:bg-light-surface-container-high dark:disabled:bg-dark-surface-container-high disabled:text-light-on-surface-variant dark:disabled:text-dark-on-surface-variant disabled:border disabled:border-light-outline-variant/80 dark:disabled:border-dark-outline-variant/80 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface"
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

          {/* Left Column: Complete Event Poster (omitted cleanly for completed / text-only events) */}
          {showPoster && (
            <div className="order-3 lg:col-span-3 lg:sticky lg:top-[84px] lg:col-start-1 lg:row-start-1 lg:row-span-2">
              <button
                type="button"
                onClick={() => setPosterZoomOpen(true)}
                aria-label={`View full-screen poster for ${event.title}`}
                className={`w-full max-w-[232px] sm:max-w-[260px] lg:max-w-none mx-auto overflow-hidden flex flex-col group transition-[border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none hover:border-light-outline/70 dark:hover:border-dark-outline/70 hover:shadow-[0_8px_20px_-6px_rgba(24,24,27,0.10),0_2px_6px_-2px_rgba(24,24,27,0.04)] dark:hover:shadow-[0_10px_24px_-6px_rgba(0,0,0,0.52)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-2 focus-visible:ring-offset-light-background dark:focus-visible:ring-offset-dark-background ${cardSurfaceClass}`}
              >
                <div className="relative w-full aspect-[2/3] p-2 bg-light-surface-container/70 dark:bg-dark-surface-container/70 flex items-center justify-center overflow-hidden">
                  <EventPosterImage
                    src={event.posterUrl}
                    alt={event.title}
                    sizes="(max-width: 1024px) 260px, 300px"
                    priority
                    width={300}
                    height={450}
                    className="max-w-full max-h-full w-auto h-auto object-contain rounded-[6px] shadow-[0_3px_12px_rgba(24,24,27,0.12)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.48)] ring-1 ring-black/5 dark:ring-white/10 group-hover:scale-[1.015] motion-reduce:group-hover:scale-100"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute top-3 right-3 z-[2] w-7 h-7 rounded-full bg-black/65 text-white inline-flex items-center justify-center opacity-95 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100 transition-opacity duration-200 ease-out motion-reduce:transition-none shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[15px]">open_in_full</span>
                  </span>
                </div>
                <span className="w-full px-3 py-2 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low/80 dark:bg-dark-surface-container-low/80 text-light-on-surface-variant dark:text-dark-on-surface-variant group-hover:text-light-primary dark:group-hover:text-dark-primary font-label text-[11.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-200 ease-out motion-reduce:transition-none">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    zoom_in
                  </span>
                  View full poster
                </span>
              </button>
            </div>
          )}

          {/* Middle Body: Tags, About, Schedule, Rules, OD Info & Organizer */}
          <div
            className={`order-4 ${
              showPoster
                ? 'lg:col-start-4 lg:col-span-5'
                : 'lg:col-start-1 lg:col-span-8'
            } lg:row-start-2 flex flex-col gap-4 min-w-0`}
          >
            {event.tags && event.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {event.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-[6px] bg-light-surface-container/80 dark:bg-dark-surface-container border border-light-outline-variant/80 dark:border-dark-outline-variant font-mono text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* About the Event */}
            {hasAboutContent && (
              <section className={`p-4 md:p-5 flex flex-col gap-3 ${cardSurfaceClass}`}>
                <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                  About the Event
                </h2>
                {event.shortDescription && (
                  <p className="font-body text-[14.5px] leading-[22px] font-medium text-light-on-surface dark:text-dark-on-surface">
                    {event.shortDescription}
                  </p>
                )}
                {event.description && event.description !== event.shortDescription && (
                  <p className="font-body text-[14.5px] leading-[24px] text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                    {event.description}
                  </p>
                )}

                {(event.eligibility || hasTeamSize || hasCapacity) && (
                  <div className="flex flex-col gap-3 pt-3.5 mt-1 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70">
                    {event.eligibility && (
                      <div>
                        <span className="block font-label text-[11px] leading-4 uppercase tracking-[0.04em] text-light-outline dark:text-dark-outline mb-1">
                          Eligibility
                        </span>
                        <p className="font-body text-[13.5px] leading-[21px] text-light-on-surface dark:text-dark-on-surface">
                          {event.eligibility}
                        </p>
                      </div>
                    )}
                    {(hasTeamSize || hasCapacity) && (
                      <div
                        className={`grid gap-3 ${
                          hasTeamSize && hasCapacity ? 'grid-cols-2' : 'grid-cols-1'
                        } ${event.eligibility ? 'pt-3 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50' : ''}`}
                      >
                        {hasTeamSize && (
                          <div>
                            <span className="block font-label text-[11px] leading-4 uppercase tracking-[0.04em] text-light-outline dark:text-dark-outline mb-0.5">
                              Team Size
                            </span>
                            <span className="font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                              {event.minTeamSize && event.maxTeamSize
                                ? `${event.minTeamSize}–${event.maxTeamSize}`
                                : `${event.minTeamSize ?? event.maxTeamSize}`}{' '}
                              members
                            </span>
                          </div>
                        )}
                        {hasCapacity && (
                          <div>
                            <span className="block font-label text-[11px] leading-4 uppercase tracking-[0.04em] text-light-outline dark:text-dark-outline mb-0.5">
                              Capacity
                            </span>
                            <span className="font-mono text-[13px] font-medium tabular-nums text-light-on-surface dark:text-dark-on-surface">
                              {event.capacity} seats/teams
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Schedule & Rules */}
            {(event.schedule.length > 0 || distinctRules.length > 0) && (
              <section className={`p-4 md:p-5 flex flex-col gap-4 ${cardSurfaceClass}`}>
                {event.schedule.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                      Event Schedule
                    </h2>
                    <div className="divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                      {event.schedule.map((slot) => (
                        <div
                          key={slot.time + slot.title}
                          className="py-2.5 first:pt-1 last:pb-0.5 flex items-start gap-3.5"
                        >
                          {slot.time && (
                            <span className="font-mono text-[11.5px] leading-5 font-medium text-light-primary dark:text-dark-primary tabular-nums shrink-0 w-[68px]">
                              {slot.time}
                            </span>
                          )}
                          <div className="min-w-0 flex flex-col gap-0.5">
                            <span className="font-title text-[13.5px] leading-5 font-semibold text-light-on-surface dark:text-dark-on-surface">
                              {slot.title}
                            </span>
                            {slot.detail && (
                              <span className="font-body text-[13px] leading-[19px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {slot.detail}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {distinctRules.length > 0 && (
                  <div
                    className={`flex flex-col gap-2 ${
                      event.schedule.length > 0
                        ? 'pt-4 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70'
                        : ''
                    }`}
                  >
                    <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                      Rules &amp; Regulations
                    </h2>
                    <ul className="flex flex-col gap-2 list-disc pl-5 marker:text-light-primary/70 dark:marker:text-dark-primary/70">
                      {distinctRules.map((rule) => (
                        <li
                          key={rule}
                          className="font-body text-[13.5px] leading-[21px] text-light-on-surface-variant dark:text-dark-on-surface-variant pl-0.5"
                        >
                          {rule}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* On Duty (OD) Information */}
            <section className={`p-4 md:p-5 rounded-md border flex flex-col gap-2.5 ${odPanelClass}`}>
              <div className="flex items-center gap-2">
                <span
                  className={`material-symbols-outlined text-[19px] shrink-0 ${odIconColorClass}`}
                  aria-hidden="true"
                >
                  {event.odStatus === 'available'
                    ? 'verified_user'
                    : event.odStatus === 'none'
                      ? 'block'
                      : 'schedule'}
                </span>
                <h2 className="font-title text-[15.5px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                  On Duty (OD) Details
                </h2>
              </div>

              <p className="font-body text-[13.5px] leading-[21px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {event.odStatus === 'available'
                  ? 'On Duty (OD) is available for this event. Follow the organizer’s verification instructions at the venue to record your attendance.'
                  : event.odStatus === 'none'
                    ? 'On Duty (OD) is not provided for this event.'
                    : 'On Duty (OD) availability has not been confirmed yet. Check back later or contact the organizer for updates.'}
              </p>
            </section>

            {/* Organizer Information & Contact Details */}
            {hasOrganizerSection && (
              <section className={`p-4 md:p-5 flex flex-col gap-3 ${cardSurfaceClass}`}>
                <h2 className="font-title text-[16px] leading-6 font-semibold tracking-[-0.015em] text-light-on-surface dark:text-dark-on-surface">
                  Organizer &amp; Contact
                </h2>
                <div className="flex flex-col gap-2 text-[13.5px]">
                  {hasValidOrganizer && (
                    <div className="flex items-center gap-2.5 text-light-on-surface dark:text-dark-on-surface">
                      <span
                        className="material-symbols-outlined text-[17px] text-light-outline dark:text-dark-outline shrink-0"
                        aria-hidden="true"
                      >
                        groups
                      </span>
                      <span className="font-medium">{event.organizer}</span>
                    </div>
                  )}
                  {hasContactName && (
                    <div className="flex items-center gap-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span
                        className="material-symbols-outlined text-[17px] text-light-outline dark:text-dark-outline shrink-0"
                        aria-hidden="true"
                      >
                        person
                      </span>
                      <span>{event.organizerContactName}</span>
                    </div>
                  )}
                  {hasContactEmail && (
                    <div className="flex items-center gap-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant min-w-0">
                      <span
                        className="material-symbols-outlined text-[17px] text-light-outline dark:text-dark-outline shrink-0"
                        aria-hidden="true"
                      >
                        mail
                      </span>
                      <a
                        href={`mailto:${event.organizerEmail}`}
                        className="hover:text-light-primary dark:hover:text-dark-primary hover:underline truncate rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                      >
                        {event.organizerEmail}
                      </a>
                    </div>
                  )}
                  {hasContactPhone && (
                    <div className="flex items-center gap-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <span
                        className="material-symbols-outlined text-[17px] text-light-outline dark:text-dark-outline shrink-0"
                        aria-hidden="true"
                      >
                        call
                      </span>
                      <a
                        href={`tel:${event.organizerPhone?.replace(/\s+/g, '')}`}
                        className="font-mono text-[12.5px] tabular-nums hover:text-light-primary dark:hover:text-dark-primary hover:underline rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                      >
                        {event.organizerPhone}
                      </a>
                    </div>
                  )}
                </div>

                {event.officialAnnouncementUrl && (
                  <div className="pt-2.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                    <a
                      href={event.officialAnnouncementUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-label text-[12.5px] font-medium text-light-primary dark:text-dark-primary hover:underline rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                    >
                      <span>Official Announcement Link</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        open_in_new
                      </span>
                    </a>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Sticky Registration, Date, Deadline, Fee & Quick Actions */}
          <aside className="order-5 lg:col-span-4 lg:sticky lg:top-[84px] lg:col-start-9 lg:row-start-1 lg:row-span-2 lg:max-h-[calc(100dvh-108px)] lg:overflow-y-auto flex flex-col gap-3">
            <div className={`p-4 lg:p-5 flex flex-col gap-4 ${cardSurfaceClass}`}>
              <div className="hidden lg:block">{essentialRows}</div>

              <div className="flex flex-col gap-2.5 lg:pt-3.5 lg:border-t lg:border-light-outline-variant/70 lg:dark:border-dark-outline-variant/70">
                <button
                  type="button"
                  onClick={() => {
                    if (regState.isUnavailable) return;
                    setRegisterModalOpen(true);
                  }}
                  disabled={regState.isUnavailable || !regState.hasExternalUrl}
                  className="hidden lg:inline-flex w-full h-10 items-center justify-center gap-1.5 px-4 rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none font-label text-[13.5px] font-medium shadow-[0_1px_2px_rgba(124,29,46,0.2)] disabled:bg-light-surface-container-high dark:disabled:bg-dark-surface-container-high disabled:text-light-on-surface-variant dark:disabled:text-dark-on-surface-variant disabled:border disabled:border-light-outline-variant/80 dark:disabled:border-dark-outline-variant/80 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-light-surface dark:focus-visible:ring-offset-dark-surface"
                >
                  <span>
                    {regState.isUnavailable ? regState.buttonLabel : 'Register on Official Portal'}
                  </span>
                  {regState.canRegister && (
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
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
                    aria-pressed={isSaved}
                    onClick={() => toggleBookmark(event.id)}
                    className={`inline-flex items-center justify-center gap-1.5 h-10 lg:h-9 px-3 rounded-[8px] border font-label text-[12.5px] font-medium active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${
                      isSaved
                        ? 'border-light-primary/40 dark:border-dark-primary/40 bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline/70 dark:hover:border-dark-outline/70 hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60'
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
                    className="inline-flex items-center justify-center gap-1.5 h-10 lg:h-9 px-3 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline/70 dark:hover:border-dark-outline/70 hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 active:scale-[0.98] font-label text-[12.5px] font-medium transition-[background-color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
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
                  className="w-full inline-flex items-center justify-center gap-1.5 h-10 lg:h-9 px-3 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline/70 dark:hover:border-dark-outline/70 hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 active:scale-[0.98] font-label text-[12.5px] font-medium transition-[background-color,border-color,transform] duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    calendar_add_on
                  </span>
                  Add to Calendar (.ics)
                </button>
              </div>
            </div>

            <Link
              to={`/report-issue?event=${encodeURIComponent(event.title)}`}
              className="inline-flex items-center justify-center gap-1.5 py-2 font-label text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error rounded-[8px] transition-colors duration-200 ease-out motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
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
        subtitle={[hasValidOrganizer ? event.organizer : '', dateRange.label].filter(Boolean).join(' · ')}
      >
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {regState.isUnavailable
              ? 'Registration for this event is no longer available.'
              : regState.hasExternalUrl
                ? 'Registrations are completed directly on the organizer’s official portal. Opening the link logs an anonymous registration click and does not guarantee or confirm your seat.'
                : 'No external registration URL was provided for this event. Please contact the organizer listed on this page for registration instructions.'}
          </p>
          <div className="p-gutter-md rounded-[8px] bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between">
            <span className="font-label text-label-md">OD Eligibility</span>
            <OdBadge status={event.odStatus} />
          </div>
          {regState.canRegister && (
            <div className="p-gutter-sm rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant break-all">
              {event.registrationUrl}
            </div>
          )}
          <div className="flex justify-end gap-gutter-sm">
            <button
              type="button"
              onClick={() => setRegisterModalOpen(false)}
              className="px-gutter-md py-gutter-sm rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-surface-container/60 dark:hover:bg-dark-surface-container/60 transition-colors duration-200 ease-out motion-reduce:transition-none"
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
                className="px-gutter-md py-gutter-sm rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity duration-200 ease-out motion-reduce:transition-none"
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
