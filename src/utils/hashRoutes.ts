import type { WorkspaceTab } from '../types/crm';

export interface ParsedWorkspaceRoute {
  clientId: string | null;
  tab: WorkspaceTab;
  documentId: string | null;
}

export function buildRootPath(): string {
  return '/';
}

export function buildClientPath(
  clientId: string,
  tab: WorkspaceTab = 'documents',
): string {
  const encodedClient = encodeURIComponent(clientId);
  if (tab === 'notes') {
    return `/clients/${encodedClient}/notes`;
  }
  if (tab === 'reminders') {
    return `/clients/${encodedClient}/reminders`;
  }
  return `/clients/${encodedClient}`;
}

export function buildDocumentPath(
  clientId: string,
  documentId: string,
): string {
  return `/clients/${encodeURIComponent(clientId)}/documents/${encodeURIComponent(documentId)}`;
}

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * Parses hash-router pathnames of the form:
 * - /
 * - /clients/:clientId
 * - /clients/:clientId/notes
 * - /clients/:clientId/reminders
 * - /clients/:clientId/documents/:documentId
 */
export function parseWorkspaceRoute(pathname: string): ParsedWorkspaceRoute {
  const normalized = (pathname || '/').replace(/\/+$/, '') || '/';
  const segments = normalized.split('/').filter(Boolean);

  if (segments[0] !== 'clients' || !segments[1]) {
    return {
      clientId: null,
      tab: 'documents',
      documentId: null,
    };
  }

  const clientId = safeDecodeSegment(segments[1]);

  if (segments[2] === 'notes') {
    return {
      clientId,
      tab: 'notes',
      documentId: null,
    };
  }

  if (segments[2] === 'reminders') {
    return {
      clientId,
      tab: 'reminders',
      documentId: null,
    };
  }

  if (segments[2] === 'documents' && segments[3]) {
    return {
      clientId,
      tab: 'documents',
      documentId: safeDecodeSegment(segments[3]),
    };
  }

  return {
    clientId,
    tab: 'documents',
    documentId: null,
  };
}

export type EscapeBackAction =
  | { type: 'history-back' }
  | { type: 'navigate'; path: string }
  | { type: 'none' };

export interface EscapeKeyContext {
  key: string;
  defaultPrevented: boolean;
  isComposing: boolean;
  hasModifierKey: boolean;
  hasOpenOverlay: boolean;
}

/**
 * Returns true only when an unmodified Escape press should trigger page-back
 * navigation (never while a modal, popover, dropdown menu, or IME is active).
 */
export function shouldHandleEscapeBack(context: EscapeKeyContext): boolean {
  if (context.key !== 'Escape') return false;
  if (context.defaultPrevented) return false;
  if (context.isComposing) return false;
  if (context.hasModifierKey) return false;
  if (context.hasOpenOverlay) return false;
  return true;
}

/**
 * Resolves what "one page back" should do for the current route and React Router
 * history index. Uses real in-app history when available, falls back to the
 * logical parent page on direct deep links, and never navigates out of the app.
 */
export function resolveEscapeBackAction(
  route: ParsedWorkspaceRoute,
  historyIndex: number,
): EscapeBackAction {
  if (Number.isFinite(historyIndex) && historyIndex > 0) {
    return { type: 'history-back' };
  }

  if (route.clientId) {
    if (route.documentId || route.tab !== 'documents') {
      return {
        type: 'navigate',
        path: buildClientPath(route.clientId, 'documents'),
      };
    }
  }

  return { type: 'none' };
}
