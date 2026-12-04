'use strict';

const DEFAULT_WINDOW_BOUNDS = Object.freeze({
  width: 1280,
  height: 800,
  isMaximized: false,
});

const MIN_WINDOW_WIDTH = 960;
const MIN_WINDOW_HEIGHT = 640;

const ALLOWED_EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);

/**
 * Strictly validates external links before handing them to shell.openExternal.
 * Blocks javascript:, file:, data:, vbscript:, and custom OS protocol handlers.
 */
function isAllowedExternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_EXTERNAL_PROTOCOLS.has(parsed.protocol);
  } catch {
    return false;
  }
}

/**
 * Validates APP_URL for loading the live Vercel deployment inside Electron.
 * Permits HTTPS production URLs and localhost/127.0.0.1 HTTP URLs for local dev.
 * Falls back to the bundled local dist/index.html when empty or invalid.
 */
function resolveAppTarget(rawAppUrl, localIndexPath) {
  const trimmed = typeof rawAppUrl === 'string' ? rawAppUrl.trim() : '';
  if (!trimmed) {
    return { mode: 'local', filePath: localIndexPath };
  }

  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalDevHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

    if (isHttps || isLocalDevHttp) {
      return { mode: 'remote', url: parsed.toString() };
    }
  } catch {
    // Fall through to local fallback
  }

  return { mode: 'local', filePath: localIndexPath };
}

/**
 * Determines whether a navigation target belongs to the Folio app origin
 * (or bundled file:// page) rather than an external website.
 */
function isSameAppNavigation(targetUrl, appUrl) {
  if (typeof targetUrl !== 'string' || !targetUrl.trim()) return false;
  try {
    const target = new URL(targetUrl);
    if (target.protocol === 'file:') {
      return !appUrl;
    }
    if (!appUrl) return false;
    const base = new URL(appUrl);
    return target.origin === base.origin;
  } catch {
    return false;
  }
}

/**
 * Clamps persisted window bounds against active display work areas so
 * corrupted files or disconnected monitors never place the window off-screen.
 */
function sanitizeWindowBounds(saved, displays) {
  const width =
    typeof saved?.width === 'number' && Number.isFinite(saved.width)
      ? Math.max(MIN_WINDOW_WIDTH, Math.round(saved.width))
      : DEFAULT_WINDOW_BOUNDS.width;

  const height =
    typeof saved?.height === 'number' && Number.isFinite(saved.height)
      ? Math.max(MIN_WINDOW_HEIGHT, Math.round(saved.height))
      : DEFAULT_WINDOW_BOUNDS.height;

  const isMaximized = Boolean(saved?.isMaximized);

  const hasCoords =
    typeof saved?.x === 'number' &&
    Number.isFinite(saved.x) &&
    typeof saved?.y === 'number' &&
    Number.isFinite(saved.y);

  if (!hasCoords) {
    return { width, height, isMaximized };
  }

  const x = Math.round(saved.x);
  const y = Math.round(saved.y);
  const displayList = Array.isArray(displays) ? displays : [];

  if (displayList.length === 0) {
    return { x, y, width, height, isMaximized };
  }

  const visibleOnAnyDisplay = displayList.some((display) => {
    const area = display?.workArea;
    if (!area) return false;
    const overlapX =
      Math.min(x + width, area.x + area.width) - Math.max(x, area.x);
    const overlapY =
      Math.min(y + height, area.y + area.height) - Math.max(y, area.y);
    return overlapX >= 120 && overlapY >= 80;
  });

  if (!visibleOnAnyDisplay) {
    return { width, height, isMaximized };
  }

  return { x, y, width, height, isMaximized };
}

module.exports = {
  DEFAULT_WINDOW_BOUNDS,
  MIN_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  isAllowedExternalUrl,
  resolveAppTarget,
  isSameAppNavigation,
  sanitizeWindowBounds,
};
