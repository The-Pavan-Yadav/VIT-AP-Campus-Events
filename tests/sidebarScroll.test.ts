import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const repoRoot = process.cwd();

function readWorkspaceFile(relativePath: string): string {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

test('CSS defines thin theme-aware dark charcoal and light neutral sidebar scrollbars', () => {
  const css = readWorkspaceFile('src/index.css');
  assert.match(css, /:root\s*\{[\s\S]*color-scheme:\s*light;/);
  assert.match(css, /:root\.dark\s*\{[\s\S]*color-scheme:\s*dark;/);
  assert.match(css, /\.sidebar-scrollbar\s*\{[\s\S]*overflow-anchor:\s*none;/);
  assert.match(css, /\.sidebar-scrollbar::-webkit-scrollbar\s*\{[\s\S]*width:\s*5px;/);
  assert.match(css, /\.sidebar-scrollbar::-webkit-scrollbar-track\s*\{[\s\S]*background:\s*transparent;/);
  assert.match(css, /\.dark \.sidebar-scrollbar::-webkit-scrollbar-thumb\s*\{[\s\S]*#3f3f46/);
  assert.match(css, /\.dark \.sidebar-scrollbar::-webkit-scrollbar-thumb:hover\s*\{[\s\S]*#52525b/);
});

test('AdminLayout and SuperAdminLayout implement persistent outlets, independent scrolling, and fixed footers', () => {
  const adminLayout = readWorkspaceFile('src/components/layouts/AdminLayout.tsx');
  const superAdminLayout = readWorkspaceFile('src/components/layouts/SuperAdminLayout.tsx');
  const hook = readWorkspaceFile('src/components/layouts/usePersistentSidebarScroll.ts');

  for (const [name, src] of [
    ['AdminLayout', adminLayout],
    ['SuperAdminLayout', superAdminLayout],
  ] as const) {
    assert.ok(src.includes('usePersistentSidebarScroll'), `${name} should use persistent scroll hook`);
    assert.ok(src.includes('lg:h-screen lg:overflow-hidden flex'), `${name} desktop shell should isolate scroll panes`);
    assert.ok(!src.includes('min-h-screen flex overflow-x-hidden'), `${name} must not apply overflow-x-hidden on sticky flex root`);
    assert.ok(
      src.includes('flex-1 min-h-0 overflow-y-auto overscroll-contain sidebar-scrollbar'),
      `${name} nav should scroll independently with themed scrollbar`,
    );
    assert.ok(
      src.includes('flex-1 min-h-0 lg:overflow-y-auto sidebar-scrollbar'),
      `${name} main workspace should scroll independently on desktop`,
    );
    assert.ok(src.includes('View Public Site'), `${name} footer should include View Public Site`);
    assert.ok(src.includes('aria-label="Sign Out"'), `${name} footer should include fixed logout button`);
  }

  assert.ok(adminLayout.includes('export function AdminPortalOutlet'), 'AdminLayout exports AdminPortalOutlet');
  assert.ok(superAdminLayout.includes('export function SuperAdminPortalOutlet'), 'SuperAdminLayout exports SuperAdminPortalOutlet');
  assert.ok(!superAdminLayout.includes('View Public Website'), 'SuperAdminLayout avoids duplicate View Public Website inside scrolling nav');
  assert.ok(hook.includes('sessionStorage') && hook.includes('useLayoutEffect'), 'Scroll hook restores scroll position synchronously');
});

test('App router mounts AdminPortalOutlet and SuperAdminPortalOutlet as parent layout routes', () => {
  const app = readWorkspaceFile('src/App.tsx');
  assert.match(app, /<RequireAdmin>\s*<AdminPortalOutlet\s*\/>\s*<\/RequireAdmin>/);
  assert.match(app, /<RequireSuperAdmin>\s*<SuperAdminPortalOutlet\s*\/>\s*<\/RequireSuperAdmin>/);
});
