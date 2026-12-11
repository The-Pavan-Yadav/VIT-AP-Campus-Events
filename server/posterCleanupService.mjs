import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import {
  countFirestoreAssetReferences,
  destroyCloudinaryAssetWithRetry,
  extractCloudinaryPublicIdFromUrl,
} from './cloudinaryService.mjs';
import { computeIstLifecycleServer } from './scheduledPublisher.mjs';

function buildMediaAssetDocId(publicId) {
  return crypto.createHash('sha256').update(String(publicId)).digest('hex').slice(0, 40);
}

export function resolveEventPosterPublicId(eventData = {}) {
  const direct = typeof eventData.posterPublicId === 'string' ? eventData.posterPublicId.trim() : '';
  if (direct) return direct;
  return extractCloudinaryPublicIdFromUrl(eventData.posterUrl);
}

export function isEventCompletedForArchiving(eventData, now = new Date()) {
  if (!eventData || eventData.publishState !== 'Published') return false;
  if (eventData.lifecycleStatus === 'Cancelled') return false;
  return computeIstLifecycleServer(eventData, now) === 'Completed';
}

export function stripPosterMetadataFieldsForPublic(eventObj) {
  if (!eventObj || typeof eventObj !== 'object') return eventObj;
  const cleaned = {
    ...eventObj,
    lifecycleStatus: 'Completed',
    featured: false,
    posterUrl: '',
  };
  delete cleaned.posterPublicId;
  delete cleaned.posterMetadata;
  delete cleaned.posterWidth;
  delete cleaned.posterHeight;
  delete cleaned.posterBytes;
  delete cleaned.posterFormat;
  return cleaned;
}

/**
 * Evaluates completed events in IST, identifies posters to clean up,
 * optionally returns a dry-run report, or executes idempotent batched cleanup.
 */
