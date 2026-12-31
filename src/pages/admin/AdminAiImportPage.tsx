import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import {
  AiExtractedEventFormPrefill,
  AiFieldSource,
  blobToBase64,
  buildEventPayloadFromAiDraft,
  buildPreviewCampusEventFromDraft,
  findPotentialDuplicateEvents,
  MAX_AI_IMPORT_TEXT_CHARS_UI,
  validateAiImportSourceFile,
} from '../../lib/aiEventImport';
import { auth } from '../../lib/firebase';
import {
  compressImageForUpload,
  formatFileSizeLabel,
  optimizePosterImageClient,
  uploadImageWithProgress,
  validateImageFileClient,
} from '../../lib/imageUpload';
import { adminAiApi } from '../../lib/superAdminApi';
import { formatEntryFee, formatPrizePool } from '../../lib/eventFormatting';
import { validateEventDateRange } from '../../lib/eventLifecycle';
import { EventCategory, OdStatus } from '../../types';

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

export function AdminAiImportPage() {
  const {
    events,
    pastEvents,
    hasMoreEvents,
    loadingMoreEvents,
    loadMoreEvents,
    addEvent,
    updateEvent,
    loadEventById,
    ensureCollectionLoaded,
    showToast,
  } = useAppState();
  const { routeBase } = usePortalShell();
  const navigate = useNavigate();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const reviewSectionRef = useRef<HTMLElement>(null);
  const originalImageFileRef = useRef<File | null>(null);
  const saveLockRef = useRef(false);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceFileKind, setSourceFileKind] = useState<'image' | 'pdf' | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string>('');
  const [optimizingImage, setOptimizingImage] = useState(false);
  const [compressionStats, setCompressionStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
    reductionPercent: number;
    wasCompressed: boolean;
    qualityPreservedNote?: string;
    detectedQrUrls?: string[];
  } | null>(null);
  const [detectedQrUrls, setDetectedQrUrls] = useState<string[]>([]);
  const [announcementText, setAnnouncementText] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<AiExtractedEventFormPrefill | null>(null);
  const [wasDeduped, setWasDeduped] = useState(false);
  const [extractionDurationMs, setExtractionDurationMs] = useState<number | null>(null);

  const [savingDraft, setSavingDraft] = useState(false);
  const [savedDraftId, setSavedDraftId] = useState<string | null>(null);
  const [uploadedPosterMeta, setUploadedPosterMeta] = useState<{
    url: string;
    publicId: string;
    fileSignature: string;
  } | null>(null);

  const [openSections, setOpenSections] = useState({
    basic: true,
    scheduleVenue: true,
    registration: true,
    eligibility: false,
    organizer: false,
    od: true,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    return () => {
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
    };
  }, [sourcePreviewUrl]);

  const clearAttachment = () => {
    originalImageFileRef.current = null;
    setSourceFile(null);
    setSourceFileKind(null);
    setCompressionStats(null);
    setDetectedQrUrls([]);
    setUploadedPosterMeta(null);
    if (sourcePreviewUrl) {
      URL.revokeObjectURL(sourcePreviewUrl);
      setSourcePreviewUrl('');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleSelectedAttachment = async (file: File | undefined) => {
    if (!file || extracting || savingDraft || optimizingImage) return;
    setErrorMsg(null);
    const check = await validateAiImportSourceFile(file);
    if (!check.ok || !check.kind) {
      const msg = check.error ?? 'Unsupported file.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      return;
    }

    if (check.kind === 'pdf') {
      originalImageFileRef.current = null;
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
      setSourceFile(file);
      setSourceFileKind('pdf');
      setCompressionStats(null);
      setDetectedQrUrls([]);
      setUploadedPosterMeta(null);
      setSourcePreviewUrl('');
      return;
    }

    setOptimizingImage(true);
    try {
      // Retain original image in browser memory without mutating it
      originalImageFileRef.current = file;
      const optimized = await optimizePosterImageClient(file);
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
      setSourceFile(optimized.file);
      setSourceFileKind('image');
      setDetectedQrUrls(optimized.detectedQrUrls);
      setCompressionStats({
        originalBytes: optimized.originalBytes,
        compressedBytes: optimized.compressedBytes,
        reductionPercent: optimized.reductionPercent,
        wasCompressed: optimized.wasCompressed,
        qualityPreservedNote: optimized.qualityPreservedNote,
        detectedQrUrls: optimized.detectedQrUrls,
      });
      setUploadedPosterMeta(null);
      // Display sharp original preview in browser memory when <= 6 MB; otherwise high-quality optimized preview
      const previewSource = file.size <= 6 * 1024 * 1024 ? file : optimized.file;
      setSourcePreviewUrl(URL.createObjectURL(previewSource));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process selected poster image.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setOptimizingImage(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    void handleSelectedAttachment(e.dataTransfer.files?.[0]);
  };

  const handleExtract = async () => {
    if (extracting) return;
    const trimmedText = announcementText.trim();
    if (!sourceFile && !trimmedText) {
      setErrorMsg('Upload a poster/PDF or paste an event announcement first.');
      return;
    }
    if (trimmedText.length > MAX_AI_IMPORT_TEXT_CHARS_UI) {
      setErrorMsg(
        `Announcement text exceeds ${MAX_AI_IMPORT_TEXT_CHARS_UI.toLocaleString()} characters.`,
      );
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Administrator sign-in is required to run AI Event Import.');
      return;
    }

    setExtracting(true);
    setErrorMsg(null);

    try {
      let attachmentBase64 = '';
      let attachmentMimeType = '';

      if (sourceFile) {
        // Image is already adaptively optimized locally upon selection; PDF stays untouched.
        attachmentBase64 = await blobToBase64(sourceFile);
        attachmentMimeType =
          sourceFileKind === 'pdf'
            ? 'application/pdf'
            : sourceFile.type || 'image/webp';
      }

      const idToken = await user.getIdToken(false);
      const res = await adminAiApi.extractEvent(idToken, {
        ...(trimmedText ? { text: trimmedText } : {}),
        ...(attachmentBase64
          ? { attachmentBase64, attachmentMimeType }
          : {}),
        ...(detectedQrUrls.length > 0 ? { detectedQrUrls } : {}),
      });

      setDraft({
        ...res.formPrefill,
        odStatus: res.formPrefill.odStatus === 'available' ? 'available' : 'none',
      });
      setWasDeduped(Boolean(res.deduped));
      setExtractionDurationMs(res.timingsMs?.totalMs ?? null);
      setSavedDraftId(null);
      setUploadedPosterMeta(null);
      setOpenSections({
        basic: true,
        scheduleVenue: true,
        registration: true,
        eligibility: Boolean(
          res.formPrefill.eligibility ||
            res.formPrefill.minTeamSize ||
            res.formPrefill.maxTeamSize ||
            res.formPrefill.prizePool,
        ),
        organizer: Boolean(
          res.formPrefill.organizer ||
            res.formPrefill.organizerContactName ||
            res.formPrefill.organizerPhone ||
            res.formPrefill.organizerEmail,
        ),
        od: true,
      });
      window.setTimeout(() => {
        reviewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
      showToast(
        res.deduped
          ? 'Loaded verified extraction from recent cache'
          : 'Event details extracted — review before publishing',
        'success',
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to extract event details right now.';
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setExtracting(false);
    }
  };

  const duplicateMatches = useMemo(() => {
    if (!draft) return [];
    const candidates = [...events, ...pastEvents].filter((ev) => ev.id !== savedDraftId);
    return findPotentialDuplicateEvents(
      draft.title,
      draft.startDateTime,
      candidates,
    );
  }, [draft, events, pastEvents, savedDraftId]);

  useEffect(() => {
    if (draft) {
      void ensureCollectionLoaded('events');
    }
  }, [draft, ensureCollectionLoaded]);

  const updateDraftField = <K extends keyof AiExtractedEventFormPrefill>(
    key: K,
    val: AiExtractedEventFormPrefill[K],
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const updateIndependentDateTime = (
    kind: 'start' | 'end' | 'deadline',
    part: 'date' | 'time',
    val: string,
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      if (kind === 'start') {
        const nextDate = part === 'date' ? val : prev.startDate;
        const nextTime = part === 'time' ? val : prev.startTime;
        return {
          ...prev,
          startDate: nextDate,
          startTime: nextTime,
          startDateTime: nextDate && nextTime ? `${nextDate}T${nextTime}` : '',
        };
      }
      if (kind === 'end') {
        const nextDate = part === 'date' ? val : prev.endDate;
        const nextTime = part === 'time' ? val : prev.endTime;
        const resolvedDate = nextDate || (nextTime ? prev.startDate : '');
        return {
          ...prev,
          endDate: nextDate,
          endTime: nextTime,
          endDateTime: resolvedDate && nextTime ? `${resolvedDate}T${nextTime}` : '',
        };
      }
      const nextDate = part === 'date' ? val : prev.registrationDeadlineDate;
      const nextTime = part === 'time' ? val : prev.registrationDeadlineTime;
      return {
        ...prev,
        registrationDeadlineDate: nextDate,
        registrationDeadlineTime: nextTime,
        registrationDeadlineIso: nextDate && nextTime ? `${nextDate}T${nextTime}` : '',
      };
    });
  };

  const livePreviewEvent = useMemo(() => {
    if (!draft) return null;
    return buildPreviewCampusEventFromDraft(
      draft,
      sourceFileKind === 'image' ? sourcePreviewUrl : '',
    );
  }, [draft, sourceFileKind, sourcePreviewUrl]);

  const ensureDraftPosterUploaded = async (): Promise<{
    url: string;
    publicId: string;
  }> => {
    if (!sourceFile || sourceFileKind !== 'image') {
      return { url: '', publicId: '' };
    }
    const fileSig = `${sourceFile.name}:${sourceFile.size}:${sourceFile.lastModified}`;
    if (uploadedPosterMeta?.fileSignature === fileSig) {
      return { url: uploadedPosterMeta.url, publicId: uploadedPosterMeta.publicId };
    }
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Administrator sign-in is required to upload posters.');
    }
    const idToken = await user.getIdToken();
    const check = await validateImageFileClient(sourceFile);
    let uploadBlob: Blob = sourceFile;
    let uploadMime: string = check.detectedMime ?? sourceFile.type ?? 'image/webp';
    let uploadName = sourceFile.name;

    // Only run canvas compression if not already within Cloudinary's <= 1 MB validated limit
    if (!check.ok) {
      const compressed = await compressImageForUpload(sourceFile);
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
    setUploadedPosterMeta({
      url: uploaded.url,
      publicId: uploaded.publicId,
      fileSignature: fileSig,
    });
    return { url: uploaded.url, publicId: uploaded.publicId };
  };

  const resolveExistingSavedDraft = async (draftId: string) => {
    const inMemory = [...events, ...pastEvents].find((ev) => ev.id === draftId);
    if (inMemory) return inMemory;
    return loadEventById(draftId);
  };

  const handleSaveAsDraft = async () => {
    if (!draft || savingDraft || extracting || saveLockRef.current) return;
    if (!auth.currentUser) {
      showToast('Administrator sign-in is required to save event drafts.', 'error');
      return;
    }
    const dateError = validateEventDateRange(
      draft.startDateTime || draft.startDate,
      draft.endDateTime || draft.endDate,
    );
    if (dateError) {
      showToast(dateError, 'error');
      return;
    }

    saveLockRef.current = true;
    setSavingDraft(true);
    try {
      const { url: posterUrl, publicId: posterPublicId } = await ensureDraftPosterUploaded();
      const payload = buildEventPayloadFromAiDraft(draft, {
        posterUrl,
        posterPublicId,
        publishState: 'Draft',
      });

      if (savedDraftId) {
        const existingSaved = await resolveExistingSavedDraft(savedDraftId);
        if (!existingSaved) {
          setSavedDraftId(null);
          showToast(
            'The previously saved draft was deleted or is unavailable. Click Save as Draft again to save a new copy.',
            'error',
          );
          return;
        }
        await updateEvent(existingSaved.id, {
          ...payload,
          posterUrl: posterUrl || existingSaved.posterUrl,
          posterPublicId: posterPublicId || existingSaved.posterPublicId,
        });
        showToast('Draft updated cleanly without duplicates', 'success');
      } else {
        const created = await addEvent(payload);
        setSavedDraftId(created.id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save draft to Firestore.', 'error');
    } finally {
      saveLockRef.current = false;
      setSavingDraft(false);
    }
  };

  const handleReviewAndPublish = async () => {
    if (!draft || savingDraft || extracting || saveLockRef.current) return;
    const dateError = validateEventDateRange(
      draft.startDateTime || draft.startDate,
      draft.endDateTime || draft.endDate,
    );
    if (dateError) {
      showToast(dateError, 'error');
      return;
    }
    if (savedDraftId) {
      saveLockRef.current = true;
      setSavingDraft(true);
      try {
        const existingSaved = await resolveExistingSavedDraft(savedDraftId);
        if (!existingSaved) {
          setSavedDraftId(null);
          showToast(
            'The previously saved draft was deleted or is unavailable. Click Review & Publish again to open a new draft.',
            'error',
          );
          return;
        }
        const { url: posterUrl, publicId: posterPublicId } = await ensureDraftPosterUploaded();
        const payload = buildEventPayloadFromAiDraft(draft, {
          posterUrl: posterUrl || existingSaved.posterUrl,
          posterPublicId: posterPublicId || existingSaved.posterPublicId,
          publishState: 'Draft',
        });
        await updateEvent(existingSaved.id, payload);
        navigate(`${routeBase}/events/${existingSaved.id}/edit`);
        return;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to sync latest edits before opening editor.',
          'error',
        );
        return;
      } finally {
        saveLockRef.current = false;
        setSavingDraft(false);
      }
    }

    navigate(`${routeBase}/events/new`, {
      state: {
        aiPrefill: draft,
        ...(sourceFile && sourceFileKind === 'image' ? { aiPosterFile: sourceFile } : {}),
      },
    });
  };

  const inputClass = (isEmpty: boolean) =>
    `w-full min-w-0 min-h-[42px] sm:min-h-[38px] px-3 py-2 rounded bg-light-surface dark:bg-dark-surface border text-[16px] sm:text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:outline-none ${
      isEmpty
        ? 'border-dashed border-warning/60 dark:border-warning/50'
        : 'border-light-outline-variant dark:border-dark-outline-variant'
    }`;

  const resolveFieldSource = (
    keys: string | string[],
    isPresent: boolean,
  ): AiFieldSource | null => {
    if (!isPresent || !draft?.fieldSources) return null;
    const keyList = Array.isArray(keys) ? keys : [keys];
    const found = new Set<AiFieldSource>();
    for (const k of keyList) {
      const val = draft.fieldSources[k];
      if (val) found.add(val);
    }
    if (found.size === 0) return null;
    if (found.has('both') || (found.has('poster') && found.has('text'))) return 'both';
    return found.has('poster') ? 'poster' : 'text';
  };

  const renderFieldLabel = (
    label: string,
    keys: string | string[],
    isPresent: boolean,
  ) => {
    const src = resolveFieldSource(keys, isPresent);
    const badgeLabel =
      src === 'both' ? 'From Both' : src === 'poster' ? 'From Poster' : src === 'text' ? 'From Text' : '';
    const badgeStyle =
      src === 'both'
        ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/40 text-light-primary dark:text-dark-primary'
        : src === 'poster'
          ? 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant';
    return (
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="font-label text-label-sm truncate">{label}</span>
        {badgeLabel && (
          <span
            className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] leading-none shrink-0 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 ${badgeStyle}`}
          >
            {badgeLabel}
          </span>
        )}
      </div>
    );
  };

  const renderSectionToggle = (
    key: keyof typeof openSections,
    label: string,
    summaryText?: string,
  ) => (
    <button
      type="button"
      onClick={() => toggleSection(key)}
      aria-expanded={openSections[key]}
      className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left bg-light-surface-container-low/70 dark:bg-dark-surface-container-low/70 hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-title text-[14px] sm:text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
          {label}
        </span>
        {summaryText && (
          <span className="px-1.5 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
            {summaryText}
          </span>
        )}
      </div>
      <span
        className={`material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 transition-transform duration-150 ${
          openSections[key] ? 'rotate-180' : ''
        }`}
        aria-hidden="true"
      >
        expand_more
      </span>
    </button>
  );

  return (
    <AdminLayout
      title="AI Event Import"
      breadcrumb="AI Event Import"
    >
      <div
        className={`w-full max-w-5xl min-w-0 space-y-4 sm:space-y-gutter-lg ${
          draft && !extracting ? 'pb-28 md:pb-4' : 'pb-4'
        }`}
      >
        {/* Minimal Mobile Header Strip + Back Navigation (desktop already has breadcrumb bar) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`${routeBase}/events`)}
              aria-label="Back to events"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="min-w-0">
              <h1 className="font-headline text-[19px] sm:text-headline-md leading-tight text-light-on-surface dark:text-dark-on-surface truncate">
                AI Event Import
              </h1>
              <p className="hidden sm:block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Extract structured campus event details from posters, PDFs, or announcement text with zero fabrication.
              </p>
            </div>
          </div>
        </div>

        {/* Source Input Workspace */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 sm:p-gutter-lg space-y-3.5 sm:space-y-gutter-md">
          <div className="flex items-center justify-between gap-2 pb-2 sm:pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[18px] sm:text-[20px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                auto_awesome
              </span>
              <h2 className="font-title text-[15px] sm:text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                Import Event Source
              </h2>
            </div>
            <span className="hidden sm:inline font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Upload a poster/PDF, paste text, or combine both
            </span>
          </div>

          {/* Mobile Quick Upload Actions (Gallery/Files, Camera Photo, Focus Text) */}
          <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 lg:hidden">
            <button
              type="button"
              disabled={extracting || optimizingImage}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface flex items-center min-[360px]:flex-col min-[360px]:justify-center gap-2 min-[360px]:gap-1 text-left min-[360px]:text-center active:scale-[0.99] transition-transform disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[19px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                photo_library
              </span>
              <span className="font-label text-[11.5px] leading-tight">
                Gallery / Files
              </span>
            </button>

            <button
              type="button"
              disabled={extracting || optimizingImage}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface flex items-center min-[360px]:flex-col min-[360px]:justify-center gap-2 min-[360px]:gap-1 text-left min-[360px]:text-center active:scale-[0.99] transition-transform disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[19px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                photo_camera
              </span>
              <span className="font-label text-[11.5px] leading-tight">
                Take Photo
              </span>
            </button>

            <button
              type="button"
              disabled={extracting}
              onClick={() => textareaRef.current?.focus()}
              className="min-h-[44px] px-2.5 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface flex items-center min-[360px]:flex-col min-[360px]:justify-center gap-2 min-[360px]:gap-1 text-left min-[360px]:text-center active:scale-[0.99] transition-transform disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[19px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                content_paste
              </span>
              <span className="font-label text-[11.5px] leading-tight">
                Paste Text
              </span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf"
            onChange={(e) => void handleSelectedAttachment(e.target.files?.[0])}
            className="sr-only"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            capture="environment"
            onChange={(e) => void handleSelectedAttachment(e.target.files?.[0])}
            className="sr-only"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-gutter-md">
            {/* Option 1: Import Poster / PDF */}
            <div className="lg:col-span-5 flex flex-col gap-2 min-w-0">
              <div className="hidden lg:flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Poster or PDF Attachment
                </span>
                {sourceFile && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={extracting || optimizingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={extracting || optimizingImage}
                      onClick={clearAttachment}
                      className="font-label text-[11px] text-light-error dark:text-dark-error hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              {optimizingImage ? (
                <div className="min-h-[120px] lg:min-h-[210px] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-4 flex flex-col items-center justify-center text-center gap-1.5">
                  <span className="material-symbols-outlined text-[24px] text-light-primary dark:text-dark-primary animate-spin" aria-hidden="true">
                    progress_activity
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                    Optimizing poster quality locally...
                  </span>
                </div>
              ) : sourceFile ? (
                <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <div className="flex flex-row lg:flex-col items-center lg:items-stretch">
                    {sourceFileKind === 'image' && sourcePreviewUrl ? (
                      <div className="w-24 h-32 lg:w-full lg:h-auto lg:aspect-[2/3] lg:max-h-[260px] shrink-0 flex items-center justify-center bg-light-surface-container dark:bg-dark-surface-container p-1.5 lg:p-2">
                        <img
                          src={sourcePreviewUrl}
                          alt={sourceFile.name}
                          className="w-full h-full object-contain rounded-sm"
                        />
                      </div>
                    ) : (
                      <div className="w-24 h-24 lg:w-full lg:min-h-[180px] shrink-0 p-3 flex flex-col items-center justify-center gap-1 text-center bg-light-surface-container dark:bg-dark-surface-container">
                        <span className="material-symbols-outlined text-[28px] lg:text-[36px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                          picture_as_pdf
                        </span>
                      </div>
                    )}

                    <div className="flex-1 min-w-0 p-2.5 lg:px-3 lg:py-2 lg:border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1 font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="truncate text-light-on-surface dark:text-dark-on-surface font-medium">
                          {sourceFile.name}
                        </span>
                        <span className="shrink-0">
                          {formatFileSizeLabel(sourceFile.size)}
                        </span>
                      </div>
                      {sourceFileKind === 'image' && compressionStats && (
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                          {compressionStats.wasCompressed ? (
                            <span className="text-light-primary dark:text-dark-primary font-medium">
                              {formatFileSizeLabel(compressionStats.originalBytes)} →{' '}
                              {formatFileSizeLabel(compressionStats.compressedBytes)} (-
                              {compressionStats.reductionPercent}%)
                            </span>
                          ) : (
                            <span>Original quality preserved (≤ 1 MB)</span>
                          )}
                          {compressionStats.qualityPreservedNote && (
                            <span>Text clarity preserved</span>
                          )}
                        </div>
                      )}
                      {detectedQrUrls.length > 0 && (
                        <div className="text-[10px] text-light-primary dark:text-dark-primary truncate">
                          QR detected: {detectedQrUrls[0]}
                        </div>
                      )}
                      <div className="flex lg:hidden items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={extracting || optimizingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[32px] px-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-[11px] text-light-primary dark:text-dark-primary"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          disabled={extracting || optimizingImage}
                          onClick={clearAttachment}
                          className="min-h-[32px] px-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-[11px] text-light-error dark:text-dark-error"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={extracting || optimizingImage}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  className={`hidden lg:flex min-h-[210px] rounded-md border-2 border-dashed p-gutter-md flex-col items-center justify-center text-center gap-2 transition-colors duration-state-change ${
                    dragActive
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/40 dark:bg-dark-primary-container/30'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-outline dark:hover:border-dark-outline'
                  }`}
                >
                  <span className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                    upload_file
                  </span>
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Drop poster or PDF here, or browse
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    PNG, JPG, WebP up to 20 MB (≤ 1 MB kept untouched) · PDF max 3 MB
                  </span>
                </button>
              )}
            </div>

            {/* Option 2: Paste Announcement Text */}
            <div className="lg:col-span-7 flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="ai-import-text"
                  className="font-label text-label-sm sm:text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Announcement Text
                </label>
                {announcementText && (
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={() => setAnnouncementText('')}
                    className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:underline"
                  >
                    Clear text
                  </button>
                )}
              </div>
              <textarea
                ref={textareaRef}
                id="ai-import-text"
                rows={5}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                disabled={extracting}
                placeholder="Paste email notice, WhatsApp announcement, or event description..."
                className="w-full min-w-0 flex-1 min-h-[120px] lg:min-h-[210px] px-3 py-2 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-[16px] sm:text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-y"
              />
              <div className="flex items-center justify-between font-mono text-[10.5px] sm:text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="truncate pr-2">Missing details stay empty — nothing fabricated.</span>
                <span className="shrink-0">{announcementText.length.toLocaleString()} / {MAX_AI_IMPORT_TEXT_CHARS_UI.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-md border border-light-error/30 dark:border-dark-error/30 bg-light-error-container/50 dark:bg-dark-error-container/30 text-body-sm text-light-error dark:text-dark-error flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                  error_outline
                </span>
                <span className="break-words">{errorMsg}</span>
              </div>
              <button
                type="button"
                disabled={extracting}
                onClick={() => void handleExtract()}
                className="shrink-0 min-h-[36px] inline-flex items-center gap-1 px-3 py-1 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-surface dark:bg-dark-surface font-label text-label-sm hover:opacity-90"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  refresh
                </span>
                <span>Retry</span>
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <p className="hidden sm:block font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Posters upload to Cloudinary only when you save a draft or publish.
            </p>
            <button
              type="button"
              disabled={extracting || optimizingImage || (!sourceFile && !announcementText.trim())}
              onClick={() => void handleExtract()}
              className="w-full sm:w-auto min-h-[46px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50 transition-all duration-state-change"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${extracting ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                {extracting ? 'progress_activity' : 'auto_awesome'}
              </span>
              <span>{extracting ? 'Extracting Event Details...' : 'Extract Event Details'}</span>
            </button>
          </div>
        </section>

        {/* Compact Loading Indicator */}
        {extracting && (
          <div
            role="status"
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 sm:p-gutter-md space-y-2.5"
          >
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[18px] animate-spin shrink-0" aria-hidden="true">
                progress_activity
              </span>
              <span className="font-label text-label-sm sm:text-label-md">
                Extracting structured details in IST...
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
              <div className="h-full w-2/3 rounded-full bg-light-primary dark:bg-dark-primary animate-pulse" />
            </div>
          </div>
        )}

        {/* Extracted Review & Edit Workspace */}
        {draft && !extracting && (
          <section
            ref={reviewSectionRef}
            className="scroll-mt-16 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-3.5 sm:p-gutter-lg space-y-4 sm:space-y-gutter-md"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-title text-[16px] sm:text-title-lg text-light-on-surface dark:text-dark-on-surface">
                    Extracted Details Review
                  </h2>
                  {wasDeduped && (
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Cached result
                    </span>
                  )}
                  {extractionDurationMs !== null && !wasDeduped && (
                    <span className="px-2 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {(extractionDurationMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>
                <p className="font-body text-[12px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Dashed fields were absent in the source and remain blank.
                </p>
              </div>
              <button
                type="button"
                disabled={savingDraft || extracting}
                onClick={() => void handleReviewAndPublish()}
                className="hidden md:inline-flex shrink-0 items-center justify-center gap-1.5 h-10 px-5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50 transition-opacity"
              >
                <span>Review &amp; Publish</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>

            {/* Duplicate Event Detection Banner */}
            {duplicateMatches.length > 0 && (
              <div className="p-3.5 rounded-md border border-warning/40 bg-light-warning-container/60 dark:bg-dark-warning-container/30 flex flex-col gap-1.5">
                <div className="flex items-center gap-2 font-label text-label-md text-light-on-warning-container dark:text-dark-on-warning-container">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    content_copy
                  </span>
                  <span>Potential Duplicate Event Detected</span>
                </div>
                <ul className="space-y-1">
                  {duplicateMatches.map((m) => (
                    <li
                      key={m.event.id}
                      className="flex flex-wrap items-center justify-between gap-2 font-body text-body-sm text-light-on-warning-container dark:text-dark-on-warning-container"
                    >
                      <span>
                        <strong>{m.event.title}</strong> · {m.reason} ({m.event.publishState})
                      </span>
                      <Link
                        to={`${routeBase}/events/${m.event.id}/edit`}
                        className="font-label text-label-sm underline underline-offset-2"
                      >
                        Edit existing →
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {hasMoreEvents && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low/60 dark:bg-dark-surface-container-low/60 text-body-sm">
                <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Duplicate check scanned {events.length} loaded active event(s).
                </span>
                <button
                  type="button"
                  disabled={loadingMoreEvents}
                  onClick={() => void loadMoreEvents()}
                  className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline disabled:opacity-50"
                >
                  {loadingMoreEvents ? 'Loading...' : 'Load more events to verify'}
                </button>
              </div>
            )}

            {/* Conflicts, Partial Dates & Missing Fields Summary */}
            {(draft.conflicts.length > 0 ||
              draft.partialDateHints.length > 0 ||
              draft.missingFields.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(draft.conflicts.length > 0 || draft.partialDateHints.length > 0) && (
                  <div className="p-3 rounded-md border border-light-error/30 dark:border-dark-error/30 bg-light-error-container/30 dark:bg-dark-error-container/20 space-y-1">
                    <p className="font-label text-label-sm text-light-error dark:text-dark-error flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        warning_amber
                      </span>
                      <span>Flagged for Review</span>
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 font-body text-[12px] text-light-on-surface dark:text-dark-on-surface">
                      {[...draft.conflicts, ...draft.partialDateHints].map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {draft.missingFields.length > 0 && (
                  <div
                    className={`p-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low space-y-1.5 ${
                      draft.conflicts.length === 0 && draft.partialDateHints.length === 0
                        ? 'md:col-span-2'
                        : ''
                    }`}
                  >
                    <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Not Found in Source (Left Blank)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.missingFields.map((field) => (
                        <span
                          key={field}
                          className="px-2 py-0.5 rounded bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        >
                          {field}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Extracted Form Sections (Essential Sections Expanded by Default) */}
            <div className="space-y-2.5 sm:space-y-3">
              {/* 1. Basic Details */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                {renderSectionToggle(
                  'basic',
                  'Basic Details',
                  [draft.title.trim(), draft.category, draft.description.trim()].filter(Boolean).length
                    ? `${[draft.title.trim(), draft.category, draft.description.trim()].filter(Boolean).length} filled`
                    : undefined,
                )}
                {openSections.basic && (
                  <div className="p-3 sm:p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-3 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <label className="md:col-span-2 flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Event Name', 'title', Boolean(draft.title.trim()))}
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => updateDraftField('title', e.target.value)}
                        className={inputClass(!draft.title.trim())}
                      />
                    </label>

                    <label className="md:col-span-2 flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Category', 'category', Boolean(draft.category))}
                      <select
                        value={draft.category}
                        onChange={(e) => updateDraftField('category', e.target.value as EventCategory | '')}
                        className={inputClass(!draft.category)}
                      >
                        <option value="">Not specified</option>
                        {CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="md:col-span-2 flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Short Description', 'shortDescription', Boolean(draft.shortDescription.trim()))}
                      <input
                        type="text"
                        value={draft.shortDescription}
                        onChange={(e) => updateDraftField('shortDescription', e.target.value)}
                        className={inputClass(!draft.shortDescription.trim())}
                      />
                    </label>

                    <label className="md:col-span-2 flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Detailed Description', 'description', Boolean(draft.description.trim()))}
                      <textarea
                        rows={4}
                        value={draft.description}
                        onChange={(e) => updateDraftField('description', e.target.value)}
                        className={`${inputClass(!draft.description.trim())} min-h-[100px]`}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 2. Date & Venue */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                {renderSectionToggle(
                  'scheduleVenue',
                  'Date & Venue',
                  draft.startDate || draft.venue.trim() ? 'Available' : 'Empty',
                )}
                {openSections.scheduleVenue && (
                  <div className="p-3 sm:p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-3 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <div className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Start Date & Time (IST)', ['startDate', 'startTime'], Boolean(draft.startDate || draft.startTime))}
                      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
                        <input
                          type="date"
                          aria-label="Start Date (IST)"
                          value={draft.startDate}
                          onChange={(e) => updateIndependentDateTime('start', 'date', e.target.value)}
                          className={`${inputClass(!draft.startDate)} font-mono`}
                        />
                        <input
                          type="time"
                          aria-label="Start Time (IST)"
                          value={draft.startTime}
                          onChange={(e) => updateIndependentDateTime('start', 'time', e.target.value)}
                          className={`${inputClass(!draft.startTime)} font-mono`}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('End Date & Time (IST)', ['endDate', 'endTime'], Boolean(draft.endDate || draft.endTime))}
                      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
                        <input
                          type="date"
                          aria-label="End Date (IST)"
                          value={draft.endDate}
                          onChange={(e) => updateIndependentDateTime('end', 'date', e.target.value)}
                          className={`${inputClass(!draft.endDate)} font-mono`}
                        />
                        <input
                          type="time"
                          aria-label="End Time (IST)"
                          value={draft.endTime}
                          onChange={(e) => updateIndependentDateTime('end', 'time', e.target.value)}
                          className={`${inputClass(!draft.endTime)} font-mono`}
                        />
                      </div>
                    </div>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Mode', 'mode', Boolean(draft.mode))}
                      <select
                        value={draft.mode}
                        onChange={(e) =>
                          updateDraftField(
                            'mode',
                            e.target.value as 'Offline (On Campus)' | 'Online' | 'Hybrid' | '',
                          )
                        }
                        className={inputClass(!draft.mode)}
                      >
                        <option value="">Not specified</option>
                        <option value="Offline (On Campus)">Offline (On Campus)</option>
                        <option value="Online">Online</option>
                        <option value="Hybrid">Hybrid</option>
                      </select>
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Venue', 'venue', Boolean(draft.venue.trim()))}
                      <input
                        type="text"
                        value={draft.venue}
                        onChange={(e) => updateDraftField('venue', e.target.value)}
                        className={inputClass(!draft.venue.trim())}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 3. Registration */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                {renderSectionToggle(
                  'registration',
                  'Registration',
                  [draft.registrationUrl.trim(), draft.registrationDeadlineDate, draft.registrationFee.trim()].filter(Boolean).length
                    ? `${[draft.registrationUrl.trim(), draft.registrationDeadlineDate, draft.registrationFee.trim()].filter(Boolean).length} filled`
                    : 'Empty',
                )}
                {openSections.registration && (
                  <div className="p-3 sm:p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-3 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Registration Link', 'registrationUrl', Boolean(draft.registrationUrl.trim()))}
                      <input
                        type="url"
                        value={draft.registrationUrl}
                        onChange={(e) => updateDraftField('registrationUrl', e.target.value)}
                        className={inputClass(!draft.registrationUrl.trim())}
                      />
                    </label>

                    <div className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Registration Deadline (IST)', ['registrationDeadlineDate', 'registrationDeadlineTime'], Boolean(draft.registrationDeadlineDate || draft.registrationDeadlineTime))}
                      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-2">
                        <input
                          type="date"
                          aria-label="Registration Deadline Date (IST)"
                          value={draft.registrationDeadlineDate}
                          onChange={(e) => updateIndependentDateTime('deadline', 'date', e.target.value)}
                          className={`${inputClass(!draft.registrationDeadlineDate)} font-mono`}
                        />
                        <input
                          type="time"
                          aria-label="Registration Deadline Time (IST)"
                          value={draft.registrationDeadlineTime}
                          onChange={(e) => updateIndependentDateTime('deadline', 'time', e.target.value)}
                          className={`${inputClass(!draft.registrationDeadlineTime)} font-mono`}
                        />
                      </div>
                    </div>

                    <label className="md:col-span-2 flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Registration Fee', 'registrationFee', Boolean(draft.registrationFee.trim()))}
                      <input
                        type="text"
                        value={draft.registrationFee}
                        onChange={(e) => updateDraftField('registrationFee', e.target.value)}
                        className={inputClass(!draft.registrationFee.trim())}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 4. Eligibility & Prizes */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                {renderSectionToggle(
                  'eligibility',
                  'Eligibility',
                  [draft.eligibility.trim(), draft.prizePool.trim(), draft.minTeamSize.trim(), draft.maxTeamSize.trim()].filter(Boolean).length
                    ? 'Available'
                    : 'Optional',
                )}
                {openSections.eligibility && (
                  <div className="p-3 sm:p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-3 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Eligibility', 'eligibility', Boolean(draft.eligibility.trim()))}
                      <input
                        type="text"
                        value={draft.eligibility}
                        onChange={(e) => updateDraftField('eligibility', e.target.value)}
                        className={inputClass(!draft.eligibility.trim())}
                      />
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Prize Pool', 'prizePool', Boolean(draft.prizePool.trim()))}
                      <input
                        type="text"
                        value={draft.prizePool}
                        onChange={(e) => updateDraftField('prizePool', e.target.value)}
                        className={inputClass(!draft.prizePool.trim())}
                      />
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Min Team Size', 'minTeamSize', Boolean(draft.minTeamSize.trim()))}
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={draft.minTeamSize}
                        onChange={(e) => updateDraftField('minTeamSize', e.target.value)}
                        className={`${inputClass(!draft.minTeamSize.trim())} font-mono`}
                      />
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Max Team Size', 'maxTeamSize', Boolean(draft.maxTeamSize.trim()))}
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        value={draft.maxTeamSize}
                        onChange={(e) => updateDraftField('maxTeamSize', e.target.value)}
                        className={`${inputClass(!draft.maxTeamSize.trim())} font-mono`}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 5. Organizer & Contact */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                {renderSectionToggle(
                  'organizer',
                  'Organizer & Contact',
                  [draft.organizer.trim(), draft.organizerContactName.trim(), draft.organizerPhone.trim(), draft.organizerEmail.trim()].filter(Boolean).length
                    ? 'Available'
                    : 'Optional',
                )}
                {openSections.organizer && (
                  <div className="p-3 sm:p-gutter-md grid grid-cols-1 md:grid-cols-2 gap-3 bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Organizing Club / Department', 'organizer', Boolean(draft.organizer.trim()))}
                      <input
                        type="text"
                        value={draft.organizer}
                        onChange={(e) => updateDraftField('organizer', e.target.value)}
                        className={inputClass(!draft.organizer.trim())}
                      />
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Contact Name', 'organizerContactName', Boolean(draft.organizerContactName.trim()))}
                      <input
                        type="text"
                        value={draft.organizerContactName}
                        onChange={(e) => updateDraftField('organizerContactName', e.target.value)}
                        className={inputClass(!draft.organizerContactName.trim())}
                      />
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Contact Phone', 'organizerPhone', Boolean(draft.organizerPhone.trim()))}
                      <input
                        type="tel"
                        inputMode="tel"
                        value={draft.organizerPhone}
                        onChange={(e) => updateDraftField('organizerPhone', e.target.value)}
                        className={`${inputClass(!draft.organizerPhone.trim())} font-mono`}
                      />
                    </label>

                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Contact Email', 'organizerEmail', Boolean(draft.organizerEmail.trim()))}
                      <input
                        type="email"
                        inputMode="email"
                        value={draft.organizerEmail}
                        onChange={(e) => updateDraftField('organizerEmail', e.target.value)}
                        className={inputClass(!draft.organizerEmail.trim())}
                      />
                    </label>

                    <label className="md:col-span-2 flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('Official Announcement Link', 'officialAnnouncementUrl', Boolean(draft.officialAnnouncementUrl.trim()))}
                      <input
                        type="url"
                        value={draft.officialAnnouncementUrl}
                        onChange={(e) => updateDraftField('officialAnnouncementUrl', e.target.value)}
                        className={inputClass(!draft.officialAnnouncementUrl.trim())}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* 6. OD Information */}
              <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden">
                {renderSectionToggle(
                  'od',
                  'OD Information',
                  draft.odStatus === 'available' ? 'OD Available' : 'No OD',
                )}
                {openSections.od && (
                  <div className="p-3 sm:p-gutter-md bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <label className="flex flex-col gap-1 min-w-0">
                      {renderFieldLabel('OD Status', 'odStatus', draft.odStatus === 'available')}
                      <select
                        value={draft.odStatus === 'available' ? 'available' : 'none'}
                        onChange={(e) => updateDraftField('odStatus', e.target.value as OdStatus)}
                        className={inputClass(false)}
                      >
                        <option value="none">No OD</option>
                        <option value="available">OD Available</option>
                      </select>
                    </label>
                  </div>
                )}
              </div>
            </div>

            {(draft.schedule.length > 0 || draft.rules.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
                {draft.schedule.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Extracted Schedule ({draft.schedule.length})
                    </span>
                    <ul className="space-y-1 font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {draft.schedule.map((slot, i) => (
                        <li key={`${slot.time}-${i}`}>
                          <span className="font-mono text-light-on-surface dark:text-dark-on-surface">{slot.time}</span> · {slot.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {draft.rules.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                      Extracted Rules &amp; Guidelines ({draft.rules.length})
                    </span>
                    <ul className="list-disc pl-4 space-y-1 font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {draft.rules.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {livePreviewEvent && (
              <div className="pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      Live Event Preview
                    </h3>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Instant student-facing preview reflecting your edits without uploading or querying the database.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-start p-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  <div className="lg:col-span-5 flex justify-center lg:justify-start">
                    <DesktopEventCard event={livePreviewEvent} previewOnly />
                  </div>

                  <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                      <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                        Visible Event Details Preview
                      </span>
                      {livePreviewEvent.mode && (
                        <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {livePreviewEvent.mode}
                        </span>
                      )}
                    </div>

                    {livePreviewEvent.shortDescription && (
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {livePreviewEvent.shortDescription}
                      </p>
                    )}

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-[12.5px]">
                      {livePreviewEvent.organizer && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Organizer
                          </dt>
                          <dd className="font-body text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.organizer}
                          </dd>
                        </div>
                      )}
                      {(livePreviewEvent.dateLabel || livePreviewEvent.timeLabel) && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Schedule (IST)
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface">
                            {[livePreviewEvent.dateLabel, livePreviewEvent.timeLabel]
                              .filter(Boolean)
                              .join(' · ')}
                          </dd>
                        </div>
                      )}
                      {livePreviewEvent.venue && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Venue
                          </dt>
                          <dd className="font-body text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.venue}
                          </dd>
                        </div>
                      )}
                      {formatPrizePool(livePreviewEvent.prizePool) && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Prize Pool
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {formatPrizePool(livePreviewEvent.prizePool)}
                          </dd>
                        </div>
                      )}
                      {formatEntryFee(livePreviewEvent.registrationFee) && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Entry Fee
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface tabular-nums">
                            {formatEntryFee(livePreviewEvent.registrationFee)?.display}
                          </dd>
                        </div>
                      )}
                      {livePreviewEvent.eligibility && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Eligibility
                          </dt>
                          <dd className="font-body text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.eligibility}
                          </dd>
                        </div>
                      )}
                      {(livePreviewEvent.minTeamSize !== undefined ||
                        livePreviewEvent.maxTeamSize !== undefined) && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Team Size
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.minTeamSize && livePreviewEvent.maxTeamSize
                              ? `${livePreviewEvent.minTeamSize}–${livePreviewEvent.maxTeamSize} members`
                              : `${livePreviewEvent.minTeamSize ?? livePreviewEvent.maxTeamSize} member(s)`}
                          </dd>
                        </div>
                      )}
                      {livePreviewEvent.registrationDeadline && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Registration Closes
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.registrationDeadline}
                          </dd>
                        </div>
                      )}
                      {livePreviewEvent.registrationUrl && (
                        <div className="sm:col-span-2">
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Registration Link
                          </dt>
                          <dd className="font-mono text-[11.5px] text-light-primary dark:text-dark-primary break-all">
                            {livePreviewEvent.registrationUrl}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                </div>
              </div>
            )}

            {savedDraftId && (
              <div className="px-3.5 py-2.5 rounded-md border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container/40 dark:bg-dark-primary-container/25 flex flex-wrap items-center justify-between gap-2 text-body-sm">
                <div className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                    check_circle
                  </span>
                  <span>
                    Saved in Admin Drafts (hidden from students &amp; public feeds; notifications disabled until published).
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    to={routeBase === '/super-admin' ? '/super-admin/events' : '/admin/drafts'}
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                  >
                    View Drafts
                  </Link>
                  <Link
                    to={`${routeBase}/events/${savedDraftId}/edit`}
                    className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
                  >
                    Reopen Draft →
                  </Link>
                </div>
              </div>
            )}

            <div className="hidden md:flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                disabled={savingDraft || extracting}
                onClick={() => void handleSaveAsDraft()}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50 transition-colors"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${savingDraft ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                >
                  {savingDraft ? 'progress_activity' : 'drafts'}
                </span>
                <span>
                  {savingDraft
                    ? 'Saving Draft...'
                    : savedDraftId
                      ? 'Update Saved Draft'
                      : 'Save as Draft'}
                </span>
              </button>

              <button
                type="button"
                disabled={savingDraft || extracting}
                onClick={() => void handleReviewAndPublish()}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-6 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50 transition-opacity"
              >
                <span>Review &amp; Publish</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom Action Bar (Safe-area aware; hidden cleanly until extraction review opens) */}
      {draft && !extracting && (
        <div
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-t border-light-outline-variant dark:border-dark-outline-variant px-3 pt-2.5 shadow-lg"
          style={{ paddingBottom: 'calc(0.625rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="grid grid-cols-2 gap-2.5 max-w-md mx-auto">
            <button
              type="button"
              disabled={savingDraft || extracting}
              onClick={() => void handleSaveAsDraft()}
              className="min-h-[44px] px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-label text-[13px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <span
                className={`material-symbols-outlined text-[17px] ${savingDraft ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                {savingDraft ? 'progress_activity' : 'drafts'}
              </span>
              <span className="truncate">
                {savingDraft ? 'Saving...' : savedDraftId ? 'Update Draft' : 'Save as Draft'}
              </span>
            </button>

            <button
              type="button"
              disabled={savingDraft || extracting}
              onClick={() => void handleReviewAndPublish()}
              className="min-h-[44px] px-3 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-[13px] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <span className="truncate">Review &amp; Publish</span>
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
