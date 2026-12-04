import type {
  Client,
  ClientDocument,
  ClientNote,
  ClientSearchMatch,
  DocumentSearchMatch,
  GlobalSearchResults,
  HighlightSegment,
} from '../types/crm';

/**
 * Converts TipTap HTML content into clean, normalized plain text for
 * keyword indexing and snippet extraction.
 */
export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote|pre|tr|hr)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a text string into alternating matched and unmatched segments
 * for safe React highlighting without raw HTML injection.
 */
export function buildHighlightSegments(
  text: string,
  query: string,
): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return text ? [{ text, match: false }] : [];
  }

  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      match: part.toLowerCase() === trimmed.toLowerCase(),
    }));
}

/**
 * Extracts a concise contextual snippet centered around the first keyword match.
 */
export function extractMatchSnippet(
  text: string,
  query: string,
  maxLength = 128,
): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const trimmedQuery = query.trim().toLowerCase();
  if (!trimmedQuery || clean.length <= maxLength) {
    return clean;
  }

  const matchIndex = clean.toLowerCase().indexOf(trimmedQuery);
  if (matchIndex === -1) {
    return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
  }

  const halfWindow = Math.floor((maxLength - trimmedQuery.length) / 2);
  const start = Math.max(0, matchIndex - halfWindow);
  const end = Math.min(clean.length, start + maxLength);
  const adjustedStart = Math.max(0, end - maxLength);

  const prefix = adjustedStart > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(adjustedStart, end).trim()}${suffix}`;
}

export interface SearchWorkspaceParams {
  query: string;
  clients: Client[];
  documents: ClientDocument[];
  notes: ClientNote[];
}

/**
 * Real-time global keyword search across all clients, client notes,
 * document titles, document body text, and tags, grouped into
 * "Clients" and "Documents".
 */
export function searchWorkspace({
  query,
  clients,
  documents,
  notes,
}: SearchWorkspaceParams): GlobalSearchResults {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return { clients: [], documents: [], totalCount: 0 };
  }

  const clientMap = new Map<string, Client>();
  for (const client of clients) {
    clientMap.set(client.id, client);
  }

  const clientMatches: ClientSearchMatch[] = [];
  const matchedClientIds = new Set<string>();

  // 1. Direct client profile matches
  for (const client of clients) {
    let matchField: string | null = null;
    let snippetSource = '';

    if (client.name.toLowerCase().includes(normalized)) {
      matchField = 'Client Name';
      snippetSource = [client.industry, client.primaryContactName, client.contactEmail]
        .filter(Boolean)
        .join(' · ') || client.status;
    } else if (client.tags.some((t) => t.toLowerCase().includes(normalized))) {
      matchField = 'Tag';
      snippetSource = `Tags: ${client.tags.join(', ')}`;
    } else if (client.industry.toLowerCase().includes(normalized)) {
      matchField = 'Industry';
      snippetSource = client.industry;
    } else if (client.primaryContactName.toLowerCase().includes(normalized)) {
      matchField = 'Contact';
      snippetSource = [client.primaryContactName, client.contactEmail]
        .filter(Boolean)
        .join(' · ');
    } else if (client.contactEmail.toLowerCase().includes(normalized)) {
      matchField = 'Email';
      snippetSource = client.contactEmail;
    }

    if (matchField) {
      matchedClientIds.add(client.id);
      clientMatches.push({
        id: `client:${client.id}`,
        kind: 'client',
        clientId: client.id,
        clientName: client.name,
        clientStatus: client.status,
        matchField,
        snippet: extractMatchSnippet(snippetSource, query),
      });
    }
  }

  // 2. Client note matches (grouped cleanly under Clients, jumping directly to Client Notes tab)
  for (const note of notes) {
    if (!note.body.toLowerCase().includes(normalized)) {
      continue;
    }
    const parentClient = clientMap.get(note.clientId);
    if (!parentClient) continue;

    clientMatches.push({
      id: `note:${note.id}`,
      kind: 'client-note',
      clientId: parentClient.id,
      clientName: parentClient.name,
      clientStatus: parentClient.status,
      noteId: note.id,
      matchField: 'Client Note',
      snippet: extractMatchSnippet(note.body, query),
    });
  }

  // Sort direct client hits ahead of note hits, then alphabetically by client name
  clientMatches.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'client' ? -1 : 1;
    }
    return a.clientName.localeCompare(b.clientName, undefined, {
      sensitivity: 'base',
    });
  });

  // 3. Document matches across title, tags, body text, summary, and category
  const documentMatches: DocumentSearchMatch[] = [];

  for (const doc of documents) {
    const parentClient = clientMap.get(doc.clientId);
    if (!parentClient) continue;

    const plainBody = stripHtmlToText(doc.content);
    let matchField: string | null = null;
    let snippetSource = '';

    if (doc.title.toLowerCase().includes(normalized)) {
      matchField = 'Title';
      snippetSource = plainBody || doc.summary || `${doc.category} · ${doc.status}`;
    } else if (doc.tags.some((t) => t.toLowerCase().includes(normalized))) {
      matchField = 'Tag';
      snippetSource = `Tags: ${doc.tags.join(', ')}`;
    } else if (plainBody.toLowerCase().includes(normalized)) {
      matchField = 'Body';
      snippetSource = plainBody;
    } else if (doc.summary.toLowerCase().includes(normalized)) {
      matchField = 'Summary';
      snippetSource = doc.summary;
    } else if (doc.category.toLowerCase().includes(normalized)) {
      matchField = 'Category';
      snippetSource = plainBody || doc.summary || doc.category;
    }

    if (matchField) {
      documentMatches.push({
        id: `doc:${doc.id}`,
        documentId: doc.id,
        clientId: parentClient.id,
        clientName: parentClient.name,
        title: doc.title,
        category: doc.category,
        status: doc.status,
        matchField,
        snippet: extractMatchSnippet(snippetSource, query),
        updatedAt: doc.updatedAt,
      });
    }
  }

  documentMatches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return {
    clients: clientMatches,
    documents: documentMatches,
    totalCount: clientMatches.length + documentMatches.length,
  };
}
