import type { ClientDocument, DocumentCategory } from '../types/crm';
import { DOCUMENT_CATEGORIES } from './crmHelpers';

export interface DocumentOrganizationPrefs {
  pinnedIds: string[];
  favoriteIds: string[];
}

export type DocumentSectionKind = 'pinned' | 'favorites' | 'category';

export interface DocumentSection {
  id: string;
  kind: DocumentSectionKind;
  title: string;
  category?: DocumentCategory;
  documents: ClientDocument[];
}

export type DocumentViewFilter = 'all' | 'pinned' | 'favorites';

const DOC_PREFS_STORAGE_PREFIX = 'folio_doc_prefs_v1:';
const MAX_STORED_IDS = 500;

export function getDefaultDocumentPrefs(): DocumentOrganizationPrefs {
  return {
    pinnedIds: [],
    favoriteIds: [],
  };
}

function sanitizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_STORED_IDS) break;
  }

  return cleaned;
}

export function sanitizeDocumentPrefs(raw: unknown): DocumentOrganizationPrefs {
  if (!raw || typeof raw !== 'object') {
    return getDefaultDocumentPrefs();
  }
  const candidate = raw as Partial<DocumentOrganizationPrefs>;
  return {
    pinnedIds: sanitizeIdList(candidate.pinnedIds),
    favoriteIds: sanitizeIdList(candidate.favoriteIds),
  };
}

export function togglePinnedDocument(
  prefs: DocumentOrganizationPrefs,
  documentId: string,
): DocumentOrganizationPrefs {
  const exists = prefs.pinnedIds.includes(documentId);
  return {
    ...prefs,
    pinnedIds: exists
      ? prefs.pinnedIds.filter((id) => id !== documentId)
      : [documentId, ...prefs.pinnedIds].slice(0, MAX_STORED_IDS),
  };
}

export function toggleFavoriteDocument(
  prefs: DocumentOrganizationPrefs,
  documentId: string,
): DocumentOrganizationPrefs {
  const exists = prefs.favoriteIds.includes(documentId);
  return {
    ...prefs,
    favoriteIds: exists
      ? prefs.favoriteIds.filter((id) => id !== documentId)
      : [documentId, ...prefs.favoriteIds].slice(0, MAX_STORED_IDS),
  };
}

export function removeDocumentFromPrefs(
  prefs: DocumentOrganizationPrefs,
  documentId: string,
): DocumentOrganizationPrefs {
  if (
    !prefs.pinnedIds.includes(documentId) &&
    !prefs.favoriteIds.includes(documentId)
  ) {
    return prefs;
  }
  return {
    pinnedIds: prefs.pinnedIds.filter((id) => id !== documentId),
    favoriteIds: prefs.favoriteIds.filter((id) => id !== documentId),
  };
}

export function loadMemberDocumentPrefs(
  userId: string | null | undefined,
  storage: Storage | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): DocumentOrganizationPrefs {
  if (!userId || !storage) return getDefaultDocumentPrefs();
  try {
    const raw = storage.getItem(`${DOC_PREFS_STORAGE_PREFIX}${userId}`);
    if (!raw) return getDefaultDocumentPrefs();
    return sanitizeDocumentPrefs(JSON.parse(raw));
  } catch {
    return getDefaultDocumentPrefs();
  }
}

export function saveMemberDocumentPrefs(
  userId: string | null | undefined,
  prefs: DocumentOrganizationPrefs,
  storage: Storage | null = typeof window !== 'undefined'
    ? window.localStorage
    : null,
): DocumentOrganizationPrefs {
  const sanitized = sanitizeDocumentPrefs(prefs);
  if (!userId || !storage) return sanitized;
  try {
    storage.setItem(
      `${DOC_PREFS_STORAGE_PREFIX}${userId}`,
      JSON.stringify(sanitized),
    );
  } catch {
    // Ignore quota/storage errors
  }
  return sanitized;
}

/**
 * Organizes a client's visible documents into distinct visual fields:
 * - In 'all' mode: Pinned (top), Favorites (non-pinned favorites), then one
 *   field per assigned document category in canonical order.
 * - In 'pinned' mode: only Pinned documents.
 * - In 'favorites' mode: all Favorited documents (including ones also pinned).
 */
export function groupDocumentsIntoSections(
  documents: ClientDocument[],
  prefs: DocumentOrganizationPrefs,
  filter: DocumentViewFilter = 'all',
): DocumentSection[] {
  const pinnedSet = new Set(prefs.pinnedIds);
  const favoriteSet = new Set(prefs.favoriteIds);

  if (filter === 'pinned') {
    const pinnedDocs = documents.filter((doc) => pinnedSet.has(doc.id));
    if (pinnedDocs.length === 0) return [];
    return [
      {
        id: 'section-pinned',
        kind: 'pinned',
        title: 'Pinned',
        documents: pinnedDocs,
      },
    ];
  }

  if (filter === 'favorites') {
    const favoriteDocs = documents.filter((doc) => favoriteSet.has(doc.id));
    if (favoriteDocs.length === 0) return [];
    return [
      {
        id: 'section-favorites',
        kind: 'favorites',
        title: 'Favorites',
        documents: favoriteDocs,
      },
    ];
  }

  const sections: DocumentSection[] = [];
  const pinnedDocs: ClientDocument[] = [];
  const favoriteOnlyDocs: ClientDocument[] = [];
  const byCategory = new Map<DocumentCategory, ClientDocument[]>();

  for (const cat of DOCUMENT_CATEGORIES) {
    byCategory.set(cat, []);
  }

  for (const doc of documents) {
    if (pinnedSet.has(doc.id)) {
      pinnedDocs.push(doc);
    } else if (favoriteSet.has(doc.id)) {
      favoriteOnlyDocs.push(doc);
    } else {
      const bucket = byCategory.get(doc.category);
      if (bucket) {
        bucket.push(doc);
      } else {
        byCategory.get('General')?.push(doc);
      }
    }
  }

  if (pinnedDocs.length > 0) {
    sections.push({
      id: 'section-pinned',
      kind: 'pinned',
      title: 'Pinned',
      documents: pinnedDocs,
    });
  }

  if (favoriteOnlyDocs.length > 0) {
    sections.push({
      id: 'section-favorites',
      kind: 'favorites',
      title: 'Favorites',
      documents: favoriteOnlyDocs,
    });
  }

  for (const category of DOCUMENT_CATEGORIES) {
    const bucket = byCategory.get(category) ?? [];
    if (bucket.length > 0) {
      sections.push({
        id: `section-category-${category.toLowerCase().replace(/\s+/g, '-')}`,
        kind: 'category',
        title: category,
        category,
        documents: bucket,
      });
    }
  }

  return sections;
}

export function countPinnedAndFavoritesForClient(
  documents: ClientDocument[],
  prefs: DocumentOrganizationPrefs,
): { pinnedCount: number; favoriteCount: number } {
  const pinnedSet = new Set(prefs.pinnedIds);
  const favoriteSet = new Set(prefs.favoriteIds);
  let pinnedCount = 0;
  let favoriteCount = 0;

  for (const doc of documents) {
    if (pinnedSet.has(doc.id)) pinnedCount += 1;
    if (favoriteSet.has(doc.id)) favoriteCount += 1;
  }

  return { pinnedCount, favoriteCount };
}
