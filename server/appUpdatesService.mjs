export const APP_UPDATE_TYPES = ['Optional', 'Mandatory'];
export const APP_PUBLISH_STATES = ['Draft', 'Published'];

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export function isValidSemverVersionName(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 32) return false;
  return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(trimmed);
}

export function isValidSecureApkUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || /\s/.test(trimmed)) return false;
  if (!/^https:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname) && parsed.hostname.includes('.');
  } catch {
    return false;
  }
}

export function normalizeSha256Checksum(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase();
}

export function isValidSha256Checksum(value) {
  const normalized = normalizeSha256Checksum(value);
  return /^[a-f0-9]{64}$/.test(normalized);
}

export function buildAutoUpdateTitle(versionName) {
  return `VIT-AP Campus Events v${String(versionName || '').trim()}`.slice(0, 120);
}

export function validateSimplifiedPublishInput(raw) {
  if (!raw || typeof raw !== 'object') {
    throw createHttpError(400, 'Invalid app update payload.');
  }

  const versionName = typeof raw.versionName === 'string' ? raw.versionName.trim() : '';
  if (!isValidSemverVersionName(versionName)) {
    throw createHttpError(
      400,
      'Enter a valid Version Name (e.g. 1.0.1).',
    );
  }

  const releaseNotes = typeof raw.releaseNotes === 'string' ? raw.releaseNotes.trim() : '';
  if (releaseNotes.length < 3 || releaseNotes.length > 4000) {
    throw createHttpError(
      400,
      "Enter What's New / Release Notes (minimum 3 characters).",
    );
  }

  const downloadUrl = typeof raw.downloadUrl === 'string' ? raw.downloadUrl.trim() : '';
  if (!isValidSecureApkUrl(downloadUrl)) {
    throw createHttpError(
      400,
      'Enter a valid public HTTPS APK download link.',
    );
  }

  const mandatoryBool =
    raw.mandatory === true || raw.updateType === 'Mandatory';
  const updateType = mandatoryBool ? 'Mandatory' : 'Optional';

  const notifyAllUsers = Boolean(raw.notifyAllUsers);
  const confirmedMandatory = Boolean(raw.confirmedMandatory);

  return {
    versionName,
    updateTitle: buildAutoUpdateTitle(versionName),
    releaseNotes,
    downloadUrl,
    updateType,
    reminderIntervalHours: 24,
    notifyAllUsers,
    publishState: 'Published',
    confirmedMandatory,
  };
}

export function validateAppReleasePayload(raw, { requireFull = true } = {}) {
  if (!raw || typeof raw !== 'object') {
    throw createHttpError(400, 'Invalid app update payload.');
  }

  const out = {};

  if (requireFull || 'versionName' in raw) {
    const versionName = typeof raw.versionName === 'string' ? raw.versionName.trim() : '';
    if (!isValidSemverVersionName(versionName)) {
      throw createHttpError(
        400,
        'Version Name must follow semantic versioning (e.g. 1.0.1 or 2.1.0-beta.1).',
      );
    }
    out.versionName = versionName;
  }

  if (requireFull || 'versionCode' in raw) {
    const code = Number(raw.versionCode);
    if (!Number.isInteger(code) || code < 1 || code > 2_147_483_647) {
      throw createHttpError(400, 'Version Code must be a positive integer.');
    }
    out.versionCode = code;
  }

  if (requireFull || 'updateTitle' in raw) {
    const updateTitle = typeof raw.updateTitle === 'string' ? raw.updateTitle.trim() : '';
    if (updateTitle.length < 2 || updateTitle.length > 120) {
      throw createHttpError(400, 'Update Title must be between 2 and 120 characters.');
    }
    out.updateTitle = updateTitle;
  }

  if (requireFull || 'releaseNotes' in raw) {
    const releaseNotes = typeof raw.releaseNotes === 'string' ? raw.releaseNotes.trim() : '';
    if (releaseNotes.length < 3 || releaseNotes.length > 4000) {
      throw createHttpError(400, "Release Notes / What's New must be between 3 and 4000 characters.");
    }
    out.releaseNotes = releaseNotes;
  }

  if (requireFull || 'downloadUrl' in raw) {
    const downloadUrl = typeof raw.downloadUrl === 'string' ? raw.downloadUrl.trim() : '';
    if (!isValidSecureApkUrl(downloadUrl)) {
      throw createHttpError(
        400,
        'APK Download URL must be a valid public HTTPS URL (e.g. https://...).',
      );
    }
    out.downloadUrl = downloadUrl;
  }

  if (requireFull || 'fileSize' in raw) {
    const fileSize = typeof raw.fileSize === 'string' ? raw.fileSize.trim() : '';
    if (fileSize.length < 2 || fileSize.length > 40) {
      throw createHttpError(400, 'APK File Size must be between 2 and 40 characters (e.g. 18.4 MB).');
    }
    out.fileSize = fileSize;
  }

  if (requireFull || 'sha256Checksum' in raw) {
    const sha256Checksum = normalizeSha256Checksum(raw.sha256Checksum);
    if (!isValidSha256Checksum(sha256Checksum)) {
      throw createHttpError(
        400,
        'APK SHA-256 checksum must be exactly 64 hexadecimal characters.',
      );
    }
    out.sha256Checksum = sha256Checksum;
  }

  if (requireFull || 'updateType' in raw) {
    const updateType = raw.updateType === 'Mandatory' ? 'Mandatory' : raw.updateType === 'Optional' ? 'Optional' : '';
    if (!updateType) {
      throw createHttpError(400, 'Update Type must be either Optional or Mandatory.');
    }
    out.updateType = updateType;
  }

  if (requireFull || 'reminderIntervalHours' in raw) {
    const hours =
      raw.reminderIntervalHours === undefined || raw.reminderIntervalHours === null || raw.reminderIntervalHours === ''
        ? 24
        : Number(raw.reminderIntervalHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) {
      throw createHttpError(
        400,
        'Reminder interval must be a whole number between 1 and 720 hours.',
      );
    }
    out.reminderIntervalHours = hours;
  }

  if (requireFull || 'notifyAllUsers' in raw) {
    out.notifyAllUsers = Boolean(raw.notifyAllUsers);
  }

  if (requireFull || 'publishState' in raw) {
    const publishState =
      raw.publishState === 'Published'
        ? 'Published'
        : raw.publishState === 'Draft' || !raw.publishState
          ? 'Draft'
          : '';
    if (!publishState) {
      throw createHttpError(400, 'Publication status must be either Draft or Published.');
    }
    out.publishState = publishState;
  }

  return out;
}

