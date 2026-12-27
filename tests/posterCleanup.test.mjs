import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { extractCloudinaryPublicIdFromUrl } from '../server/cloudinaryService.mjs';
import {
  cleanupCompletedEventPosters,
  isEventCompletedForArchiving,
  stripPosterMetadataFieldsForPublic,
} from '../server/posterCleanupService.mjs';

function createMockAdminDb(seedDocs = {}) {
  const store = new Map();
  for (const [col, docs] of Object.entries(seedDocs)) {
    const colMap = new Map();
    for (const [id, data] of Object.entries(docs)) {
      colMap.set(id, structuredClone(data));
    }
    store.set(col, colMap);
  }

  const getCol = (name) => {
    if (!store.has(name)) store.set(name, new Map());
    return store.get(name);
  };

  const makeRef = (colName, id) => ({
    id,
    _col: colName,
    async get() {
      const val = getCol(colName).get(id);
      return {
        id,
        ref: makeRef(colName, id),
        exists: val !== undefined,
        data: () => (val !== undefined ? structuredClone(val) : undefined),
      };
    },
    async delete() {
      getCol(colName).delete(id);
    },
  });

  const makeQuery = (colName, filters = [], lim = 200) => ({
    where(field, op, value) {
      return makeQuery(colName, [...filters, { field, op, value }], lim);
    },
    limit(n) {
      return makeQuery(colName, filters, n);
    },
    async get() {
      const col = getCol(colName);
      const docs = [];
      for (const [id, data] of col.entries()) {
        const matches = filters.every((f) => f.op === '==' && data?.[f.field] === f.value);
        if (matches) {
          docs.push({
            id,
            ref: makeRef(colName, id),
            exists: true,
            data: () => structuredClone(data),
          });
        }
        if (docs.length >= lim) break;
      }
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  });

  const db = {
    collection(name) {
      return {
        doc(id) {
          const docId = id || `auto_${Math.random().toString(36).slice(2, 10)}`;
          return makeRef(name, docId);
        },
        where(field, op, value) {
          return makeQuery(name, [{ field, op, value }]);
        },
      };
    },
    batch() {
      const ops = [];
      return {
        update(ref, patch) {
          ops.push({ type: 'update', ref, patch });
        },
        set(ref, data, options = {}) {
          ops.push({ type: 'set', ref, data, options });
        },
        delete(ref) {
          ops.push({ type: 'delete', ref });
        },
        async commit() {
          for (const op of ops) {
            const col = getCol(op.ref._col);
            if (op.type === 'delete') {
              col.delete(op.ref.id);
              continue;
            }
            const cur = col.get(op.ref.id) || {};
            const next = op.type === 'set' && !op.options?.merge ? {} : { ...cur };
            for (const [k, v] of Object.entries(op.patch ?? op.data)) {
              if (v && typeof v === 'object' && v.constructor?.name === 'DeleteTransform') {
                delete next[k];
              } else if (
                v &&
                typeof v === 'object' &&
                v.constructor?.name === 'ServerTimestampTransform'
              ) {
                next[k] = '2026-12-11T14:30:00.000Z';
              } else {
                next[k] = v;
              }
            }
            col.set(op.ref.id, next);
          }
        },
      };
    },
    _dump: (colName, id) => getCol(colName).get(id),
    _dumpCol: (colName) => Array.from(getCol(colName).entries()),
  };

  return db;
}

test('extractCloudinaryPublicIdFromUrl & isEventCompletedForArchiving handle IST end dates cleanly', () => {
  assert.equal(
    extractCloudinaryPublicIdFromUrl(
      'https://res.cloudinary.com/pcthvn3d/image/upload/v1730000000/vitap-campus-events/posters/hack2026.webp',
    ),
    'vitap-campus-events/posters/hack2026',
  );
  assert.equal(extractCloudinaryPublicIdFromUrl('https://example.com/poster.png'), '');

  const now = new Date('2026-12-11T14:30:00.000Z'); // 20:00 IST
  assert.equal(
    isEventCompletedForArchiving(
      {
        publishState: 'Published',
        lifecycleStatus: 'Upcoming',
        endDateTime: '2026-12-11T19:00',
      },
      now,
    ),
    true,
  );
  assert.equal(
    isEventCompletedForArchiving(
      {
        publishState: 'Published',
        lifecycleStatus: 'Happening Today',
        endDateTime: '2026-12-11T21:00',
      },
      now,
    ),
    false,
  );
  assert.equal(
    isEventCompletedForArchiving(
      {
        publishState: 'Draft',
        lifecycleStatus: 'Upcoming',
        endDateTime: '2026-12-01T10:00',
      },
      now,
    ),
    false,
  );
});

test('cleanupCompletedEventPosters executes safe dry-run and idempotent batch cleanup preserving shared posters & retries', async () => {
  const now = new Date('2026-12-11T14:30:00.000Z');
  const db = createMockAdminDb({
    events: {
      ended_unshared: {
        id: 'ended_unshared',
        title: 'Past Hackathon 2026',
        publishState: 'Published',
        lifecycleStatus: 'Happening Today',
        featured: true,
        isoDate: '2026-12-10',
        endDateTime: '2026-12-10T18:00',
        venue: 'AB-1',
        description: 'Preserved full event details.',
        posterUrl:
          'https://res.cloudinary.com/pcthvn3d/image/upload/v1/vitap-campus-events/posters/past-1.jpg',
        posterPublicId: 'vitap-campus-events/posters/past-1',
        posterWidth: 1000,
      },
      ended_shared: {
        id: 'ended_shared',
        title: 'Past Shared Poster Event',
        publishState: 'Published',
        lifecycleStatus: 'Upcoming',
        featured: false,
        isoDate: '2026-12-09',
        endDateTime: '2026-12-09T17:00',
        posterUrl:
          'https://res.cloudinary.com/pcthvn3d/image/upload/v1/vitap-campus-events/posters/shared.jpg',
        posterPublicId: 'vitap-campus-events/posters/shared',
      },
      upcoming_active: {
        id: 'upcoming_active',
        title: 'Upcoming Active Event',
        publishState: 'Published',
        lifecycleStatus: 'Upcoming',
        featured: true,
        isoDate: '2026-12-20',
        endDateTime: '2026-12-20T18:00',
        posterUrl:
          'https://res.cloudinary.com/pcthvn3d/image/upload/v1/vitap-campus-events/posters/shared.jpg',
        posterPublicId: 'vitap-campus-events/posters/shared',
      },
      ended_retry: {
        id: 'ended_retry',
        title: 'Transient Failure Event',
        publishState: 'Published',
        lifecycleStatus: 'Upcoming',
        featured: false,
        isoDate: '2026-12-08',
        endDateTime: '2026-12-08T18:00',
        posterUrl:
          'https://res.cloudinary.com/pcthvn3d/image/upload/v1/vitap-campus-events/posters/flaky.jpg',
        posterPublicId: 'vitap-campus-events/posters/flaky',
      },
    },
    public_config: {
      featured: {
        featuredEventOrder: ['ended_unshared', 'upcoming_active'],
        featuredAutoplayIntervalSec: 5,
      },
    },
  });

  // 1. Dry-run makes zero mutations and zero Cloudinary calls
  let calls = [];
  const dryReport = await cleanupCompletedEventPosters(db, {
    dryRun: true,
    now,
    destroyFn: async (arg) => {
      calls.push(arg);
      return { ok: true, result: 'ok' };
    },
  });
  assert.equal(dryReport.dryRun, true);
  assert.equal(dryReport.completedCandidatesCount, 3);
  assert.equal(dryReport.postersToDeleteCount, 2);
  assert.equal(dryReport.sharedAssetsPreservedCount, 1);
  assert.equal(calls.length, 0);
  assert.equal(db._dump('events', 'ended_unshared').posterPublicId, 'vitap-campus-events/posters/past-1');

  // 2. Execute run where flaky.jpg fails deletion: flaky retains identifiers for retry; unshared deletes; shared preserves Cloudinary file
  const destroyedIds = [];
  const firstRun = await cleanupCompletedEventPosters(db, {
    dryRun: false,
    now,
    retryDelaysMs: [0],
    destroyFn: async ({ publicId }) => {
      if (publicId.endsWith('/flaky')) {
        throw new Error('Cloudinary temporary 502');
      }
      destroyedIds.push(publicId);
      return { ok: true, result: 'ok' };
    },
  });
  assert.equal(firstRun.postersDeletedCount, 1);
  assert.equal(firstRun.sharedAssetsPreservedCount, 1);
  assert.equal(firstRun.failedDeletions.length, 1);
  assert.deepEqual(destroyedIds, ['vitap-campus-events/posters/past-1']);

  const archived = db._dump('events', 'ended_unshared');
  assert.equal(archived.lifecycleStatus, 'Completed');
  assert.equal(archived.featured, false);
  assert.equal(archived.posterUrl, '');
  assert.equal(archived.posterPublicId, '');
  assert.equal(archived.posterWidth, undefined);
  assert.equal(archived.title, 'Past Hackathon 2026');
  assert.equal(archived.description, 'Preserved full event details.');

  // Shared asset was removed from completed doc, NOT destroyed in Cloudinary, and active event untouched
  const archivedShared = db._dump('events', 'ended_shared');
  assert.equal(archivedShared.posterUrl, '');
  assert.equal(archivedShared.posterPublicId, '');
  assert.equal(
    db._dump('events', 'upcoming_active').posterPublicId,
    'vitap-campus-events/posters/shared',
  );

  // Featured carousel order removed ended_unshared automatically
  assert.deepEqual(db._dump('public_config', 'featured').featuredEventOrder, ['upcoming_active']);

  // Transient failure kept poster identifiers intact so next run retries cleanly!
  const retryPendingDoc = db._dump('events', 'ended_retry');
  assert.equal(retryPendingDoc.lifecycleStatus, 'Completed');
  assert.equal(retryPendingDoc.posterPublicId, 'vitap-campus-events/posters/flaky');

  // 3. Second run recovers flaky.jpg and is idempotent on ended_unshared & ended_shared
  const secondRun = await cleanupCompletedEventPosters(db, {
    dryRun: false,
    now,
    retryDelaysMs: [0],
    destroyFn: async ({ publicId }) => {
      destroyedIds.push(publicId);
      return { ok: true, result: 'ok' };
    },
  });
  assert.equal(secondRun.postersDeletedCount, 1);
  assert.equal(secondRun.failedDeletions.length, 0);
  assert.deepEqual(destroyedIds, [
    'vitap-campus-events/posters/past-1',
    'vitap-campus-events/posters/flaky',
  ]);
  assert.equal(db._dump('events', 'ended_retry').posterPublicId, '');

  // 4. Third run finds 0 remaining work (100% idempotent)
  const thirdRun = await cleanupCompletedEventPosters(db, { dryRun: false, now });
  assert.equal(thirdRun.completedCandidatesCount, 0);
});

test('stripPosterMetadataFieldsForPublic and Past Event UI cards stay text-only without empty image frames', () => {
  const projected = stripPosterMetadataFieldsForPublic({
    id: 'ev1',
    title: 'Ended Event',
    posterUrl: 'https://res.cloudinary.com/demo/image/upload/v1/vitap-campus-events/posters/x.png',
    posterPublicId: 'vitap-campus-events/posters/x',
    featured: true,
    venue: 'Auditorium',
  });
  assert.equal(projected.posterUrl, '');
  assert.equal(projected.featured, false);
  assert.equal(projected.lifecycleStatus, 'Completed');
  assert.equal(projected.venue, 'Auditorium');
  assert.equal('posterPublicId' in projected, false);

  const root = process.cwd();
  const desktopCard = fs.readFileSync(
    path.join(root, 'src/components/common/DesktopEventCard.tsx'),
    'utf8',
  );
  const mobileCard = fs.readFileSync(
    path.join(root, 'src/components/common/MobileEventCard.tsx'),
    'utf8',
  );
  const detailsPage = fs.readFileSync(
    path.join(root, 'src/pages/public/EventDetailsPage.tsx'),
    'utf8',
  );
  assert.ok(desktopCard.includes('!isCompleted && Boolean(event.posterUrl)'));
  assert.ok(mobileCard.includes('!isCompleted && Boolean(event.posterUrl)'));
  assert.ok(
    detailsPage.includes("Boolean(event.posterUrl) && liveLifecycleStatus !== 'Completed'") ||
      detailsPage.includes("event.posterUrl && event.lifecycleStatus !== 'Completed'"),
  );
});
