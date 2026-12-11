import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DesktopEventCard } from '../../components/common/DesktopEventCard';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { usePortalShell } from '../../context/PortalShellContext';
import {
  AiExtractedEventFormPrefill,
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
  const { events, pastEvents, addEvent, updateEvent, showToast } = useAppState();
  const { routeBase } = usePortalShell();
  const navigate = useNavigate();

  const fileInputRef = useRef<HTMLInputElement>(null);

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
  } | null>(null);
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

  useEffect(() => {
    return () => {
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
    };
  }, [sourcePreviewUrl]);

  const clearAttachment = () => {
    setSourceFile(null);
    setSourceFileKind(null);
    setCompressionStats(null);
    setUploadedPosterMeta(null);
    if (sourcePreviewUrl) {
      URL.revokeObjectURL(sourcePreviewUrl);
      setSourcePreviewUrl('');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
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
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
      setSourceFile(file);
      setSourceFileKind('pdf');
      setCompressionStats(null);
      setUploadedPosterMeta(null);
      setSourcePreviewUrl('');
      return;
    }

    setOptimizingImage(true);
    try {
      const optimized = await optimizePosterImageClient(file);
      if (sourcePreviewUrl) URL.revokeObjectURL(sourcePreviewUrl);
      setSourceFile(optimized.file);
      setSourceFileKind('image');
      setCompressionStats({
        originalBytes: optimized.originalBytes,
        compressedBytes: optimized.compressedBytes,
        reductionPercent: optimized.reductionPercent,
        wasCompressed: optimized.wasCompressed,
        qualityPreservedNote: optimized.qualityPreservedNote,
      });
      setUploadedPosterMeta(null);
      setSourcePreviewUrl(URL.createObjectURL(optimized.file));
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
      });

      setDraft(res.formPrefill);
      setWasDeduped(Boolean(res.deduped));
      setExtractionDurationMs(res.timingsMs?.totalMs ?? null);
      setSavedDraftId(null);
      setUploadedPosterMeta(null);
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

  const handleSaveAsDraft = async () => {
    if (!draft || savingDraft || extracting) return;
    if (!auth.currentUser) {
      showToast('Administrator sign-in is required to save event drafts.', 'error');
      return;
    }

    setSavingDraft(true);
    try {
      const { url: posterUrl, publicId: posterPublicId } = await ensureDraftPosterUploaded();
      const payload = buildEventPayloadFromAiDraft(draft, {
        posterUrl,
        posterPublicId,
        publishState: 'Draft',
      });

      const existingSaved =
        savedDraftId ? [...events, ...pastEvents].find((ev) => ev.id === savedDraftId) : undefined;

      if (existingSaved) {
        await updateEvent(existingSaved.id, payload);
        showToast('Draft updated cleanly without duplicates', 'success');
      } else {
        const created = await addEvent(payload);
        setSavedDraftId(created.id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save draft to Firestore.', 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleReviewAndPublish = async () => {
    if (!draft || savingDraft || extracting) return;
    if (savedDraftId) {
      const existingSaved = [...events, ...pastEvents].find((ev) => ev.id === savedDraftId);
      if (existingSaved) {
        setSavingDraft(true);
        try {
          const { url: posterUrl, publicId: posterPublicId } = await ensureDraftPosterUploaded();
          const payload = buildEventPayloadFromAiDraft(draft, {
            posterUrl: posterUrl || existingSaved.posterUrl,
            posterPublicId: posterPublicId || existingSaved.posterPublicId,
            publishState: 'Draft',
          });
          await updateEvent(existingSaved.id, payload);
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Unable to sync latest edits before opening editor.',
            'error',
          );
          setSavingDraft(false);
          return;
        }
        setSavingDraft(false);
        navigate(`${routeBase}/events/${existingSaved.id}/edit`);
        return;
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
    `w-full px-3 py-2 rounded bg-light-surface dark:bg-dark-surface border text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:outline-none ${
      isEmpty
        ? 'border-dashed border-warning/60 dark:border-warning/50'
        : 'border-light-outline-variant dark:border-dark-outline-variant'
    }`;

  return (
    <AdminLayout
      title="AI Event Import"
      breadcrumb="AI Event Import"
      subtitle="Extract structured campus event details from posters, PDFs, or announcement text with zero fabrication."
    >
      <div className="max-w-5xl space-y-gutter-lg">
        {/* Source Input Workspace */}
        <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg space-y-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                auto_awesome
              </span>
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Import Event Source
              </h2>
            </div>
            <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Upload a poster/PDF, paste text, or combine both
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
            {/* Option 1: Import Poster / PDF */}
            <div className="lg:col-span-5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Poster or PDF Attachment
                </span>
                {sourceFile && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={() => fileInputRef.current?.click()}
                      className="font-label text-[11px] text-light-primary dark:text-dark-primary hover:underline"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={extracting}
                      onClick={clearAttachment}
                      className="font-label text-[11px] text-light-error dark:text-dark-error hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf"
                onChange={(e) => void handleSelectedAttachment(e.target.files?.[0])}
                className="sr-only"
              />

              {optimizingImage ? (
                <div className="min-h-[210px] rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex flex-col items-center justify-center text-center gap-2">
                  <span className="material-symbols-outlined text-[28px] text-light-primary dark:text-dark-primary animate-spin" aria-hidden="true">
                    progress_activity
                  </span>
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Optimizing poster image locally...
                  </span>
                  <span className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Targeting ~100–150 KB while preserving poster text readability
                  </span>
                </div>
              ) : sourceFile ? (
                <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-md overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low">
                  {sourceFileKind === 'image' && sourcePreviewUrl ? (
                    <div className="aspect-[2/3] max-h-[260px] w-full flex items-center justify-center bg-light-surface-container dark:bg-dark-surface-container p-2">
                      <img
                        src={sourcePreviewUrl}
                        alt={sourceFile.name}
                        className="w-full h-full object-contain rounded-sm"
                      />
                    </div>
                  ) : (
                    <div className="p-gutter-lg flex flex-col items-center justify-center gap-2 text-center min-h-[180px]">
                      <span className="material-symbols-outlined text-[36px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                        picture_as_pdf
                      </span>
                      <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface break-all">
                        {sourceFile.name}
                      </p>
                    </div>
                  )}
                  <div className="px-3 py-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-0.5 font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">{sourceFile.name}</span>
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
                          <span>Already optimized · original retained</span>
                        )}
                        {compressionStats.qualityPreservedNote && (
                          <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Text clarity preserved
                          </span>
                        )}
                      </div>
                    )}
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
                  className={`min-h-[210px] rounded-md border-2 border-dashed p-gutter-md flex flex-col items-center justify-center text-center gap-2 transition-colors duration-state-change ${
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
                    PNG, JPG, WebP up to 20 MB (auto-compressed) · PDF max 3 MB
                  </span>
                </button>
              )}
            </div>

            {/* Option 2: Paste Announcement Text */}
            <div className="lg:col-span-7 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ai-import-text"
                  className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                >
                  Announcement Text / Email / WhatsApp Message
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
                id="ai-import-text"
                rows={9}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                disabled={extracting}
                placeholder="Paste university email notices, WhatsApp event messages, or event descriptions here..."
                className="w-full flex-1 min-h-[210px] px-3.5 py-2.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-body-sm focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-y"
              />
              <div className="flex items-center justify-between font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>Missing details stay empty — nothing is guessed or fabricated.</span>
                <span>{announcementText.length.toLocaleString()} / {MAX_AI_IMPORT_TEXT_CHARS_UI.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-md border border-light-error/30 dark:border-dark-error/30 bg-light-error-container/50 dark:bg-dark-error-container/30 text-body-sm text-light-error dark:text-dark-error flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                  error_outline
                </span>
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                disabled={extracting}
                onClick={() => void handleExtract()}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-surface dark:bg-dark-surface font-label text-label-sm hover:opacity-90"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  refresh
                </span>
                <span>Retry Extraction</span>
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Poster uploads remain local until you save or publish in the Event Form.
            </p>
            <button
              type="button"
              disabled={extracting || optimizingImage || (!sourceFile && !announcementText.trim())}
              onClick={() => void handleExtract()}
              className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50 transition-all duration-state-change"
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

        {/* Animated Extraction Skeleton while waiting */}
        {extracting && (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-3 animate-pulse">
            <div className="flex items-center gap-2 text-light-primary dark:text-dark-primary">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                auto_awesome
              </span>
              <span className="font-label text-label-md">
                Inspecting supplied source in IST &amp; filtering missing fields...
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="h-9 rounded bg-light-surface-container dark:bg-dark-surface-container sm:col-span-2" />
              <div className="h-9 rounded bg-light-surface-container dark:bg-dark-surface-container" />
              <div className="h-20 rounded bg-light-surface-container dark:bg-dark-surface-container sm:col-span-3" />
            </div>
          </div>
        )}

        {/* Extracted Review & Edit Workspace */}
        {draft && !extracting && (
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-md sm:p-gutter-lg space-y-gutter-md">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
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
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Dashed outlines indicate fields that were not present in the source. Review and continue to Create Event to publish.
                </p>
              </div>
              <button
                type="button"
                disabled={savingDraft || extracting}
                onClick={() => void handleReviewAndPublish()}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:opacity-95 disabled:opacity-50 transition-opacity"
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

            {/* Editable Extracted Fields Mapped 1:1 to CreateEventPage */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm">Event Name</span>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => updateDraftField('title', e.target.value)}
                  className={inputClass(!draft.title.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Category</span>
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

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">OD Status</span>
                <select
                  value={draft.odStatus}
                  onChange={(e) => updateDraftField('odStatus', e.target.value as OdStatus)}
                  className={inputClass(false)}
                >
                  <option value="not-confirmed">OD Not Confirmed (Default)</option>
                  <option value="available">OD Available</option>
                  <option value="none">No OD</option>
                </select>
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Start Date &amp; Time (IST)</span>
                <div className="grid grid-cols-2 gap-2">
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

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm">End Date &amp; Time (IST)</span>
                <div className="grid grid-cols-2 gap-2">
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

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Mode</span>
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

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Venue</span>
                <input
                  type="text"
                  value={draft.venue}
                  onChange={(e) => updateDraftField('venue', e.target.value)}
                  className={inputClass(!draft.venue.trim())}
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm">Short Description</span>
                <input
                  type="text"
                  value={draft.shortDescription}
                  onChange={(e) => updateDraftField('shortDescription', e.target.value)}
                  className={inputClass(!draft.shortDescription.trim())}
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="font-label text-label-sm">Detailed Description</span>
                <textarea
                  rows={4}
                  value={draft.description}
                  onChange={(e) => updateDraftField('description', e.target.value)}
                  className={inputClass(!draft.description.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Registration Link</span>
                <input
                  type="url"
                  value={draft.registrationUrl}
                  onChange={(e) => updateDraftField('registrationUrl', e.target.value)}
                  className={inputClass(!draft.registrationUrl.trim())}
                />
              </label>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Registration Deadline (IST)</span>
                <div className="grid grid-cols-2 gap-2">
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

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Registration Fee</span>
                <input
                  type="text"
                  value={draft.registrationFee}
                  onChange={(e) => updateDraftField('registrationFee', e.target.value)}
                  className={inputClass(!draft.registrationFee.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Prize Pool</span>
                <input
                  type="text"
                  value={draft.prizePool}
                  onChange={(e) => updateDraftField('prizePool', e.target.value)}
                  className={inputClass(!draft.prizePool.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Min Team Size</span>
                <input
                  type="number"
                  min={1}
                  value={draft.minTeamSize}
                  onChange={(e) => updateDraftField('minTeamSize', e.target.value)}
                  className={`${inputClass(!draft.minTeamSize.trim())} font-mono`}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Max Team Size</span>
                <input
                  type="number"
                  min={1}
                  value={draft.maxTeamSize}
                  onChange={(e) => updateDraftField('maxTeamSize', e.target.value)}
                  className={`${inputClass(!draft.maxTeamSize.trim())} font-mono`}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Eligibility</span>
                <input
                  type="text"
                  value={draft.eligibility}
                  onChange={(e) => updateDraftField('eligibility', e.target.value)}
                  className={inputClass(!draft.eligibility.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Organizing Club / Department</span>
                <input
                  type="text"
                  value={draft.organizer}
                  onChange={(e) => updateDraftField('organizer', e.target.value)}
                  className={inputClass(!draft.organizer.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Contact Name</span>
                <input
                  type="text"
                  value={draft.organizerContactName}
                  onChange={(e) => updateDraftField('organizerContactName', e.target.value)}
                  className={inputClass(!draft.organizerContactName.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Contact Phone</span>
                <input
                  type="tel"
                  value={draft.organizerPhone}
                  onChange={(e) => updateDraftField('organizerPhone', e.target.value)}
                  className={`${inputClass(!draft.organizerPhone.trim())} font-mono`}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Contact Email</span>
                <input
                  type="email"
                  value={draft.organizerEmail}
                  onChange={(e) => updateDraftField('organizerEmail', e.target.value)}
                  className={inputClass(!draft.organizerEmail.trim())}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm">Official Announcement Link</span>
                <input
                  type="url"
                  value={draft.officialAnnouncementUrl}
                  onChange={(e) => updateDraftField('officialAnnouncementUrl', e.target.value)}
                  className={inputClass(!draft.officialAnnouncementUrl.trim())}
                />
              </label>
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
                      {livePreviewEvent.prizePool && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Prize Pool
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.prizePool}
                          </dd>
                        </div>
                      )}
                      {livePreviewEvent.registrationFee && (
                        <div>
                          <dt className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Registration Fee
                          </dt>
                          <dd className="font-mono text-light-on-surface dark:text-dark-on-surface">
                            {livePreviewEvent.registrationFee}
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

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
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
    </AdminLayout>
  );
}