/**
 * Prevents duplicate or decreasing version codes across releases:
 * - Creating a new release requires versionCode strictly greater than all existing releases.
 * - Editing an existing Draft prevents colliding with any other release and prevents dropping
 *   at or below the highest Published release's versionCode.
 */
export function assertMonotonicUniqueVersionCode({
  nextVersionCode,
  existingReleases,
  editingReleaseId = null,
}) {
  const duplicate = existingReleases.find(
    (rel) => rel.id !== editingReleaseId && Number(rel.versionCode) === nextVersionCode,
  );
  if (duplicate) {
    throw createHttpError(
      409,
      `Version Code ${nextVersionCode} already exists (${duplicate.versionName}). Version codes must be unique.`,
    );
  }

  if (!editingReleaseId) {
    const highestOverall = existingReleases.reduce(
      (max, rel) => Math.max(max, Number(rel.versionCode) || 0),
      0,
    );
    if (highestOverall > 0 && nextVersionCode <= highestOverall) {
      throw createHttpError(
        400,
        `Version Code must be greater than the latest release (${highestOverall}).`,
      );
    }
    return;
  }

  const highestOtherPublished = existingReleases
    .filter((rel) => rel.id !== editingReleaseId && rel.publishState === 'Published')
    .reduce((max, rel) => Math.max(max, Number(rel.versionCode) || 0), 0);

  if (highestOtherPublished > 0 && nextVersionCode <= highestOtherPublished) {
    throw createHttpError(
      400,
      `Version Code must be greater than the highest published release (${highestOtherPublished}).`,
    );
  }
}

export function selectLatestPublishedRelease(releases) {
  if (!Array.isArray(releases)) return null;
  const published = releases
    .filter((r) => r && r.publishState === 'Published')
    .sort((a, b) => (Number(b.versionCode) || 0) - (Number(a.versionCode) || 0));
  return published[0] ?? null;
}

export function sanitizePublicAppUpdateMetadata(release) {
  if (!release || release.publishState !== 'Published') {
    return null;
  }
  return {
    versionName: release.versionName,
    versionCode: Number(release.versionCode),
    title: release.updateTitle,
    releaseNotes: release.releaseNotes,
    downloadUrl: release.downloadUrl,
    fileSize: release.fileSize,
    sha256Checksum: release.sha256Checksum,
    updateType: release.updateType === 'Mandatory' ? 'Mandatory' : 'Optional',
    mandatory: release.updateType === 'Mandatory',
    reminderIntervalHours: Number(release.reminderIntervalHours) || 24,
    publishedAt: release.publishedAt ?? release.updatedAt ?? release.createdAt ?? null,
  };
}