export async function cleanupCompletedEventPosters(
  adminDb,
  {
    dryRun = false,
    now = new Date(),
    batchLimit = 200,
    prefetchedPublishedDocs = null,
    destroyFn = destroyCloudinaryAssetWithRetry,
    fetchImpl = fetch,
    env = process.env,
    retryDelaysMs = [250, 750],
  } = {},
) {
  const safeLimit = Math.min(400, Math.max(1, Math.round(Number(batchLimit) || 200)));
  const docs = Array.isArray(prefetchedPublishedDocs)
    ? prefetchedPublishedDocs
    : (
        await adminDb
          .collection('events')
          .where('publishState', '==', 'Published')
          .limit(safeLimit)
          .get()
      ).docs ?? [];
  const activePublicIdsInSnapshot = new Set();
  const completedCandidates = [];

  for (const docSnap of docs) {
    const data = docSnap.data() || {};
    const isCompleted = isEventCompletedForArchiving(data, now);
    const publicId = resolveEventPosterPublicId(data);

    if (!isCompleted) {
      if (publicId) activePublicIdsInSnapshot.add(publicId);
      continue;
    }

    const posterUrl = typeof data.posterUrl === 'string' ? data.posterUrl.trim() : '';
    const hasPosterUrl = Boolean(posterUrl);
    const hasPosterPublicId = Boolean(publicId);
    const needsLifecycleArchive =
      data.lifecycleStatus !== 'Completed' || data.featured === true;

    if (needsLifecycleArchive || hasPosterUrl || hasPosterPublicId) {
      completedCandidates.push({
        ref: docSnap.ref,
        id: docSnap.id,
        data,
        publicId,
        posterUrl,
        hasPosterUrl,
        hasPosterPublicId,
        needsLifecycleArchive,
      });
    }
  }

  const reportCandidates = [];
  const failedDeletions = [];
  const cleanupUpdates = [];
  const archivedIds = new Set();

  let postersDeletedCount = 0;
  let externalUrlsClearedCount = 0;
  let sharedAssetsPreservedCount = 0;
  let archiveStateUpdatesCount = 0;

  for (const item of completedCandidates) {
    const { data, publicId, posterUrl, hasPosterUrl, hasPosterPublicId, needsLifecycleArchive } = item;
    let posterAction = 'already-clean';
    let clearPosterFields = false;

    if (hasPosterPublicId) {
      const sharedInSnapshot = activePublicIdsInSnapshot.has(publicId);
      const dbRefCount = sharedInSnapshot
        ? 1
        : await countFirestoreAssetReferences(adminDb, publicId, {
            collection: 'events',
            docId: item.id,
          });

      if (dbRefCount > 0) {
        posterAction = 'preserve-shared-clear-ref';
        sharedAssetsPreservedCount += 1;
        clearPosterFields = true;
      } else if (dryRun) {
        posterAction = 'destroy-cloudinary';
      } else {
        try {
          await destroyFn(
            { publicId, accessMode: 'upload' },
            { fetchImpl, env, retryDelaysMs },
          );
          posterAction = 'destroyed-cloudinary';
          postersDeletedCount += 1;
          clearPosterFields = true;
        } catch (err) {
          posterAction = 'failed-retry-pending';
          clearPosterFields = false;
          failedDeletions.push({
            id: item.id,
            title: String(data.title || item.id),
            publicId,
            error: err instanceof Error ? err.message : 'Cloudinary deletion failed',
          });
        }
      }
    } else if (hasPosterUrl) {
      posterAction = dryRun ? 'clear-external-url' : 'cleared-external-url';
      clearPosterFields = true;
      if (!dryRun) externalUrlsClearedCount += 1;
    }

    reportCandidates.push({
      id: item.id,
      title: String(data.title || item.id),
      isoDate: String(data.isoDate || ''),
      endDateTime: String(data.endDateTime || ''),
      currentLifecycleStatus: String(data.lifecycleStatus || ''),
      computedLifecycleStatus: 'Completed',
      hasPosterUrl,
      hasPosterPublicId,
      posterPublicId: publicId || null,
      posterAction,
      needsArchiveUpdate: needsLifecycleArchive,
    });

    if (!dryRun && (needsLifecycleArchive || clearPosterFields)) {
      if (needsLifecycleArchive) {
        archiveStateUpdatesCount += 1;
        archivedIds.add(item.id);
      }

      const patch = {
        lifecycleStatus: 'Completed',
        featured: false,
        updatedAt: FieldValue.serverTimestamp(),
      };

      if (clearPosterFields) {
        patch.posterUrl = '';
        patch.posterPublicId = '';
        for (const metaField of [
          'posterMetadata',
          'posterWidth',
          'posterHeight',
          'posterBytes',
          'posterFormat',
        ]) {
          if (metaField in data) {
            patch[metaField] = FieldValue.delete();
          }
        }
      }

      cleanupUpdates.push({
        ref: item.ref,
        id: item.id,
        patch,
        deletedMediaAssetId:
          posterAction === 'destroyed-cloudinary' && publicId
            ? buildMediaAssetDocId(publicId)
            : null,
      });
    }
  }

  if (dryRun) {
    return {
      dryRun: true,
      evaluatedEventsCount: docs.length,
      completedCandidatesCount: completedCandidates.length,
      archiveUpdatesCount: reportCandidates.filter((c) => c.needsArchiveUpdate).length,
      postersToDeleteCount: reportCandidates.filter((c) => c.posterAction === 'destroy-cloudinary')
        .length,
      externalUrlsToClearCount: reportCandidates.filter(
        (c) => c.posterAction === 'clear-external-url',
      ).length,
      sharedAssetsPreservedCount,
      candidates: reportCandidates,
      failedDeletions: [],
    };
  }

  if (cleanupUpdates.length > 0) {
    const batch = adminDb.batch();
    for (const upd of cleanupUpdates) {
      batch.update(upd.ref, upd.patch);
      if (upd.deletedMediaAssetId) {
        batch.delete(adminDb.collection('media_assets').doc(upd.deletedMediaAssetId));
      }
    }

    if (archivedIds.size > 0) {
      const featuredRef = adminDb.collection('public_config').doc('featured');
      const featuredSnap = await featuredRef.get();
      if (featuredSnap.exists) {
        const order = Array.isArray(featuredSnap.data()?.featuredEventOrder)
          ? featuredSnap.data().featuredEventOrder
          : [];
        const nextOrder = order.filter((fid) => !archivedIds.has(fid));
        if (nextOrder.length !== order.length) {
          batch.set(
            featuredRef,
            {
              featuredEventOrder: nextOrder,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          );
        }
      }
    }

    const logRef = adminDb.collection('admin_logs').doc();
    batch.set(logRef, {
      timestamp: now.toISOString(),
      adminId: 'SYSTEM-SCHEDULER',
      adminName: 'Archive & Media Cleanup',
      event: `Archived ${archiveStateUpdatesCount} completed event(s); deleted ${postersDeletedCount} Cloudinary poster(s); preserved ${sharedAssetsPreservedCount} shared asset(s); failed ${failedDeletions.length}`,
      targetRecord: `${cleanupUpdates.length} event(s)`,
      targetIp: 'scheduler',
    });

    await batch.commit();
  }

  return {
    dryRun: false,
    evaluatedEventsCount: docs.length,
    completedCandidatesCount: completedCandidates.length,
    archivedCount: archiveStateUpdatesCount,
    postersDeletedCount,
    externalUrlsClearedCount,
    sharedAssetsPreservedCount,
    failedDeletions,
    shouldInvalidateCache: cleanupUpdates.length > 0,
    candidates: reportCandidates,
  };
}
