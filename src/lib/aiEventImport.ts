import {
  calculateEventLifecycleStatus,
  formatIstDateTimeDisplay,
  formatIstDisplayDate,
} from './eventLifecycle.ts';
import { sniffBrowserImageMagicBytes } from './imageUpload.ts';
import type { CampusEvent, EventCategory, OdStatus } from '../types/index.ts';

export const MAX_AI_IMPORT_FILE_BYTES = 3 * 1024 * 1024; // 3 MB
export const MAX_AI_IMPORT_TEXT_CHARS_UI = 20_000;

export interface AiExtractedEventFormPrefill {
  title: string;
  category: EventCategory | '';
  tagsInput: string;
  shortDescription: string;
  description: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  startDateTime: string;
  endDateTime: string;
  mode: 'Offline (On Campus)' | 'Online' | 'Hybrid' | '';
  venue: string;
  registrationUrl: string;
  registrationDeadlineDate: string;
  registrationDeadlineTime: string;
  registrationDeadlineIso: string;
  registrationFee: string;
  capacity: string;
  eligibility: string;
  prizePool: string;
  minTeamSize: string;
  maxTeamSize: string;
  odStatus: OdStatus;
  organizer: string;
  organizerContactName: string;
  organizerPhone: string;
  organizerEmail: string;
  officialAnnouncementUrl: string;
  schedule: { time: string; title: string; detail: string }[];
  rules: string[];
  additionalInfo: string;
  missingFields: string[];
  conflicts: string[];
  partialDateHints: string[];
}

export interface AiExtractEventResponse {
  ok: true;
  model: string;
  deduped: boolean;
  timingsMs?: {
    totalMs: number;
    attachmentDecodeMs: number;
    geminiApiMs: number;
    parseAndSanitizeMs: number;
  };
  sourceSummary: {
    hasAttachment: boolean;
    attachmentType: 'image' | 'document' | null;
    attachmentMimeType: string | null;
    hasText: boolean;
  };
  extracted: Record<string, unknown>;
  formPrefill: AiExtractedEventFormPrefill;
  missingFields: string[];
  conflicts: string[];
  partialDateHints: string[];
  promptInjectionDetected: boolean;
}

export interface ValidatedAiSourceFile {
  ok: boolean;
  kind?: 'image' | 'pdf';
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  error?: string;
}

export async function validateAiImportSourceFile(file: File): Promise<ValidatedAiSourceFile> {
  if (!file || file.size === 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_AI_IMPORT_FILE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      ok: false,
      error: `File size (${sizeMb} MB) exceeds the 3 MB maximum limit for AI extraction.`,
    };
  }

  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const isPdf =
    head.length >= 5 &&
    head[0] === 0x25 && // %
    head[1] === 0x50 && // P
    head[2] === 0x44 && // D
    head[3] === 0x46 && // F
    head[4] === 0x2d; // -

  if (isPdf) {
    return { ok: true, kind: 'pdf', mimeType: 'application/pdf' };
  }

  const detectedImg = sniffBrowserImageMagicBytes(head);
  if (detectedImg) {
    return { ok: true, kind: 'image', mimeType: detectedImg };
  }

  return {
    ok: false,
    error: 'Unsupported file type. Upload a valid PNG, JPG, WebP image or PDF document.',
  };
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const comma = dataUrl.indexOf(',');
      if (comma < 0) {
        reject(new Error('Failed to encode attachment.'));
        return;
      }
      resolve(dataUrl.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(blob);
  });
}

function normalizeTitleTokens(title: string): Set<string> {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['vit', 'vitap', 'campus', 'event', 'events', 'the', 'and', 'for', 'with'].includes(w));
  return new Set(clean);
}

export interface DuplicateEventMatch {
  event: CampusEvent;
  reason: string;
}

/**
 * Checks already-cached CampusEvents in memory for potential duplicates (0 Firestore reads).
 */
