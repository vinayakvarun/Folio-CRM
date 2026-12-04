import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, FileText, Search, StickyNote, Users, X } from 'lucide-react';
import { dataService } from '../services/dataService';
import type {
  Client,
  ClientDocument,
  ClientNote,
  ClientSearchMatch,
  DocumentSearchMatch,
} from '../types/crm';
import { buildHighlightSegments, searchWorkspace } from '../utils/globalSearch';
import { StatusBadge } from './StatusBadge';

interface CommandPaletteProps {
  clients: Client[];
  documents: ClientDocument[];
  notes: ClientNote[];
  onClose: () => void;
  onSelectClient: (clientId: string, openNotesTab?: boolean) => void;
  onSelectDocument: (clientId: string, documentId: string) => void;
}

type FlatSearchItem =
  | { type: 'client'; data: ClientSearchMatch }
  | { type: 'document'; data: DocumentSearchMatch };

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = buildHighlightSegments(text, query);
  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark
            key={`${index}-${segment.text}`}
            className="rounded-xs bg-[#F5E9D5] px-0.5 font-semibold text-[#A83C20] ring-1 ring-[#C65C3B]/30"
          >
            {segment.text}
          </mark>
        ) : (
          <span key={`${index}-${segment.text}`}>{segment.text}</span>
        ),
      )}
    </>
  );
}

