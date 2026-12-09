import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  computeIstLifecycleServer,
  isScheduledPublishDueServer,
} from '../server/scheduledPublisher.mjs';

test('server IST scheduler detects due Scheduled events strictly in IST (+05:30)', () => {
  const now = new Date('2026-12-09T14:00:00+05:30');
  assert.equal(
    isScheduledPublishDueServer(
      { publishState: 'Scheduled', scheduledPublishTime: '2026-12-09T13:59' },
      now,
    ),
    true,
  );
  assert.equal(
    isScheduledPublishDueServer(
      { publishState: 'Scheduled', scheduledPublishTime: '2026-12-09T14:05' },
      now,
    ),
    false,
  );
  assert.equal(
    isScheduledPublishDueServer(
      { publishState: 'Draft', scheduledPublishTime: '2026-12-09T12:00' },
      now,
    ),
    false,
  );
});

test('computeIstLifecycleServer matches frontend IST lifecycle transitions', () => {
  const now = new Date('2026-12-09T14:00:00+05:30');
  assert.equal(
    computeIstLifecycleServer(
      { startDateTime: '2026-12-09T10:00', endDateTime: '2026-12-09T19:00', isoDate: '2026-12-09' },
      now,
    ),
    'Happening Today',
  );
  assert.equal(
    computeIstLifecycleServer(
      {
        startDateTime: '2026-12-15T10:00',
        endDateTime: '2026-12-15T17:00',
        isoDate: '2026-12-15',
        registrationDeadlineIso: '2026-12-10T18:00',
      },
      now,
    ),
    'Closing Soon',
  );
});

test('Vercel serverless entrypoints and vercel.json configuration are valid', async () => {
  const vercelRaw = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.ok(Array.isArray(vercelRaw.rewrites));
  assert.ok(
    vercelRaw.rewrites.some(
      (r) => typeof r.source === 'string' && r.source.includes('api/') && r.destination === '/index.html',
    ),
  );
  assert.ok(Array.isArray(vercelRaw.crons));
  assert.ok(
    vercelRaw.crons.some(
      (c) => c.path === '/api/cron/publish-scheduled' && c.schedule === '0 0 * * *',
    ),
  );

  const indexMod = await import('../api/index.mjs');
  const catchAllMod = await import('../api/[...route].mjs');
  assert.equal(typeof indexMod.default, 'function');
  assert.equal(typeof catchAllMod.default, 'function');
});
