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