export function CommandPalette({
  clients,
  documents,
  notes,
  onClose,
  onSelectClient,
  onSelectDocument,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteFtsDocuments, setRemoteFtsDocuments] = useState<ClientDocument[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Supplement instant client-side matching with PostgreSQL GIN tsvector FTS when backed by Supabase
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || !dataService.searchDocumentsFullText) {
      setRemoteFtsDocuments([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void dataService
        .searchDocumentsFullText?.(trimmed)
        .then((matches) => {
          if (!cancelled) {
            setRemoteFtsDocuments(matches);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setRemoteFtsDocuments([]);
          }
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const mergedDocuments = useMemo(() => {
    if (remoteFtsDocuments.length === 0) return documents;
    const byId = new Map<string, ClientDocument>();
    for (const doc of documents) {
      byId.set(doc.id, doc);
    }
    for (const doc of remoteFtsDocuments) {
      byId.set(doc.id, doc);
    }
    return Array.from(byId.values());
  }, [documents, remoteFtsDocuments]);

  const results = useMemo(
    () => searchWorkspace({ query, clients, documents: mergedDocuments, notes }),
    [query, clients, mergedDocuments, notes],
  );

  const flatItems = useMemo<FlatSearchItem[]>(() => {
    const items: FlatSearchItem[] = [];
    for (const item of results.clients) {
      items.push({ type: 'client', data: item });
    }
    for (const item of results.documents) {
      items.push({ type: 'document', data: item });
    }
    return items;
  }, [results]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    const activeButton = itemRefs.current[activeIndex];
    if (activeButton && typeof activeButton.scrollIntoView === 'function') {
      activeButton.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const selectItem = (item: FlatSearchItem) => {
    if (item.type === 'client') {
      onSelectClient(item.data.clientId, item.data.kind === 'client-note');
    } else {
      onSelectDocument(item.data.clientId, item.data.documentId);
    }
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }

    if (flatItems.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = flatItems[activeIndex];
      if (target) {
        selectItem(target);
      }
    }
  };

  const clientOffset = 0;
  const documentOffset = results.clients.length;
  const isWorkspaceEmpty =
    clients.length === 0 && documents.length === 0 && notes.length === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
      onKeyDown={handleKeyDown}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#1F241D]/50 px-4 pt-[12vh]"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-md border border-[#343C2C]/35 bg-white text-[#1F241D]">
        {/* Search Input Row */}
        <div className="flex items-center gap-3 border-b border-[#E2E0D6] px-4 py-3">
          <Search
            className="h-4 w-4 shrink-0 text-[#5D6B42]"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search clients, client notes, document titles, body text, or tags..."
            aria-label="Search workspace"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-results"
            className="w-full bg-transparent text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#565E50] hover:bg-[#FAF9F5] hover:text-[#1F241D] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global search"
            className="rounded border border-[#E2E0D6] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[11px] text-[#565E50] hover:border-[#343C2C] hover:text-[#1F241D] cursor-pointer"
          >
            Esc
          </button>
        </div>

        {/* Results Panel */}
        <div
          id="command-palette-results"
          role="listbox"
          aria-label="Search results"
          className="workspace-scroll max-h-[58vh] overflow-y-auto"
        >
          {query.trim() === '' ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-[#1F241D]">
                {isWorkspaceEmpty
                  ? 'Your workspace is currently empty'
                  : 'Search across your entire workspace'}
              </p>
              <p className="mt-1 text-xs text-[#565E50]">
                {isWorkspaceEmpty
                  ? 'Add clients, notes, or documents first to search them here.'
                  : 'Matches client profiles, timestamped client notes, document titles, full document content, and tags.'}
              </p>
            </div>
          ) : results.totalCount === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-[#1F241D]">
                No matches for &ldquo;{query.trim()}&rdquo;
              </p>
              <p className="mt-1 text-xs text-[#565E50]">
                Try a different keyword, client name, or tag.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E0D6]">
              {/* Clients Group */}
              {results.clients.length > 0 && (
                <div className="py-2" data-testid="search-group-clients">
                  <div className="flex items-center justify-between px-4 py-1.5">
                    <span className="text-xs font-semibold text-[#343C2C]">
                      Clients
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#6E7667]">
                      {results.clients.length}
                    </span>
                  </div>
                  <ul>
                    {results.clients.map((item, idx) => {
                      const flatIdx = clientOffset + idx;
                      const isActive = flatIdx === activeIndex;
                      return (
                        <li key={item.id}>
                          <button
                            ref={(el) => {
                              itemRefs.current[flatIdx] = el;
                            }}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() =>
                              selectItem({ type: 'client', data: item })
                            }
                            className={`flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left transition-colors duration-100 cursor-pointer ${
                              isActive ? 'bg-[#F5E9D5]/80' : 'hover:bg-[#FAF9F5]'
                            }`}
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              {item.kind === 'client-note' ? (
                                <StickyNote
                                  className="mt-0.5 h-4 w-4 shrink-0 text-[#C65C3B]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Users
                                  className="mt-0.5 h-4 w-4 shrink-0 text-[#5D6B42]"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-sm font-medium text-[#1F241D]">
                                    <HighlightedText
                                      text={item.clientName}
                                      query={query}
                                    />
                                  </span>
                                  <span className="text-xs text-[#6E7667]">
                                    {item.matchField}
                                  </span>
                                </div>
                                {item.snippet && (
                                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#565E50]">
                                    <HighlightedText
                                      text={item.snippet}
                                      query={query}
                                    />
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 pt-0.5">
                              <StatusBadge status={item.clientStatus} />
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Documents Group */}
              {results.documents.length > 0 && (
                <div className="py-2" data-testid="search-group-documents">
                  <div className="flex items-center justify-between px-4 py-1.5">
                    <span className="text-xs font-semibold text-[#343C2C]">
                      Documents
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#6E7667]">
                      {results.documents.length}
                    </span>
                  </div>
                  <ul>
                    {results.documents.map((item, idx) => {
                      const flatIdx = documentOffset + idx;
                      const isActive = flatIdx === activeIndex;
                      return (
                        <li key={item.id}>
                          <button
                            ref={(el) => {
                              itemRefs.current[flatIdx] = el;
                            }}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            onMouseEnter={() => setActiveIndex(flatIdx)}
                            onClick={() =>
                              selectItem({ type: 'document', data: item })
                            }
                            className={`flex w-full items-start justify-between gap-3 px-4 py-2.5 text-left transition-colors duration-100 cursor-pointer ${
                              isActive ? 'bg-[#F5E9D5]/80' : 'hover:bg-[#FAF9F5]'
                            }`}
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <FileText
                                className="mt-0.5 h-4 w-4 shrink-0 text-[#C65C3B]"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="truncate text-sm font-medium text-[#1F241D]">
                                    <HighlightedText
                                      text={item.title}
                                      query={query}
                                    />
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="text-[#8D985D]"
                                  >
                                    ·
                                  </span>
                                  <span className="truncate text-xs font-medium text-[#5D6B42]">
                                    {item.clientName}
                                  </span>
                                </div>
                                {item.snippet && (
                                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-[#565E50]">
                                    <HighlightedText
                                      text={item.snippet}
                                      query={query}
                                    />
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 pt-0.5">
                              <span className="hidden text-xs text-[#6E7667] sm:inline">
                                {item.category}
                              </span>
                              <StatusBadge status={item.status} />
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Minimal Keyboard Hint Footer */}
        <div className="flex items-center justify-between border-t border-[#E2E0D6] bg-[#FAF9F5] px-4 py-2 text-[11px] text-[#565E50]">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[#D5D2C6] bg-white px-1 font-mono text-[10px] text-[#343C2C]">
                ↑
              </kbd>
              <kbd className="rounded border border-[#D5D2C6] bg-white px-1 font-mono text-[10px] text-[#343C2C]">
                ↓
              </kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="inline-flex items-center rounded border border-[#D5D2C6] bg-white px-1 font-mono text-[10px] text-[#343C2C]">
                <CornerDownLeft className="h-2.5 w-2.5" aria-hidden="true" />
              </kbd>
              <span>Open</span>
            </span>
          </div>
          {query.trim() !== '' && (
            <span className="font-mono tabular-nums text-[#565E50]">
              {results.totalCount === 1
                ? '1 result'
                : `${results.totalCount} results`}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
