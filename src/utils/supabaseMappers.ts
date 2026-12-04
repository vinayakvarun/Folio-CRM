import type {
  Client,
  ClientDocument,
  ClientNote,
  ClientStatus,
  DocumentCategory,
  DocumentStatus,
  UserProfile,
  UserRole,
} from '../types/crm';
import { formatTimestamp } from './crmHelpers';

export interface SupabaseProfileRow {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
}

export interface SupabaseNoteEntry {
  id: string;
  body: string;
  authorName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupabaseClientRow {
  id: string;
  name: string;
  status: string;
  industry: string | null;
  contact_name: string | null;
  contact_email: string | null;
  tags: string[] | null;
  notes: unknown;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupabaseDocumentRow {
  id: string;
  client_id: string;
  title: string;
  category: string | null;
  status: string | null;
  summary: string | null;
  content: string | null;
  tags: string[] | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

const VALID_CLIENT_STATUSES = new Set<ClientStatus>([
  'Active',
  'Onboarding',
  'Archived',
]);

const VALID_DOC_CATEGORIES = new Set<DocumentCategory>([
  'Proposal',
  'Brief',
  'Contract',
  'SOP',
  'Meeting Notes',
  'General',
]);

const VALID_DOC_STATUSES = new Set<DocumentStatus>([
  'Draft',
  'In Review',
  'Final',
]);

export function mapProfileRow(row: SupabaseProfileRow): UserProfile {
  const role: UserRole = row.role === 'admin' ? 'admin' : 'member';
  const fallbackName = row.email ? row.email.split('@')[0] : 'Team Member';
  return {
    id: row.id,
    fullName: (row.full_name ?? '').trim() || fallbackName,
    email: row.email,
    role,
  };
}

export function canDeleteClient(role: UserRole | null | undefined): boolean {
  return role === 'admin';
}

export function resolveEditorName(
  updatedBy: string | null | undefined,
  createdBy: string | null | undefined,
  profilesById: ReadonlyMap<string, UserProfile>,
): string | null {
  const targetId = updatedBy ?? createdBy ?? null;
  if (!targetId) return null;
  return profilesById.get(targetId)?.fullName ?? null;
}

export function parseClientNotesJson(
  clientId: string,
  rawNotes: unknown,
): ClientNote[] {
  if (!Array.isArray(rawNotes)) {
    return [];
  }

  const parsed: ClientNote[] = [];
  for (const item of rawNotes) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<SupabaseNoteEntry>;
    if (typeof candidate.id !== 'string' || typeof candidate.body !== 'string') {
      continue;
    }
    const createdAt =
      typeof candidate.createdAt === 'string'
        ? candidate.createdAt
        : new Date().toISOString();
    const updatedAt =
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : createdAt;

    parsed.push({
      id: candidate.id,
      clientId,
      body: candidate.body,
      authorName:
        typeof candidate.authorName === 'string' ? candidate.authorName : null,
      createdAt,
      updatedAt,
    });
  }

  return parsed.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function mapClientRow(
  row: SupabaseClientRow,
  profilesById: ReadonlyMap<string, UserProfile>,
): { client: Client; notes: ClientNote[] } {
  const status: ClientStatus = VALID_CLIENT_STATUSES.has(
    row.status as ClientStatus,
  )
    ? (row.status as ClientStatus)
    : 'Active';

  const client: Client = {
    id: row.id,
    name: row.name,
    status,
    industry: row.industry ?? '',
    primaryContactName: row.contact_name ?? '',
    contactEmail: row.contact_email ?? '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    createdBy: row.created_by,
    updatedBy: row.updated_by ?? row.created_by,
    updatedByName: resolveEditorName(
      row.updated_by,
      row.created_by,
      profilesById,
    ),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  return {
    client,
    notes: parseClientNotesJson(row.id, row.notes),
  };
}

export function mapDocumentRow(
  row: SupabaseDocumentRow,
  profilesById: ReadonlyMap<string, UserProfile>,
): ClientDocument {
  const category: DocumentCategory = VALID_DOC_CATEGORIES.has(
    row.category as DocumentCategory,
  )
    ? (row.category as DocumentCategory)
    : 'General';

  const status: DocumentStatus = VALID_DOC_STATUSES.has(
    row.status as DocumentStatus,
  )
    ? (row.status as DocumentStatus)
    : 'Draft';

  return {
    id: row.id,
    clientId: row.client_id,
    title: row.title,
    category,
    status,
    summary: row.summary ?? '',
    content: row.content ?? '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    createdBy: row.created_by,
    updatedBy: row.updated_by ?? row.created_by,
    updatedByName: resolveEditorName(
      row.updated_by,
      row.created_by,
      profilesById,
    ),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function formatAuditStamp(
  editorName: string | null | undefined,
  updatedAt: string,
): string {
  const formattedTime = formatTimestamp(updatedAt);
  const cleanName = (editorName ?? '').trim();
  if (cleanName) {
    return `Last edited by ${cleanName} • ${formattedTime}`;
  }
  return `Last edited • ${formattedTime}`;
}

export type RealtimeEventType = 'INSERT' | 'UPDATE' | 'DELETE';

export function mergeRealtimeRecord<T extends { id: string }>(
  list: T[],
  eventType: RealtimeEventType,
  record: T | null,
  deletedId?: string,
): T[] {
  if (eventType === 'DELETE') {
    const idToRemove = deletedId ?? record?.id;
    if (!idToRemove) return list;
    return list.filter((item) => item.id !== idToRemove);
  }

  if (!record) return list;

  const existingIndex = list.findIndex((item) => item.id === record.id);
  if (existingIndex === -1) {
    return [record, ...list];
  }

  const next = list.slice();
  next[existingIndex] = record;
  return next;
}

export function sanitizeImageSrc(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/svg+xml,%3Csvg')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'blob:'
    ) {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}
