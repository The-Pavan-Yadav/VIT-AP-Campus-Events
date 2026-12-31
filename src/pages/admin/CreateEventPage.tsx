import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { EventPosterImage } from '../../components/common/EventPosterImage';
import { ImageUploadDropzone } from '../../components/common/ImageUploadDropzone';
import { LifecycleBadge } from '../../components/common/LifecycleBadge';
import { Modal } from '../../components/common/Modal';
import { OdBadge } from '../../components/common/OdBadge';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import { useTheme } from '../../context/ThemeContext';
import { AiExtractedEventFormPrefill } from '../../lib/aiEventImport';
import {
  calculateEventLifecycleStatus,
  formatIstDateTimeDisplay,
  formatIstDisplayDate,
  validateEventDateRange,
} from '../../lib/eventLifecycle';
import { auth } from '../../lib/firebase';
import {
  compressImageForUpload,
  uploadImageWithProgress,
  validateImageFileClient,
} from '../../lib/imageUpload';
import { mediaApi } from '../../lib/superAdminApi';
import {
  CampusEvent,
  EventCategory,
  OdStatus,
  PublishState,
} from '../../types';

const CATEGORY_OPTIONS: EventCategory[] = [
  'Hackathons',
  'Workshops',
  'Technical Events',
  'Cultural',
  'Cultural Events',
  'Club Activities',
  'Competitions',
  'Clubs',
  'Seminars',
  'Career Opportunities',
  'Sports',
];

