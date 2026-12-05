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

test('themed Blood Orange & Olive NSIS installer assets and splash screen are valid', () => {
  const fs = require('node:fs') as typeof import('node:fs');
  const path = require('node:path') as typeof import('node:path');
  const rootDir = path.resolve(process.cwd());

  const sidebarBmp = fs.readFileSync(
    path.join(rootDir, 'build', 'installerSidebar.bmp'),
  );
  assert.equal(sidebarBmp.toString('ascii', 0, 2), 'BM');
  assert.equal(sidebarBmp.readInt32LE(18), 164); // NSIS sidebar width
  assert.equal(sidebarBmp.readInt32LE(22), 314); // NSIS sidebar height
  assert.equal(sidebarBmp.readUInt16LE(28), 24); // 24-bit uncompressed BMP

  const headerBmp = fs.readFileSync(
    path.join(rootDir, 'build', 'installerHeader.bmp'),
  );
  assert.equal(headerBmp.toString('ascii', 0, 2), 'BM');
  assert.equal(headerBmp.readInt32LE(18), 150); // NSIS header width
  assert.equal(headerBmp.readInt32LE(22), 57); // NSIS header height
  assert.equal(headerBmp.readUInt16LE(28), 24);

  const iconIco = fs.readFileSync(path.join(rootDir, 'build', 'icon.ico'));
  assert.equal(iconIco.readUInt16LE(0), 0); // Reserved = 0
  assert.equal(iconIco.readUInt16LE(2), 1); // Type 1 = ICO
  assert.equal(iconIco.readUInt16LE(4), 4); // 4 multi-res icon frames (256, 64, 48, 32)
  assert.equal(iconIco.readUInt8(6), 0); // 256px width
  assert.equal(iconIco.readUInt8(7), 0); // 256px height

  const nsh = fs.readFileSync(
    path.join(rootDir, 'build', 'installer.nsh'),
    'utf8',
  );
  assert.equal(nsh.includes('Welcome to Folio'), true);
  assert.equal(nsh.includes('Folio is Ready'), true);
  assert.equal(nsh.includes('$\\r$\\n'), true);
  assert.equal(/[^\x09\x0a\x20-\x7e]/.test(nsh), false);
  for (const line of nsh.split('\n')) {
    const quoteCount = (line.match(/"/g) ?? []).length;
    assert.equal(
      quoteCount % 2,
      0,
      `Unbalanced quotes in installer.nsh line: ${line}`,
    );
  }

  const splashHtml = fs.readFileSync(
    path.join(rootDir, 'electron', 'splash.html'),
    'utf8',
  );
  assert.equal(splashHtml.includes('Preparing your desktop workspace'), true);
  assert.equal(splashHtml.includes('#343c2c'), true);
  assert.equal(splashHtml.includes('#c65c3b'), true);
});

