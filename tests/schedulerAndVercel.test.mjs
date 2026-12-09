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

test('Vercel serverless entrypoint, path preservation, and vercel.json configuration are valid', async () => {
  const vercelRaw = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.ok(Array.isArray(vercelRaw.rewrites));
  const apiIdx = vercelRaw.rewrites.findIndex(
    (r) => r.source === '/api/:path*' && r.destination === '/api/index.mjs?__route=:path*',
  );
  const spaIdx = vercelRaw.rewrites.findIndex(
    (r) => typeof r.source === 'string' && r.source.includes('api/') && r.destination === '/index.html',
  );
  assert.ok(apiIdx === 0, 'API rewrite must be evaluated first');
  assert.ok(spaIdx > apiIdx, 'SPA fallback rewrite must come after API rewrite');
  assert.ok(Array.isArray(vercelRaw.crons));
  assert.ok(
    vercelRaw.crons.some(
      (c) => c.path === '/api/cron/publish-scheduled' && c.schedule === '0 0 * * *',
    ),
  );

  const { resolveRequestUrl } = await import('../server/superAdminServer.mjs');
  const direct = resolveRequestUrl({ url: '/api/student/onboarding', headers: { host: 'vitap-campus-events.vercel.app' } });
  assert.equal(direct.pathname, '/api/student/onboarding');

  const rewritten = resolveRequestUrl({
    url: '/api/index.mjs?__route=student/onboarding',
    headers: { host: 'vitap-campus-events.vercel.app' },
  });
  assert.equal(rewritten.pathname, '/api/student/onboarding');

  const withQuery = resolveRequestUrl({
    url: '/api/index.mjs?__route=admin/media/screenshot&issueId=iss-42',
    headers: { host: 'vitap-campus-events.vercel.app' },
  });
  assert.equal(withQuery.pathname, '/api/admin/media/screenshot');
  assert.equal(withQuery.searchParams.get('issueId'), 'iss-42');

  const indexMod = await import('../api/index.mjs');
  assert.equal(typeof indexMod.default, 'function');

  // Emulate Vercel serverless invocation on /api/health
  let statusCode = 0;
  let body = '';
  const mockRes = {
    headersSent: false,
    writeHead(code) {
      statusCode = code;
      this.headersSent = true;
    },
    end(chunk) {
      body = String(chunk ?? '');
    },
  };
  await indexMod.default(
    { method: 'GET', url: '/api/index.mjs?__route=health', headers: { host: 'vitap-campus-events.vercel.app' } },
    mockRes,
  );
  assert.equal(statusCode, 200);
  const parsed = JSON.parse(body);
  assert.equal(parsed.ok, true);
});