export function CreateEventPage() {
  const { id } = useParams<{ id: string }>();
  const {
    events,
    pastEvents,
    addEvent,
    updateEvent,
    loadEventById,
    ensureCollectionLoaded,
    showToast,
  } = useAppState();
  const { isSuperAdminShell, routeBase } = usePortalShell();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const importState = (location.state ?? null) as {
    aiPrefill?: AiExtractedEventFormPrefill;
    aiPosterFile?: File;
  } | null;
  const aiPrefill = !id ? importState?.aiPrefill : undefined;

  const existingInMemory = id ? [...events, ...pastEvents].find((e) => e.id === id) : undefined;
  const [fetchedExisting, setFetchedExisting] = useState<CampusEvent | undefined>(undefined);
  const [editLoadState, setEditLoadState] = useState<'idle' | 'loading' | 'loaded' | 'not_found' | 'error'>(
    () => (!id ? 'idle' : existingInMemory ? 'loaded' : 'loading'),
  );
  const [editLoadAttempt, setEditLoadAttempt] = useState(0);
  const existing = existingInMemory ?? (fetchedExisting?.id === id ? fetchedExisting : undefined);
  const isEdit = Boolean(id);
  const isEditReady = !isEdit || (editLoadState === 'loaded' && Boolean(existing));

  useEffect(() => {
    void ensureCollectionLoaded('categories');
  }, [ensureCollectionLoaded]);

  useEffect(() => {
    if (!id) {
      setEditLoadState('idle');
      return;
    }
    if (existingInMemory) {
      setEditLoadState('loaded');
      return;
    }
    let active = true;
    setEditLoadState('loading');
    void loadEventById(id)
      .then((ev) => {
        if (!active) return;
        if (ev) {
          setFetchedExisting(ev);
          setEditLoadState('loaded');
        } else {
          setEditLoadState('not_found');
        }
      })
      .catch(() => {
        if (!active) return;
        setEditLoadState('error');
      });
    return () => {
      active = false;
    };
  }, [editLoadAttempt, existingInMemory, id, loadEventById]);

  const formRef = useRef<HTMLFormElement>(null);

  // 1. Basic Event Information
  const [title, setTitle] = useState(existing?.title ?? aiPrefill?.title ?? '');
  const [category, setCategory] = useState<EventCategory | ''>(
    existing?.category ?? aiPrefill?.category ?? '',
  );
  const [tagsInput, setTagsInput] = useState(
    existing?.tags?.join(', ') ?? aiPrefill?.tagsInput ?? '',
  );
  const [shortDescription, setShortDescription] = useState(
    existing?.shortDescription ?? aiPrefill?.shortDescription ?? '',
  );
  const [description, setDescription] = useState(
    existing?.description ?? aiPrefill?.description ?? '',
  );

  // 2. Poster Upload & Preview (Cloudinary deferred until save when coming from AI Import)
  const [posterUrl, setPosterUrl] = useState(existing?.posterUrl ?? '');
  const [posterPublicId, setPosterPublicId] = useState(existing?.posterPublicId ?? '');
  const [pendingPosterFile, setPendingPosterFile] = useState<File | null>(
    () => (!id && importState?.aiPosterFile ? importState.aiPosterFile : null),
  );
  const [pendingPosterPreviewUrl, setPendingPosterPreviewUrl] = useState<string>('');

  useEffect(() => {
    if (!pendingPosterFile) {
      setPendingPosterPreviewUrl('');
      return;
    }
    const objUrl = URL.createObjectURL(pendingPosterFile);
    setPendingPosterPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [pendingPosterFile]);

  // 3. Schedule & Venue
  const [startDateTime, setStartDateTime] = useState(
    existing?.startDateTime ?? aiPrefill?.startDateTime ?? '',
  );
  const [endDateTime, setEndDateTime] = useState(
    existing?.endDateTime ?? aiPrefill?.endDateTime ?? '',
  );
  const [partialStartDate, setPartialStartDate] = useState(
    () =>
      existing && !existing.startDateTime
        ? existing.isoDate ?? ''
        : aiPrefill && !aiPrefill.startDateTime
          ? aiPrefill.startDate ?? ''
          : '',
  );
  const [partialEndDate, setPartialEndDate] = useState(
    () => (aiPrefill && !aiPrefill.endDateTime ? aiPrefill.endDate ?? '' : ''),
  );
  const [mode, setMode] = useState<'Offline (On Campus)' | 'Online' | 'Hybrid' | ''>(
    existing?.mode ?? aiPrefill?.mode ?? '',
  );
  const [venue, setVenue] = useState(existing?.venue ?? aiPrefill?.venue ?? '');

  // 4. Registration Details
  const [registrationUrl, setRegistrationUrl] = useState(
    existing?.registrationUrl && existing.registrationUrl !== '#register'
      ? existing.registrationUrl
      : aiPrefill?.registrationUrl ?? '',
  );
  const [registrationDeadlineIso, setRegistrationDeadlineIso] = useState(
    existing?.registrationDeadlineIso ?? aiPrefill?.registrationDeadlineIso ?? '',
  );
  const [partialDeadlineDate, setPartialDeadlineDate] = useState(
    () =>
      aiPrefill && !aiPrefill.registrationDeadlineIso
        ? aiPrefill.registrationDeadlineDate ?? ''
        : '',
  );
  const [registrationFee, setRegistrationFee] = useState(
    existing?.registrationFee ?? aiPrefill?.registrationFee ?? '',
  );
  const [capacity, setCapacity] = useState<string>(
    existing?.capacity ? String(existing.capacity) : aiPrefill?.capacity ?? '',
  );

  // 5. Eligibility, Team Size & Prizes
  const [eligibility, setEligibility] = useState(
    existing?.eligibility ?? aiPrefill?.eligibility ?? '',
  );
  const [prizePool, setPrizePool] = useState(existing?.prizePool ?? aiPrefill?.prizePool ?? '');
  const [minTeamSize, setMinTeamSize] = useState<string>(
    existing?.minTeamSize ? String(existing.minTeamSize) : aiPrefill?.minTeamSize ?? '',
  );
  const [maxTeamSize, setMaxTeamSize] = useState<string>(
    existing?.maxTeamSize ? String(existing.maxTeamSize) : aiPrefill?.maxTeamSize ?? '',
  );

  // 6. On Duty (OD) Information
  // New events allow ONLY 'available' (OD Available) or 'none' (No OD), defaulting to 'none'.
  // Historical events with legacy 'not-confirmed' preserve their exact status unless explicitly changed.
  const [odStatus, setOdStatus] = useState<OdStatus>(() => {
    if (existing) return existing.odStatus;
    return aiPrefill?.odStatus === 'available' ? 'available' : 'none';
  });

  // 7. Organizer & Contact Details
  const [organizer, setOrganizer] = useState(existing?.organizer ?? aiPrefill?.organizer ?? '');
  const [organizerContactName, setOrganizerContactName] = useState(
    existing?.organizerContactName ?? aiPrefill?.organizerContactName ?? '',
  );
  const [organizerPhone, setOrganizerPhone] = useState(
    existing?.organizerPhone ?? aiPrefill?.organizerPhone ?? '',
  );
  const [organizerEmail, setOrganizerEmail] = useState(
    existing?.organizerEmail ?? aiPrefill?.organizerEmail ?? '',
  );
  const [officialAnnouncementUrl, setOfficialAnnouncementUrl] = useState(
    existing?.officialAnnouncementUrl ?? aiPrefill?.officialAnnouncementUrl ?? '',
  );

  const importedSchedule = useMemo(() => aiPrefill?.schedule ?? [], [aiPrefill]);
  const importedRules = useMemo(() => aiPrefill?.rules ?? [], [aiPrefill]);

  // 8. Visibility & Publishing Settings
  const [featured, setFeatured] = useState(existing?.featured ?? false);
  const [visibility, setVisibility] = useState<
    NonNullable<CampusEvent['visibility']>
  >(existing?.visibility ?? 'Public (All Visitors & Students)');
  const [scheduledPublishTime, setScheduledPublishTime] = useState(
    existing?.scheduledPublishTime ?? '',
  );

  // Modals & submit guard
  const [previewOpen, setPreviewOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submitLockRef = useRef(false);
  const hydratedEditIdRef = useRef<string | null>(existing?.id ?? null);

  useEffect(() => {
    if (!existing || hydratedEditIdRef.current === existing.id) return;
    hydratedEditIdRef.current = existing.id;
    setTitle(existing.title);
    setCategory(existing.category);
    setTagsInput(existing.tags?.join(', ') ?? '');
    setShortDescription(existing.shortDescription ?? '');
    setDescription(existing.description ?? '');
    setPosterUrl(existing.posterUrl ?? '');
    setPosterPublicId(existing.posterPublicId ?? '');
    setStartDateTime(existing.startDateTime ?? '');
    setEndDateTime(existing.endDateTime ?? '');
    setPartialStartDate(!existing.startDateTime ? existing.isoDate ?? '' : '');
    setMode(existing.mode ?? '');
    setVenue(existing.venue ?? '');
    setRegistrationUrl(
      existing.registrationUrl && existing.registrationUrl !== '#register'
        ? existing.registrationUrl
        : '',
    );
    setRegistrationDeadlineIso(existing.registrationDeadlineIso ?? '');
    setRegistrationFee(existing.registrationFee ?? '');
    setCapacity(existing.capacity ? String(existing.capacity) : '');
    setEligibility(existing.eligibility ?? '');
    setPrizePool(existing.prizePool ?? '');
    setMinTeamSize(existing.minTeamSize ? String(existing.minTeamSize) : '');
    setMaxTeamSize(existing.maxTeamSize ? String(existing.maxTeamSize) : '');
    setOdStatus(existing.odStatus);
    setOrganizer(existing.organizer ?? '');
    setOrganizerContactName(existing.organizerContactName ?? '');
    setOrganizerPhone(existing.organizerPhone ?? '');
    setOrganizerEmail(existing.organizerEmail ?? '');
    setOfficialAnnouncementUrl(existing.officialAnnouncementUrl ?? '');
    setFeatured(Boolean(existing.featured));
    setVisibility(existing.visibility ?? 'Public (All Visitors & Students)');
    setScheduledPublishTime(existing.scheduledPublishTime ?? '');
  }, [existing]);

  const formattedSchedule = useMemo(() => {
    const effectiveStart = startDateTime || partialStartDate;
    const effectiveEnd = endDateTime || partialEndDate;
    const effectiveDeadline = registrationDeadlineIso || partialDeadlineDate;
    const startFmt = formatIstDisplayDate(effectiveStart);
    const endFmt = formatIstDisplayDate(effectiveEnd);
    const deadlineFmt = formatIstDateTimeDisplay(effectiveDeadline);
    const lifecycle = calculateEventLifecycleStatus({
      startDateTime,
      endDateTime,
      isoDate: startFmt.isoDate,
      registrationDeadlineIso,
      lifecycleStatus: existing?.lifecycleStatus,
    });
    return { startFmt, endFmt, deadlineFmt, lifecycle };
  }, [
    startDateTime,
    endDateTime,
    partialStartDate,
    partialEndDate,
    registrationDeadlineIso,
    partialDeadlineDate,
    existing?.lifecycleStatus,
  ]);

  const handleDiscardUnusedPoster = async (targetPublicId?: string) => {
    if (targetPublicId === posterPublicId) {
      setPosterUrl('');
      setPosterPublicId('');
    }
    if (!targetPublicId || !auth.currentUser) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      await mediaApi.deleteIfUnreferenced(idToken, { publicId: targetPublicId });
    } catch {
      // If still referenced by saved doc, AppStateContext cleans it up upon saving changes
    }
  };

  const prizeOrFeeSummary = useMemo(() => {
    if (prizePool.trim() && registrationFee.trim()) {
      return `${prizePool.trim()} · ${registrationFee.trim()}`;
    }
    return prizePool.trim() || registrationFee.trim() || '';
  }, [prizePool, registrationFee]);

  const dateRangeError = useMemo(
    () =>
      validateEventDateRange(
        startDateTime || partialStartDate,
        endDateTime || partialEndDate,
      ),
    [endDateTime, partialEndDate, partialStartDate, startDateTime],
  );

  const submitWithState = async (publishState: PublishState, overrideScheduleTime?: string) => {
    if (saving || submitLockRef.current) return;
    // Never fall back to addEvent() when editing an existing event route.
    if (isEdit && !existing) {
      showToast(
        editLoadState === 'loading'
          ? 'Please wait until the event finishes loading.'
          : 'Unable to save because the existing event could not be loaded. Click Retry.',
        'error',
      );
      return;
    }
    const trimmedTitle = title.trim().slice(0, 200);
    if (!trimmedTitle) {
      showToast('Event name is required.', 'error');
      formRef.current?.reportValidity();
      return;
    }
    if (dateRangeError) {
      showToast(dateRangeError, 'error');
      return;
    }
    if (formRef.current && !formRef.current.reportValidity()) {
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 20);

    const orgLabel = organizer.trim().slice(0, 150);
    const initials = orgLabel
      ? orgLabel
          .split(' ')
          .filter(Boolean)
          .map((w) => w[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
      : '';

    let persistedPosterUrl =
      posterUrl && posterUrl.startsWith('http') ? posterUrl : '';
    let persistedPosterPublicId = posterPublicId || undefined;

    submitLockRef.current = true;
    setSaving(true);
    try {
      // Upload AI-imported local poster file to Cloudinary ONLY when the administrator saves or publishes.
      if (!persistedPosterUrl && pendingPosterFile && auth.currentUser) {
        const idToken = await auth.currentUser.getIdToken();
        const check = await validateImageFileClient(pendingPosterFile);
        let uploadBlob: Blob = pendingPosterFile;
        let uploadMime: string = check.detectedMime ?? pendingPosterFile.type ?? 'image/jpeg';
        let uploadName = pendingPosterFile.name;

        // Upload directly if already optimized <= 1 MB; otherwise compress automatically once.
        if (!check.ok) {
          const compressed = await compressImageForUpload(pendingPosterFile);
          uploadBlob = compressed.blob;
          uploadMime = compressed.mimeType;
          uploadName = compressed.fileName;
        }
        const uploaded = await uploadImageWithProgress({
          idToken,
          purpose: 'event_poster',
          blob: uploadBlob,
          mimeType: uploadMime,
          fileName: uploadName,
        });
        persistedPosterUrl = uploaded.url;
        persistedPosterPublicId = uploaded.publicId;
        setPosterUrl(uploaded.url);
        setPosterPublicId(uploaded.publicId);
        setPendingPosterFile(null);
      }

      const rawMinTeam = minTeamSize.trim() ? Number(minTeamSize) : undefined;
      const rawMaxTeam = maxTeamSize.trim() ? Number(maxTeamSize) : undefined;
      const rawCapacity = capacity.trim() ? Number(capacity) : undefined;
      const parsedMinTeam =
        rawMinTeam !== undefined && Number.isFinite(rawMinTeam)
          ? Math.max(1, Math.min(100, Math.trunc(rawMinTeam)))
          : undefined;
      const parsedMaxTeam =
        rawMaxTeam !== undefined && Number.isFinite(rawMaxTeam)
          ? Math.max(1, Math.min(100, Math.trunc(rawMaxTeam)))
          : undefined;
      const parsedCapacity =
        rawCapacity !== undefined && Number.isFinite(rawCapacity)
          ? Math.max(0, Math.min(100000, Math.trunc(rawCapacity)))
          : undefined;

      const generatedSchedule: CampusEvent['schedule'] = [];
      if (formattedSchedule.startFmt.timeLabel) {
        generatedSchedule.push({
          time: formattedSchedule.startFmt.timeLabel.slice(0, 80),
          title: 'Event Begins',
          detail: (venue.trim() || mode || '').slice(0, 500),
        });
      }
      if (formattedSchedule.endFmt.timeLabel) {
        generatedSchedule.push({
          time: formattedSchedule.endFmt.timeLabel.slice(0, 80),
          title: 'Scheduled Wrap-Up',
          detail: (formattedSchedule.endFmt.dateLabel || '').slice(0, 500),
        });
      }

      const generatedRules: string[] = [];
      if (eligibility.trim()) {
        generatedRules.push(`Eligibility: ${eligibility.trim()}`.slice(0, 1000));
      }
      if (parsedMinTeam !== undefined || parsedMaxTeam !== undefined) {
        const teamLabel =
          parsedMinTeam !== undefined && parsedMaxTeam !== undefined
            ? `${parsedMinTeam}–${parsedMaxTeam}`
            : `${parsedMinTeam ?? parsedMaxTeam}`;
        generatedRules.push(`Team size: ${teamLabel} member(s).`);
      }

      const payload: Omit<CampusEvent, 'id' | 'views' | 'clicks'> = {
        title: trimmedTitle,
        organizer: orgLabel,
        organizerInitials: initials,
        category,
        tags,
        shortDescription: shortDescription.trim().slice(0, 500) || undefined,
        dateLabel: formattedSchedule.startFmt.dateLabel,
        isoDate: formattedSchedule.startFmt.isoDate,
        timeLabel: formattedSchedule.startFmt.timeLabel,
        startDateTime: startDateTime || undefined,
        endDateTime: endDateTime || undefined,
        mode: mode || undefined,
        venue: venue.trim().slice(0, 200),
        registrationDeadline: formattedSchedule.deadlineFmt,
        registrationDeadlineIso: registrationDeadlineIso || undefined,
        registrationFee: registrationFee.trim().slice(0, 100) || undefined,
        prizePool: prizePool.trim().slice(0, 100) || undefined,
        capacity: parsedCapacity,
        eligibility: eligibility.trim().slice(0, 500) || undefined,
        minTeamSize: parsedMinTeam,
        maxTeamSize: parsedMaxTeam,
        prizeOrFee: prizeOrFeeSummary.slice(0, 120),
        odStatus,
        organizerContactName: organizerContactName.trim().slice(0, 100) || undefined,
        organizerPhone: organizerPhone.trim().slice(0, 100) || undefined,
        organizerEmail: organizerEmail.trim().slice(0, 150) || undefined,
        officialAnnouncementUrl: officialAnnouncementUrl.trim() || undefined,
        visibility,
        scheduledPublishTime: overrideScheduleTime ?? (scheduledPublishTime || undefined),
        lifecycleStatus: formattedSchedule.lifecycle,
        publishState,
        featured,
        posterUrl: persistedPosterUrl,
        posterPublicId: persistedPosterPublicId,
        description: (description.trim() || shortDescription.trim()).slice(0, 10000),
        schedule: (
          existing?.schedule && existing.schedule.length > 0
            ? existing.schedule
            : importedSchedule.length > 0
            ? importedSchedule
            : generatedSchedule
        ).slice(0, 50),
        rules: (
          existing?.rules && existing.rules.length > 0
            ? existing.rules
            : importedRules.length > 0
            ? importedRules
            : generatedRules
        ).slice(0, 50),
        registrationUrl: registrationUrl.trim(),
      };

      if (isEdit) {
        if (!existing) {
          throw new Error('Existing event is unavailable; aborted update to prevent duplicates.');
        }
        await updateEvent(existing.id, payload);
      } else {
        await addEvent(payload);
      }

      if (isSuperAdminShell) {
        navigate(`${routeBase}/events`);
      } else if (publishState === 'Draft') navigate('/admin/drafts');
      else if (publishState === 'Scheduled') navigate('/admin/future-events');
      else navigate('/admin/published-events');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save event to Firestore', 'error');
    } finally {
      submitLockRef.current = false;
      setSaving(false);
    }
  };

  const isLegacyOd = odStatus !== 'available' && odStatus !== 'none';
  const odBadgeLabel =
    odStatus === 'available'
      ? 'OD Available'
      : isLegacyOd
        ? 'OD Not Confirmed (Legacy)'
        : 'No OD';

  const odBadgeClass =
    odStatus === 'available'
      ? 'bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container'
      : isLegacyOd
        ? 'bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container'
        : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant';

  const isEditingDraft = isEdit && existing?.publishState === 'Draft';
  const draftButtonLabel = isEditingDraft ? 'Update Draft' : 'Save Draft';
  const primaryButtonLabel = saving
    ? 'Saving...'
    : isEdit && !isEditingDraft
      ? 'Update Event'
      : 'Publish Event';
  const previewPosterSrc = posterUrl || pendingPosterPreviewUrl;

  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Task Flow Header */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-5xl mx-auto h-full px-gutter-md sm:px-gutter-lg flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
          <Link
            to="/admin"
            className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-md sm:text-label-lg">Back</span>
            <span className="hidden sm:inline font-label text-label-lg">to Admin CMS</span>
          </Link>

          <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {theme === 'dark' ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              type="button"
              disabled={saving || !isEditReady}
              onClick={() => submitWithState('Draft')}
              className="px-gutter-sm sm:px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline disabled:opacity-50"
            >
              <span className="font-label text-label-sm sm:text-label-md">{draftButtonLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex px-gutter-sm sm:px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline"
            >
              <span className="font-label text-label-sm sm:text-label-md">Preview</span>
            </button>
            <button
              type="button"
              disabled={saving || !isEditReady}
              onClick={() => setScheduleModalOpen(true)}
              className="hidden sm:inline-flex px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface hover:border-light-outline dark:hover:border-dark-outline disabled:opacity-50"
            >
              <span className="font-label text-label-md">Schedule</span>
            </button>
            <button
              type="button"
              disabled={saving || !isEditReady}
              onClick={() => submitWithState('Published')}
              className="px-gutter-sm sm:px-gutter-md py-gutter-xs rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 disabled:opacity-50"
            >
              <span className="font-label text-label-sm sm:text-label-md">
                {primaryButtonLabel}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-xl flex flex-col gap-gutter-md sm:gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            {isEdit ? 'Edit Campus Event' : 'Create & Publish Campus Event'}
          </h1>
          <p className="font-body text-body-sm sm:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Structured 8-section publishing workflow synced to Cloud Firestore with IST lifecycle automation and Cloudinary poster storage.
          </p>
        </div>

        {isEdit && editLoadState === 'loading' && (
          <div
            role="status"
            className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low px-gutter-md py-3 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px] animate-spin" aria-hidden="true">
              progress_activity
            </span>
            <span>Loading event details… Saving is paused until the event loads.</span>
          </div>
        )}

        {isEdit && (editLoadState === 'not_found' || editLoadState === 'error') && (
          <div
            role="alert"
            className="rounded-md border border-light-error/40 dark:border-dark-error/40 bg-light-error-container/40 dark:bg-dark-error-container/30 px-gutter-md py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <p className="font-body text-body-sm text-light-error dark:text-dark-error">
              {editLoadState === 'not_found'
                ? 'This event could not be found (it may have been deleted). Saving is disabled to prevent duplicate creation.'
                : 'Unable to load this event right now. Saving is disabled to prevent duplicate creation.'}
            </p>
            <button
              type="button"
              onClick={() => setEditLoadAttempt((n) => n + 1)}
              className="px-3 py-1.5 rounded border border-light-error/50 dark:border-dark-error/50 font-label text-label-sm text-light-error dark:text-dark-error hover:bg-light-surface/60 dark:hover:bg-dark-surface/60 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {aiPrefill && (
          <div className="bg-light-primary-container/50 dark:bg-dark-primary-container/30 border border-light-primary/30 dark:border-dark-primary/30 rounded-md p-gutter-md flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-label text-label-md text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span>Pre-filled from AI Event Import — verify before publishing</span>
              </div>
            </div>
            {(aiPrefill.conflicts.length > 0 || aiPrefill.partialDateHints.length > 0) && (
              <ul className="list-disc pl-5 font-body text-body-sm text-light-error dark:text-dark-error space-y-0.5">
                {[...aiPrefill.conflicts, ...aiPrefill.partialDateHints].map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            )}
            {aiPrefill.missingFields.length > 0 && (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Left blank (not in source): {aiPrefill.missingFields.join(', ')}
              </p>
            )}
          </div>
        )}

        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            submitWithState('Published');
          }}
          className="flex flex-col gap-gutter-md sm:gap-gutter-lg"
        >
          {/* 1. Basic Event Information */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
              1. Basic Event Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Event name *</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. VTAPP National Hackathon 2026"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Event category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EventCategory | '')}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                >
                  <option value="">Select category</option>
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Tags (comma separated)</span>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="AI, Systems, 36-hour, Inter-University"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Short description</span>
                <input
                  type="text"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="One-sentence summary shown on event cards"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Detailed description</span>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tracks, agenda, judging criteria, and prerequisites..."
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>
            </div>
          </section>

          {/* 2. Poster Upload and Preview */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
              2. Poster Upload &amp; Preview
            </h2>
            {!posterUrl && pendingPosterFile && pendingPosterPreviewUrl && (
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3 bg-light-surface-container-low dark:bg-dark-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={pendingPosterPreviewUrl}
                    alt={pendingPosterFile.name}
                    className="w-12 h-16 object-contain rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      Imported Poster Staged ({pendingPosterFile.name})
                    </p>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Will optimize and upload to Cloudinary only when you save draft, schedule, or publish.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingPosterFile(null)}
                  className="self-start sm:self-center shrink-0 px-3 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/30"
                >
                  Discard Poster
                </button>
              </div>
            )}
            <ImageUploadDropzone
              purpose="event_poster"
              imageUrl={posterUrl}
              publicId={posterPublicId}
              altText={title || 'Event poster preview'}
              title="Drag & drop poster image or browse"
              emptySubtitle="2:3 portrait, landscape, or square JPG, JPEG, PNG, or WebP"
              onUploaded={(asset) => {
                setPendingPosterFile(null);
                setPosterUrl(asset.url);
                setPosterPublicId(asset.publicId);
              }}
              onRemoveRequested={handleDiscardUnusedPoster}
              onToast={showToast}
            />
          </section>

          {/* 3. Schedule and Venue */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
                3. Schedule &amp; Venue
              </h2>
              <div className="flex items-center gap-2">
                {(formattedSchedule.startFmt.dateLabel || formattedSchedule.startFmt.timeLabel) && (
                  <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {[formattedSchedule.startFmt.dateLabel, formattedSchedule.startFmt.timeLabel]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
                <LifecycleBadge status={formattedSchedule.lifecycle} />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Start date &amp; time</span>
                <input
                  type="datetime-local"
                  value={startDateTime}
                  onChange={(e) => {
                    setStartDateTime(e.target.value);
                    if (e.target.value) setPartialStartDate('');
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
                {!startDateTime && partialStartDate && (
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Extracted date preserved: {partialStartDate} (time not specified)
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">End date &amp; time</span>
                <input
                  type="datetime-local"
                  value={endDateTime}
                  onChange={(e) => {
                    setEndDateTime(e.target.value);
                    if (e.target.value) setPartialEndDate('');
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
                {!endDateTime && partialEndDate && (
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Extracted end date preserved: {partialEndDate}
                  </span>
                )}
                {dateRangeError && (
                  <span role="alert" className="font-body text-body-sm text-light-error dark:text-dark-error">
                    {dateRangeError}
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Mode</span>
                <select
                  value={mode}
                  onChange={(e) =>
                    setMode(
                      e.target.value as 'Offline (On Campus)' | 'Online' | 'Hybrid' | '',
                    )
                  }
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                >
                  <option value="">Select mode</option>
                  <option value="Offline (On Campus)">Offline (On Campus)</option>
                  <option value="Online">Online</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </label>

              <label className="md:col-span-3 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">
                  Campus venue or meeting link
                </span>
                <input
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g. AB-1 Auditorium, VIT-AP"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>
            </div>
          </section>

          {/* 4. Registration Details */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
              4. Registration Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Registration form URL</span>
                <input
                  type="url"
                  value={registrationUrl}
                  onChange={(e) => setRegistrationUrl(e.target.value)}
                  placeholder="https://forms.vitap.ac.in/vtapp-2026"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Registration deadline</span>
                <input
                  type="datetime-local"
                  value={registrationDeadlineIso}
                  onChange={(e) => {
                    setRegistrationDeadlineIso(e.target.value);
                    if (e.target.value) setPartialDeadlineDate('');
                  }}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
                {!registrationDeadlineIso && partialDeadlineDate && (
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Extracted deadline date preserved: {partialDeadlineDate}
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Registration fee</span>
                <input
                  type="text"
                  value={registrationFee}
                  onChange={(e) => setRegistrationFee(e.target.value)}
                  placeholder="₹250 / Team or Free"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Seat / Team capacity</span>
                <input
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="120"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
              </label>
            </div>
          </section>

          {/* 5. Eligibility, Team Size and Prizes */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
              5. Eligibility, Team Size &amp; Prizes
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Eligibility</span>
                <input
                  type="text"
                  value={eligibility}
                  onChange={(e) => setEligibility(e.target.value)}
                  placeholder="e.g. All VIT-AP B.Tech / M.Tech students"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Prize pool</span>
                <input
                  type="text"
                  value={prizePool}
                  onChange={(e) => setPrizePool(e.target.value)}
                  placeholder="₹75,000 + Certificates"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Min team size</span>
                <input
                  type="number"
                  min={1}
                  value={minTeamSize}
                  onChange={(e) => setMinTeamSize(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Max team size</span>
                <input
                  type="number"
                  min={1}
                  value={maxTeamSize}
                  onChange={(e) => setMaxTeamSize(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
              </label>
            </div>
          </section>

          {/* 6. On Duty (OD) Information */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  6. On Duty (OD) Information
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Choose whether On Duty (OD) is available for this event. New events default to No OD.
                </p>
              </div>
              <span
                className={`self-start sm:self-auto shrink-0 font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full whitespace-nowrap ${odBadgeClass}`}
              >
                {odBadgeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">OD status</span>
                <select
                  value={odStatus}
                  onChange={(e) => setOdStatus(e.target.value as OdStatus)}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                >
                  {isLegacyOd && (
                    <option value="not-confirmed" disabled>
                      OD Not Confirmed (Legacy — preserved)
                    </option>
                  )}
                  <option value="none">No OD</option>
                  <option value="available">OD Available</option>
                </select>
                {isLegacyOd && (
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Historical status will stay preserved unless you explicitly choose OD Available or No OD.
                  </span>
                )}
              </label>
            </div>
          </section>

          {/* 7. Organizer and Contact Details */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
              7. Organizer &amp; Contact Details
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">
                  Organizing club or department
                </span>
                <input
                  type="text"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  placeholder="e.g. SCOPE & Microsoft Student Chapter"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Organizer name</span>
                <input
                  type="text"
                  value={organizerContactName}
                  onChange={(e) => setOrganizerContactName(e.target.value)}
                  placeholder="e.g. Ananya Rao"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Contact number</span>
                <input
                  type="tel"
                  value={organizerPhone}
                  onChange={(e) => setOrganizerPhone(e.target.value)}
                  placeholder="+91 98490 21450"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Email address</span>
                <input
                  type="email"
                  value={organizerEmail}
                  onChange={(e) => setOrganizerEmail(e.target.value)}
                  placeholder="vtapp.hack@vitap.ac.in"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Official announcement link</span>
                <input
                  type="url"
                  value={officialAnnouncementUrl}
                  onChange={(e) => setOfficialAnnouncementUrl(e.target.value)}
                  placeholder="https://vitap.ac.in/notices/vtapp-2026"
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
              </label>
            </div>
          </section>

          {/* 8. Visibility and Publishing Settings */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
              8. Visibility &amp; Publishing Settings
            </h2>

            <div className="flex items-center justify-between gap-gutter-md pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div>
                <span className="font-label text-label-lg block">
                  Feature on Homepage Showcase
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pin this event to the large editorial hero showcase on VIT AP Campus Events.
                </span>
              </div>
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                aria-label="Feature on Homepage Showcase"
                className="w-5 h-5 rounded border-light-outline dark:border-dark-outline text-light-primary dark:text-dark-primary"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Visibility</span>
                <select
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(
                      e.target.value as NonNullable<CampusEvent['visibility']>,
                    )
                  }
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                >
                  <option>Public (All Visitors &amp; Students)</option>
                  <option>VIT-AP Logged-in Students Only</option>
                  <option>Unlisted (Direct Link Only)</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">
                  Scheduled publish time
                </span>
                <input
                  type="datetime-local"
                  value={scheduledPublishTime}
                  onChange={(e) => setScheduledPublishTime(e.target.value)}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-md font-mono"
                />
              </label>
            </div>
          </section>

          {/* Live Event Preview Summary */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md sm:text-title-lg">Live Event Preview</h2>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
              >
                Open Card Modal
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low">
              <div className="md:col-span-5 aspect-[2/3] max-h-[420px] w-full bg-light-surface-container dark:bg-dark-surface-container relative flex items-center justify-center">
                {previewPosterSrc ? (
                  <EventPosterImage
                    src={previewPosterSrc}
                    alt={title || 'Event poster'}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Upload poster to preview
                  </div>
                )}
                <div className="absolute top-2.5 right-2.5">
                  <OdBadge status={odStatus} compact overlay />
                </div>
              </div>
              <div className="md:col-span-7 p-gutter-md flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {category && (
                      <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                        {category}
                      </span>
                    )}
                    <LifecycleBadge status={formattedSchedule.lifecycle} />
                    {mode && (
                      <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {mode}
                      </span>
                    )}
                  </div>
                  <h3 className="font-title text-title-lg">
                    {title || 'Untitled Campus Event'}
                  </h3>
                  {shortDescription.trim() && (
                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {shortDescription}
                    </p>
                  )}
                </div>
                {(formattedSchedule.startFmt.dateLabel ||
                  formattedSchedule.startFmt.timeLabel ||
                  venue.trim() ||
                  prizeOrFeeSummary ||
                  minTeamSize.trim() ||
                  maxTeamSize.trim()) && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    {(formattedSchedule.startFmt.dateLabel || formattedSchedule.startFmt.timeLabel) && (
                      <span>
                        {[formattedSchedule.startFmt.dateLabel, formattedSchedule.startFmt.timeLabel]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                    {venue.trim() && <span>{venue.trim()}</span>}
                    {prizeOrFeeSummary && <span>{prizeOrFeeSummary}</span>}
                    {(minTeamSize.trim() || maxTeamSize.trim()) && (
                      <span>
                        Team {minTeamSize.trim() && maxTeamSize.trim()
                          ? `${minTeamSize.trim()}–${maxTeamSize.trim()}`
                          : minTeamSize.trim() || maxTeamSize.trim()}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        </form>
      </main>

      {/* Preview Modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Card Preview"
        subtitle={[category, formattedSchedule.lifecycle].filter(Boolean).join(' · ')}
        maxWidthClass="max-w-md"
      >
        <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
          <div className="relative aspect-[2/3] max-h-[440px] w-full bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-center">
            <EventPosterImage
              src={previewPosterSrc}
              alt={title || 'Event preview'}
              className="w-full h-full object-contain"
            />
            <div className="absolute top-2.5 right-2.5">
              <OdBadge status={odStatus} compact overlay />
            </div>
          </div>
          <div className="p-gutter-md space-y-2">
            {(category || mode) && (
              <div className="flex items-center justify-between gap-2">
                {category && (
                  <span className="font-label text-[11px] text-light-primary dark:text-dark-primary">
                    {category}
                  </span>
                )}
                {mode && (
                  <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {mode}
                  </span>
                )}
              </div>
            )}
            <h3 className="font-title text-title-md">
              {title || 'Untitled Campus Event'}
            </h3>
            {(formattedSchedule.startFmt.dateLabel || venue.trim()) && (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {[formattedSchedule.startFmt.dateLabel, venue.trim()].filter(Boolean).join(' · ')}
              </p>
            )}
            {(organizer.trim() || prizeOrFeeSummary) && (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {[organizer.trim(), prizeOrFeeSummary].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>
      </Modal>

      {/* Schedule Modal */}
      <Modal
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title="Schedule Publication"
        subtitle="Choose when this event should go live automatically."
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-gutter-md">
          <input
            type="datetime-local"
            value={scheduledPublishTime}
            onChange={(e) => setScheduledPublishTime(e.target.value)}
            className="w-full px-gutter-sm py-1.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm font-mono"
          />
          <div className="flex justify-end gap-gutter-xs">
            <button
              type="button"
              onClick={() => setScheduleModalOpen(false)}
              className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setScheduleModalOpen(false);
                submitWithState('Scheduled', scheduledPublishTime || startDateTime);
              }}
              className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
            >
              Confirm Schedule
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
