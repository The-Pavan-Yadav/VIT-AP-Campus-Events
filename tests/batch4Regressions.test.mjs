import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('zero undefined Tailwind color tokens remain in src/', () => {
  const re =
    /(?<![\w-])(text|border|bg|accent|ring)-(error|primary|light-success|dark-success|light-warning|dark-warning)(?:\/[0-9]+)?(?![\w-])/g;
  const hits = [];

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
        const lines = fs.readFileSync(full, 'utf8').split('\n');
        lines.forEach((line, idx) => {
          const m = line.match(re);
          if (m) hits.push(`${full}:${idx + 1} ${m.join(' ')}`);
        });
      }
    }
  };
  walk(path.resolve(process.cwd(), 'src'));
  assert.deepEqual(hits, []);
});

test('HomePage scroll restoration race, category dedup, poster viewer, and maintenance a11y fixes', () => {
  const homeSrc = fs.readFileSync(
    new URL('../src/pages/public/HomePage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(homeSrc, /dedupeFilterCategories\(list\)/);
  assert.match(homeSrc, /if \(pendingScrollRef\.current && !restoredScrollRef\.current\) return;/);
  assert.match(homeSrc, /window\.addEventListener\('pagehide', flushScroll\)/);
  assert.match(homeSrc, /window\.cancelAnimationFrame\(rafId\)/);

  const posterSrc = fs.readFileSync(
    new URL('../src/components/common/EventPosterImage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(posterSrc, /setFailedSrc\(src\)/);
  assert.match(posterSrc, /if \(el\.naturalWidth > 0\)/);
  assert.match(posterSrc, /key=\{src\}/);

  const lightboxSrc = fs.readFileSync(
    new URL('../src/components/common/PosterLightboxModal.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(lightboxSrc, /onWheel=\{handleWheel\}/);
  assert.match(lightboxSrc, /addEventListener\('wheel', onWheel, \{ passive: false \}\)/);
  assert.match(lightboxSrc, /lastTouchTimeRef/);
  assert.match(lightboxSrc, /onError=\{\(\) => setImgFailed\(true\)\}/);
  assert.match(lightboxSrc, /setSwipeY\(Math\.max\(0, dy\)\)/);

  const maintSrc = fs.readFileSync(
    new URL('../src/components/maintenance/FullScreenMaintenancePage.tsx', import.meta.url),
    'utf8',
  );
  assert.match(maintSrc, /textMuted = isDark \? 'text-\[#A1A1AA\]' : 'text-\[#52525B\]'/);
  assert.match(maintSrc, /sm:pb-\[max\(4rem,env\(safe-area-inset-bottom\)\)\]/);
  assert.match(maintSrc, /previewTimerRef/);

  const previewSrc = fs.readFileSync(
    new URL('../src/components/superadmin/MaintenancePreviewOverlay.tsx', import.meta.url),
    'utf8',
  );
  assert.match(previewSrc, /useModalFocusTrap\(/);
  assert.match(previewSrc, /aria-pressed=\{viewport === 'desktop'\}/);
  assert.match(previewSrc, /aria-pressed=\{previewTheme === 'dark'\}/);

  const mobileCardSrc = fs.readFileSync(
    new URL('../src/components/common/MobileEventCard.tsx', import.meta.url),
    'utf8',
  );
  assert.match(mobileCardSrc, /sizes="\(max-width: 767px\) 46vw, 240px"/);
});