export function findPotentialDuplicateEvents(
  candidateTitle: string,
  candidateStartDateTime: string,
  existingEvents: CampusEvent[],
): DuplicateEventMatch[] {
  const cleanTitle = candidateTitle.trim().toLowerCase();
  if (!cleanTitle || existingEvents.length === 0) return [];

  const candidateIsoDate = candidateStartDateTime ? candidateStartDateTime.slice(0, 10) : '';
  const candidateTokens = normalizeTitleTokens(cleanTitle);
  const matches: DuplicateEventMatch[] = [];

  for (const ev of existingEvents) {
    const evTitle = (ev.title ?? '').trim().toLowerCase();
    if (!evTitle) continue;

    if (evTitle === cleanTitle) {
      matches.push({
        event: ev,
        reason: ev.isoDate ? `Exact title match (${ev.isoDate})` : 'Exact title match',
      });
      continue;
    }

    const evTokens = normalizeTitleTokens(evTitle);
    let overlap = 0;
    for (const tok of candidateTokens) {
      if (evTokens.has(tok)) overlap += 1;
    }
    const minSize = Math.min(candidateTokens.size, evTokens.size);
    const sameDate = Boolean(candidateIsoDate && ev.isoDate && ev.isoDate === candidateIsoDate);
    const highTokenOverlap = minSize > 0 && overlap / minSize >= 0.7;
    const substringMatch =
      cleanTitle.length >= 6 &&
      evTitle.length >= 6 &&
      (evTitle.includes(cleanTitle) || cleanTitle.includes(evTitle));

    if (substringMatch || highTokenOverlap || (sameDate && overlap >= 1 && minSize <= 3)) {
      matches.push({
        event: ev,
        reason: sameDate
          ? `Similar title on ${ev.isoDate}`
          : 'Closely matching event title',
      });
    }
  }

  return matches.slice(0, 4);
}

/**
 * Maps editable AI Import draft fields + local poster preview URL into a CampusEvent
 * for zero-network student card previewing (never uploads to Cloudinary or hits Firestore).
 */
export function buildPreviewCampusEventFromDraft(
  draft: AiExtractedEventFormPrefill,
  posterPreviewUrl = '',
): CampusEvent {
  const startSource = draft.startDateTime || draft.startDate || '';
  const endSource = draft.endDateTime || draft.endDate || '';
  const deadlineSource = draft.registrationDeadlineIso || draft.registrationDeadlineDate || '';

  const startFmt = formatIstDisplayDate(startSource);
  const deadlineFormatted = formatIstDateTimeDisplay(deadlineSource);
  const prizePool = draft.prizePool.trim();
  const registrationFee = draft.registrationFee.trim();
  const prizeOrFee = [prizePool, registrationFee].filter(Boolean).join(' · ');

  const lifecycleStatus = calculateEventLifecycleStatus({
    startDateTime: draft.startDateTime || undefined,
    endDateTime: endSource || undefined,
    isoDate: startFmt.isoDate || undefined,
    registrationDeadlineIso: draft.registrationDeadlineIso || undefined,
  });

  const organizerLabel = draft.organizer.trim();
  const organizerInitials = organizerLabel
    ? organizerLabel
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : '';

  return {
    id: 'ai-import-preview',
    title: draft.title.trim() || 'Untitled Campus Event',
    organizer: organizerLabel,
    organizerInitials,
    category: draft.category,
    tags: draft.tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    shortDescription: draft.shortDescription.trim() || undefined,
    dateLabel: startFmt.dateLabel,
    isoDate: startFmt.isoDate,
    timeLabel: startFmt.timeLabel,
    startDateTime: draft.startDateTime || undefined,
    endDateTime: draft.endDateTime || undefined,
    mode: draft.mode || undefined,
    venue: draft.venue.trim(),
    registrationDeadline: deadlineFormatted,
    registrationDeadlineIso: draft.registrationDeadlineIso || undefined,
    registrationFee: registrationFee || undefined,
    prizePool: prizePool || undefined,
    capacity: draft.capacity.trim() ? Number(draft.capacity) || undefined : undefined,
    eligibility: draft.eligibility.trim() || undefined,
    minTeamSize: draft.minTeamSize.trim() ? Number(draft.minTeamSize) || undefined : undefined,
    maxTeamSize: draft.maxTeamSize.trim() ? Number(draft.maxTeamSize) || undefined : undefined,
    prizeOrFee,
    odStatus: draft.odStatus,
    registrationUrl: draft.registrationUrl.trim(),
    organizerContactName: draft.organizerContactName.trim() || undefined,
    organizerPhone: draft.organizerPhone.trim() || undefined,
    organizerEmail: draft.organizerEmail.trim() || undefined,
    officialAnnouncementUrl: draft.officialAnnouncementUrl.trim() || undefined,
    description: draft.description.trim(),
    schedule: draft.schedule,
    rules: draft.rules,
    posterUrl: posterPreviewUrl,
    featured: false,
    publishState: 'Draft',
    lifecycleStatus,
    views: 0,
    clicks: 0,
  };
}
