import type {
  Client,
  ClientDocument,
  ClientDocumentInput,
  ClientInput,
  ClientStatus,
  ClientValidationErrors,
  DocumentCategory,
  DocumentStatus,
  DocumentValidationErrors,
} from '../types/crm';

export const CLIENT_STATUS_ORDER: readonly ClientStatus[] = [
  'Active',
  'Onboarding',
  'Archived',
];

export const DOCUMENT_CATEGORIES: readonly DocumentCategory[] = [
  'Proposal',
  'Brief',
  'Contract',
  'SOP',
  'Meeting Notes',
  'General',
];

export const DOCUMENT_STATUSES: readonly DocumentStatus[] = [
  'Draft',
  'In Review',
  'Final',
];

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Splits comma-delimited tag text into clean individual tokens.
 */
export function parseTagInput(raw: string): string[] {
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * Trims, flattens comma-separated entries, and deduplicates tags case-insensitively
 * while preserving the first-seen casing.
 */
export function normalizeTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const item of rawTags) {
    for (const token of parseTagInput(item)) {
      const key = token.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        normalized.push(token);
      }
    }
  }

  return normalized;
}

export function validateClientInput(input: ClientInput): ClientValidationErrors {
  const errors: ClientValidationErrors = {};
  const trimmedName = input.name.trim();
  const trimmedEmail = input.contactEmail.trim();

  if (!trimmedName) {
    errors.name = 'Client name is required.';
  }

  if (trimmedEmail && !SIMPLE_EMAIL_PATTERN.test(trimmedEmail)) {
    errors.contactEmail = 'Enter a valid email address.';
  }

  return errors;
}

export function validateDocumentInput(
  input: ClientDocumentInput,
): DocumentValidationErrors {
  const errors: DocumentValidationErrors = {};

  if (!input.title.trim()) {
    errors.title = 'Document title is required.';
  }

  return errors;
}

export function validateNoteBody(body: string): string | null {
  if (!body.trim()) {
    return 'Note content cannot be empty.';
  }
  return null;
}

export function filterClients(clients: Client[], query: string): Client[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return clients;
  }

  return clients.filter((client) => {
    const searchableFields = [
      client.name,
      client.industry,
      client.primaryContactName,
      client.contactEmail,
      client.status,
      ...client.tags,
    ];
    return searchableFields.some((field) =>
      field.toLowerCase().includes(normalized),
    );
  });
}

export function groupClientsByStatus(
  clients: Client[],
): Record<ClientStatus, Client[]> {
  const grouped: Record<ClientStatus, Client[]> = {
    Active: [],
    Onboarding: [],
    Archived: [],
  };

  for (const client of clients) {
    grouped[client.status].push(client);
  }

  for (const status of CLIENT_STATUS_ORDER) {
    grouped[status].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    );
  }

  return grouped;
}

export function filterDocuments(
  documents: ClientDocument[],
  query: string,
): ClientDocument[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return documents;
  }

  return documents.filter((doc) => {
    const plainBody = doc.content
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .toLowerCase();
    return (
      doc.title.toLowerCase().includes(normalized) ||
      doc.category.toLowerCase().includes(normalized) ||
      doc.status.toLowerCase().includes(normalized) ||
      doc.summary.toLowerCase().includes(normalized) ||
      doc.tags.some((tag) => tag.toLowerCase().includes(normalized)) ||
      plainBody.includes(normalized)
    );
  });
}

export function formatShortDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}
