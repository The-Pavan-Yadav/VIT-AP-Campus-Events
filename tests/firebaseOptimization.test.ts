import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cachedFetch,
  claimScheduledSyncWindow,
  claimSessionEventView,
  getFirestoreMetrics,
  invalidateCache,
  isQuotaOrUnavailableError,
  resetFirestoreMetrics,
  resetQuotaBackoff,
  resetTrackedViewsForTest,
} from '../src/lib/firestoreCache.ts';

test('cachedFetch deduplicates concurrent fetches and reuses TTL cache across reads (>90% reduction)', async () => {
  invalidateCache();
  resetQuotaBackoff();
  resetFirestoreMetrics();

  let actualFirestoreCalls = 0;
  const fetcher = async () => {
    actualFirestoreCalls += 1;
    await new Promise((r) => setTimeout(r, 15));
    return [{ id: 'ev-1' }, { id: 'ev-2' }];
  };

  // Simulate 20 concurrent/subsequent page renders & reloads reading the same catalog
  const firstWave = await Promise.all(
    Array.from({ length: 10 }, () =>
      cachedFetch('events:public', 3 * 60_000, fetcher, { estimatedDocCount: 10 }),
    ),
  );
  const secondWave = await Promise.all(
    Array.from({ length: 10 }, () =>
      cachedFetch('events:public', 3 * 60_000, fetcher, { estimatedDocCount: 10 }),
    ),
  );

  assert.equal(actualFirestoreCalls, 1);
  assert.equal(firstWave[0].length, 2);
  assert.equal(secondWave[9].length, 2);

  const m = getFirestoreMetrics();
  const baselineReadsWithoutCache = 20 * 10; // 200 reads
  const optimizedReads = m.reads; // 10 reads (1 fetch of 10 docs)
  const reductionPct = ((baselineReadsWithoutCache - optimizedReads) / baselineReadsWithoutCache) * 100;
  assert.ok(reductionPct >= 90, `Expected >=90% read reduction, got ${reductionPct}%`);
});

test('cachedFetch falls back cleanly on resource-exhausted without failing cached callers', async () => {
  invalidateCache();
  resetQuotaBackoff();
  resetFirestoreMetrics();

  await cachedFetch('public_config:global', 1, async () => ({ maintenanceMode: false }), {
    estimatedDocCount: 1,
  });

  // Wait > 1ms so TTL expires, then simulate Firestore RESOURCE_EXHAUSTED
  await new Promise((r) => setTimeout(r, 5));
  let calls = 0;
  const staleFallback = await cachedFetch(
    'public_config:global',
    1,
    async () => {
      calls += 1;
      const err = new Error('8 RESOURCE_EXHAUSTED: Quota exceeded.');
      (err as Error & { code: string }).code = 'resource-exhausted';
      throw err;
    },
    { estimatedDocCount: 1 },
  );

  assert.equal(calls, 1);
  assert.deepEqual(staleFallback, { maintenanceMode: false });
  assert.equal(getFirestoreMetrics().quotaBackoffs, 1);

  // Subsequent call within backoff window returns stale cache without hitting Firestore
  const skippedRetry = await cachedFetch(
    'public_config:global',
    1,
    async () => {
      calls += 1;
      return { maintenanceMode: true };
    },
    { estimatedDocCount: 1 },
  );
  assert.equal(calls, 1);
  assert.deepEqual(skippedRetry, { maintenanceMode: false });
});

test('isQuotaOrUnavailableError identifies quota and transient Firestore outages', () => {
  assert.equal(isQuotaOrUnavailableError({ code: 'resource-exhausted' }), true);
  assert.equal(isQuotaOrUnavailableError({ code: 'unavailable' }), true);
  assert.equal(isQuotaOrUnavailableError(new Error('8 RESOURCE_EXHAUSTED: Quota exceeded.')), true);
  assert.equal(isQuotaOrUnavailableError({ code: 'permission-denied' }), false);
});

test('claimSessionEventView eliminates EventDetailsPage repeated-render view write loops', () => {
  resetTrackedViewsForTest();
  resetFirestoreMetrics();

  let writeCount = 0;
  for (let i = 0; i < 50; i += 1) {
    if (claimSessionEventView('event-123')) {
      writeCount += 1;
    }
  }
  assert.equal(writeCount, 1);
  const reductionPct = ((50 - writeCount) / 50) * 100;
  assert.ok(reductionPct >= 95);
});

test('claimScheduledSyncWindow debounces scheduled publish scans across route transitions', () => {
  resetTrackedViewsForTest();
  resetFirestoreMetrics();

  const t0 = 1_700_000_000_000;
  let scans = 0;
  for (let i = 0; i < 20; i += 1) {
    if (claimScheduledSyncWindow(5 * 60_000, t0 + i * 5_000)) {
      scans += 1;
    }
  }
  assert.equal(scans, 1);
  assert.equal(getFirestoreMetrics().syncSkipped, 19);

  // After 5 minutes cooldown expires, next scan is permitted once
  assert.equal(claimScheduledSyncWindow(5 * 60_000, t0 + 5 * 60_000 + 1), true);
});
