import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  DEFAULT_WINDOW_BOUNDS,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  isAllowedExternalUrl,
  isSameAppNavigation,
  resolveAppTarget,
  sanitizeWindowBounds,
} = require('../../electron/helpers.cjs') as {
  DEFAULT_WINDOW_BOUNDS: { width: number; height: number; isMaximized: boolean };
  MIN_WINDOW_WIDTH: number;
  MIN_WINDOW_HEIGHT: number;
  isAllowedExternalUrl: (url: string) => boolean;
  isSameAppNavigation: (target: string, appUrl: string) => boolean;
  resolveAppTarget: (
    rawAppUrl: string,
    localPath: string,
  ) => { mode: 'remote'; url: string } | { mode: 'local'; filePath: string };
  sanitizeWindowBounds: (
    saved: Record<string, unknown> | null,
    displays: Array<{ workArea: { x: number; y: number; width: number; height: number } }>,
  ) => { x?: number; y?: number; width: number; height: number; isMaximized: boolean };
};

test('isAllowedExternalUrl permits https, http, and mailto while blocking dangerous schemes', () => {
  assert.equal(isAllowedExternalUrl('https://supabase.com/docs'), true);
  assert.equal(isAllowedExternalUrl('http://example.com'), true);
  assert.equal(isAllowedExternalUrl('mailto:team@example.com'), true);

  assert.equal(isAllowedExternalUrl('javascript:alert(1)'), false);
  assert.equal(isAllowedExternalUrl('file:///C:/Windows/System32/cmd.exe'), false);
  assert.equal(isAllowedExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isAllowedExternalUrl(''), false);
});

test('resolveAppTarget uses valid Vercel HTTPS URL or falls back to local dist/index.html', () => {
  assert.deepEqual(
    resolveAppTarget('https://folio-crm.vercel.app', '/app/dist/index.html'),
    { mode: 'remote', url: 'https://folio-crm.vercel.app/' },
  );
  assert.deepEqual(resolveAppTarget('', '/app/dist/index.html'), {
    mode: 'local',
    filePath: '/app/dist/index.html',
  });
  assert.deepEqual(
    resolveAppTarget('http://untrusted-http.example.com', '/app/dist/index.html'),
    { mode: 'local', filePath: '/app/dist/index.html' },
  );
  assert.deepEqual(
    resolveAppTarget('http://localhost:3000', '/app/dist/index.html'),
    { mode: 'remote', url: 'http://localhost:3000/' },
  );
});

test('isSameAppNavigation distinguishes internal hash navigation from external domains', () => {
  assert.equal(
    isSameAppNavigation(
      'https://folio-crm.vercel.app/#/clients/123',
      'https://folio-crm.vercel.app/',
    ),
    true,
  );
  assert.equal(
    isSameAppNavigation(
      'https://external-site.example.com/docs',
      'https://folio-crm.vercel.app/',
    ),
    false,
  );
  assert.equal(isSameAppNavigation('file:///app/dist/index.html#/clients/1', ''), true);
  assert.equal(isSameAppNavigation('https://external-site.example.com', ''), false);
});

test('sanitizeWindowBounds enforces defaults, minimums, and active display visibility', () => {
  const displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }];

  assert.deepEqual(sanitizeWindowBounds(null, displays), DEFAULT_WINDOW_BOUNDS);

  assert.deepEqual(
    sanitizeWindowBounds(
      { x: 100, y: 80, width: 1400, height: 900, isMaximized: false },
      displays,
    ),
    { x: 100, y: 80, width: 1400, height: 900, isMaximized: false },
  );

  // Off-screen coordinates from a disconnected monitor drop x/y safely
  assert.deepEqual(
    sanitizeWindowBounds(
      { x: 4000, y: 200, width: 500, height: 400, isMaximized: true },
      displays,
    ),
    { width: MIN_WINDOW_WIDTH, height: MIN_WINDOW_HEIGHT, isMaximized: true },
  );
});
