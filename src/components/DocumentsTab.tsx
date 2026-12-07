import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Folder,
  MoreVertical,
  Pin,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { ClientDocument, DocumentCategory } from '../types/crm';
import {
  DOCUMENT_CATEGORIES,
  filterDocuments,
  formatShortDate,
} from '../utils/crmHelpers';
import {
  countPinnedAndFavoritesForClient,
  groupDocumentsIntoSections,
  type DocumentSection,
  type DocumentViewFilter,
} from '../utils/documentOrganization';
import { shouldOpenDocumentFromRowClick } from '../utils/editorHighlight';
import { DeleteDocumentModal } from './DeleteDocumentModal';
import { StatusBadge } from './StatusBadge';

interface DocumentsTabProps {
  clientName: string;
  documents: ClientDocument[];
  loading: boolean;
  pinnedIds: string[];
  favoriteIds: string[];
  onNewDocument: () => void;
  onOpenDocument: (documentId: string) => void;
  onChangeDocumentCategory: (
    doc: ClientDocument,
    category: DocumentCategory,
  ) => Promise<void>;
  onTogglePinDocument: (documentId: string) => void;
  onToggleFavoriteDocument: (documentId: string) => void;
  onDeleteDocument: (documentId: string) => Promise<void>;
}

export function DocumentsTab({
  clientName,
  documents,
  loading,
  pinnedIds,
  favoriteIds,
  onNewDocument,
  onOpenDocument,
  onChangeDocumentCategory,
  onTogglePinDocument,
  onToggleFavoriteDocument,
  onDeleteDocument,
}: DocumentsTabProps) {
  const [query, setQuery] = useState('');
  const [viewFilter, setViewFilter] = useState<DocumentViewFilter>('all');
  const [openMenuDocId, setOpenMenuDocId] = useState<string | null>(null);
  const [openMenuUpward, setOpenMenuUpward] = useState(false);
  const [updatingDocId, setUpdatingDocId] = useState<string | null>(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] =
    useState<ClientDocument | null>(null);

  const openMenuContainerRef = useRef<HTMLDivElement | null>(null);

  const prefs = useMemo(
    () => ({ pinnedIds, favoriteIds }),
    [pinnedIds, favoriteIds],
  );
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const { pinnedCount, favoriteCount } = useMemo(
    () => countPinnedAndFavoritesForClient(documents, prefs),
    [documents, prefs],
  );

  // Reset quick filter back to 'all' if the active filtered bucket becomes empty
  useEffect(() => {
    if (viewFilter === 'pinned' && pinnedCount === 0) {
      setViewFilter('all');
    } else if (viewFilter === 'favorites' && favoriteCount === 0) {
      setViewFilter('all');
    }
  }, [viewFilter, pinnedCount, favoriteCount]);

  // Close 3-dots menu on outside click or Escape
  useEffect(() => {
    if (!openMenuDocId) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        openMenuContainerRef.current &&
        !openMenuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuDocId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpenMenuDocId(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuDocId]);

  const visibleDocuments = useMemo(
    () => filterDocuments(documents, query),
    [documents, query],
  );

  const sections = useMemo(
    () => groupDocumentsIntoSections(visibleDocuments, prefs, viewFilter),
    [visibleDocuments, prefs, viewFilter],
  );

  const handleSelectCategory = async (
    doc: ClientDocument,
    nextCategory: DocumentCategory,
  ) => {
    setOpenMenuDocId(null);
    if (doc.category === nextCategory) return;
    setUpdatingDocId(doc.id);
    try {
      await onChangeDocumentCategory(doc, nextCategory);
    } finally {
      setUpdatingDocId(null);
    }
  };

  const renderSectionIcon = (section: DocumentSection) => {
    if (section.kind === 'pinned') {
      return (
        <Pin
          className="h-3.5 w-3.5 shrink-0 text-[#C65C3B]"
          aria-hidden="true"
        />
      );
    }
    if (section.kind === 'favorites') {
      return (
        <Star
          className="h-3.5 w-3.5 shrink-0 fill-[#D97706] text-[#D97706]"
          aria-hidden="true"
        />
      );
    }
    return (
      <Folder
        className="h-3.5 w-3.5 shrink-0 text-[#5D6B42]"
        aria-hidden="true"
      />
    );
  };

  const getSectionHeaderClass = (section: DocumentSection) => {
    if (section.kind === 'pinned') {
      return 'border-b border-[#E6D6BC] bg-[#F5E9D5]/60';
    }
    if (section.kind === 'favorites') {
      return 'border-b border-[#EFE3B8] bg-[#FEF9E7]/85';
    }
    return 'border-b border-[#E2E0D6] bg-[#FAF9F5]';
  };

  return (
    <section
      id="panel-documents"
      role="tabpanel"
      aria-labelledby="tab-documents"
      className="px-6 pt-7 pb-24 sm:px-10"
    >
      <div className="mx-auto max-w-5xl">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {documents.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
              <div className="relative w-full max-w-xs">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A8272]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter documents..."
                  aria-label="Filter documents"
                  className="w-full rounded border border-[#D5D2C6] bg-white py-1.5 pl-8 pr-7 text-xs text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear document filter"
                    className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[#565E50] hover:text-[#1F241D] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {(pinnedCount > 0 || favoriteCount > 0) && (
                <div
                  role="group"
                  aria-label="Document view filter"
                  className="inline-flex items-center rounded border border-[#D5D2C6] bg-white p-0.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setViewFilter('all')}
                    aria-pressed={viewFilter === 'all'}
                    className={`rounded-xs px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer ${
                      viewFilter === 'all'
                        ? 'bg-[#343C2C] text-[#FAF9F5]'
                        : 'text-[#565E50] hover:text-[#1F241D]'
                    }`}
                  >
                    All
                  </button>
                  {pinnedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewFilter('pinned')}
                      aria-pressed={viewFilter === 'pinned'}
                      className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer ${
                        viewFilter === 'pinned'
                          ? 'bg-[#343C2C] text-[#FAF9F5]'
                          : 'text-[#565E50] hover:text-[#1F241D]'
                      }`}
                    >
                      <Pin className="h-3 w-3" aria-hidden="true" />
                      <span>Pinned</span>
                      <span className="font-mono text-[10px] tabular-nums opacity-80">
                        {pinnedCount}
                      </span>
                    </button>
                  )}
                  {favoriteCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewFilter('favorites')}
                      aria-pressed={viewFilter === 'favorites'}
                      className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-1 font-medium transition-colors duration-150 cursor-pointer ${
                        viewFilter === 'favorites'
                          ? 'bg-[#343C2C] text-[#FAF9F5]'
                          : 'text-[#565E50] hover:text-[#1F241D]'
                      }`}
                    >
                      <Star className="h-3 w-3" aria-hidden="true" />
                      <span>Favorites</span>
                      <span className="font-mono text-[10px] tabular-nums opacity-80">
                        {favoriteCount}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <h2 className="text-sm font-semibold text-[#343C2C]">
              Document Directory
            </h2>
          )}

          <button
            type="button"
            onClick={onNewDocument}
            className="inline-flex items-center gap-1.5 rounded bg-[#C65C3B] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>New Document</span>
          </button>
        </div>

        {/* Content */}
        <div className="mt-5">
          {loading ? (
            <div
              aria-live="polite"
              className="rounded-md border border-[#E2E0D6] bg-white px-6 py-10 text-sm text-[#565E50]"
            >
              Loading documents...
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-md border border-[#E2E0D6] bg-white px-6 py-12 sm:px-10">
              <h3 className="text-base font-semibold text-[#1F241D]">
                No documents for {clientName} yet
              </h3>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[#565E50]">
                Start a new document to write proposals, briefs, SOPs, or
                meeting records with rich formatting, checklists, code blocks,
                and embedded images.
              </p>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={onNewDocument}
                  className="inline-flex items-center gap-1.5 rounded border border-[#5D6B42] bg-[#5D6B42] px-4 py-2 text-xs font-medium text-white hover:bg-[#343C2C] hover:border-[#343C2C] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Create First Document</span>
                </button>
              </div>
            </div>
          ) : sections.length === 0 ? (
            <div className="rounded-md border border-[#E2E0D6] bg-white px-6 py-10">
              <p className="text-sm font-medium text-[#1F241D]">
                No matching documents
              </p>
              <p className="mt-1 text-xs text-[#565E50]">
                {query.trim()
                  ? `Nothing matched "${query.trim()}".`
                  : 'No documents in this filter.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setViewFilter('all');
                }}
                className="mt-3 text-xs font-medium text-[#C65C3B] hover:text-[#343C2C] underline underline-offset-2 cursor-pointer"
              >
                Show all documents
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {sections.map((section) => (
                <div
                  key={section.id}
                  data-testid={section.id}
                  className="rounded-md border border-[#E2E0D6] bg-white"
                >
                  {/* Distinct Field Header */}
                  <div
                    className={`flex items-center justify-between gap-2 rounded-t-md px-4 py-2.5 ${getSectionHeaderClass(section)}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {renderSectionIcon(section)}
                      <h3 className="text-xs font-semibold tracking-tight text-[#1F241D]">
                        {section.title}
                      </h3>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[#565E50]">
                      {section.documents.length}{' '}
                      {section.documents.length === 1 ? 'doc' : 'docs'}
                    </span>
                  </div>

                  {/* Documents Table inside this Field */}
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#E2E0D6] bg-white text-[11px] font-medium text-[#6E7667]">
                        <th scope="col" className="px-4 py-2">
                          Title
                        </th>
                        {section.kind !== 'category' && (
                          <th
                            scope="col"
                            className="hidden w-32 px-4 py-2 whitespace-nowrap sm:table-cell"
                          >
                            Category
                          </th>
                        )}
                        <th
                          scope="col"
                          className="w-28 px-4 py-2 whitespace-nowrap"
                        >
                          Status
                        </th>
                        <th
                          scope="col"
                          className="hidden w-32 px-4 py-2 whitespace-nowrap sm:table-cell"
                        >
                          Updated
                        </th>
                        <th
                          scope="col"
                          className="w-12 px-3 py-2 text-right whitespace-nowrap"
                        >
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D6] text-sm">
                      {section.documents.map((doc) => {
                        const isPinned = pinnedSet.has(doc.id);
                        const isFavorite = favoriteSet.has(doc.id);
                        const isMenuOpen = openMenuDocId === doc.id;
                        const isUpdating = updatingDocId === doc.id;

                        return (
                          <tr
                            key={doc.id}
                            data-testid={`document-row-${doc.id}`}
                            onClick={(event) => {
                              const target = event.target as HTMLElement | null;
                              const clickedInteractiveChild = Boolean(
                                target?.closest(
                                  'button, a, input, select, textarea, [role="menu"]',
                                ),
                              );
                              const selectedText =
                                window.getSelection?.()?.toString() ?? '';
                              if (
                                shouldOpenDocumentFromRowClick({
                                  clickedInteractiveChild,
                                  selectedText,
                                })
                              ) {
                                onOpenDocument(doc.id);
                              }
                            }}
                            className={`group cursor-pointer transition-colors duration-150 ${
                              isMenuOpen
                                ? 'bg-[#F5E9D5]/45'
                                : 'hover:bg-[#F5E9D5]/55'
                            } ${isUpdating ? 'opacity-65' : ''}`}
                          >
                            <td className="px-4 py-3 align-top">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    onOpenDocument(doc.id);
                                  }}
                                  className="text-left font-medium text-[#1F241D] group-hover:text-[#C65C3B] hover:text-[#C65C3B] transition-colors duration-150 cursor-pointer"
                                >
                                  {doc.title}
                                </button>
                                {isPinned && (
                                  <span
                                    title="Pinned"
                                    aria-label="Pinned document"
                                    className="inline-flex items-center text-[#C65C3B]"
                                  >
                                    <Pin
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                  </span>
                                )}
                                {isFavorite && (
                                  <span
                                    title="Favorite"
                                    aria-label="Favorite document"
                                    className="inline-flex items-center text-[#D97706]"
                                  >
                                    <Star
                                      className="h-3 w-3 fill-[#D97706]"
                                      aria-hidden="true"
                                    />
                                  </span>
                                )}
                              </div>
                              {doc.summary && (
                                <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-[#565E50]">
                                  {doc.summary}
                                </p>
                              )}
                              {doc.tags.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {doc.tags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="inline-flex items-center rounded-sm border border-[#E6D6BC] bg-[#F5E9D5] px-1.5 py-0.5 text-[11px] font-medium text-[#343C2C]"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>

                            {section.kind !== 'category' && (
                              <td className="hidden px-4 py-3 align-top text-xs text-[#565E50] whitespace-nowrap sm:table-cell">
                                {doc.category}
                              </td>
                            )}

                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <StatusBadge status={doc.status} />
                            </td>

                            <td className="hidden px-4 py-3 align-top font-mono text-xs tabular-nums text-[#565E50] whitespace-nowrap sm:table-cell">
                              {formatShortDate(doc.updatedAt)}
                            </td>

                            <td className="px-3 py-2.5 align-top text-right whitespace-nowrap">
                              <div
                                ref={isMenuOpen ? openMenuContainerRef : null}
                                className="relative inline-block text-left"
                              >
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    if (openMenuDocId === doc.id) {
                                      setOpenMenuDocId(null);
                                      return;
                                    }
                                    const rect =
                                      event.currentTarget.getBoundingClientRect();
                                    const spaceBelow =
                                      window.innerHeight - rect.bottom;
                                    setOpenMenuUpward(
                                      spaceBelow < 260 && rect.top > spaceBelow,
                                    );
                                    setOpenMenuDocId(doc.id);
                                  }}
                                  aria-haspopup="menu"
                                  aria-expanded={isMenuOpen}
                                  aria-label={`Document actions for ${doc.title}`}
                                  title="Categorize, pin, favorite, or delete"
                                  className={`flex h-7 w-7 items-center justify-center rounded border transition-colors duration-150 cursor-pointer ${
                                    isMenuOpen
                                      ? 'border-[#343C2C] bg-[#343C2C] text-[#FAF9F5]'
                                      : 'border-transparent text-[#565E50] hover:border-[#D5D2C6] hover:bg-white hover:text-[#1F241D]'
                                  }`}
                                >
                                  <MoreVertical
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    aria-label={`Actions for ${doc.title}`}
                                    onClick={(event) => event.stopPropagation()}
                                    className={`absolute right-0 z-30 w-60 rounded-md border border-[#D5D2C6] bg-white py-1 shadow-md ${
                                      openMenuUpward
                                        ? 'bottom-full mb-1'
                                        : 'top-full mt-1'
                                    }`}
                                  >
                                    {/* Pin & Favorite toggles */}
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        onTogglePinDocument(doc.id);
                                        setOpenMenuDocId(null);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs font-medium text-[#1F241D] hover:bg-[#F5E9D5] transition-colors duration-150 cursor-pointer"
                                    >
                                      <Pin
                                        className={`h-3.5 w-3.5 shrink-0 ${
                                          isPinned
                                            ? 'text-[#C65C3B]'
                                            : 'text-[#5D6B42]'
                                        }`}
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {isPinned ? 'Unpin' : 'Pin to top'}
                                      </span>
                                    </button>

                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        onToggleFavoriteDocument(doc.id);
                                        setOpenMenuDocId(null);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs font-medium text-[#1F241D] hover:bg-[#F5E9D5] transition-colors duration-150 cursor-pointer"
                                    >
                                      <Star
                                        className={`h-3.5 w-3.5 shrink-0 ${
                                          isFavorite
                                            ? 'fill-[#D97706] text-[#D97706]'
                                            : 'text-[#5D6B42]'
                                        }`}
                                        aria-hidden="true"
                                      />
                                      <span>
                                        {isFavorite
                                          ? 'Remove Favorite'
                                          : 'Add to Favorites'}
                                      </span>
                                    </button>

                                    {/* Compact 2-column Category Assignment Grid */}
                                    <div className="my-1 border-t border-[#E2E0D6]" />
                                    <div className="px-3 py-1 text-[11px] font-semibold text-[#6E7667]">
                                      Assign Category
                                    </div>

                                    <div className="grid grid-cols-2 gap-0.5 px-1.5 pb-1">
                                      {DOCUMENT_CATEGORIES.map((category) => {
                                        const isSelected =
                                          doc.category === category;
                                        return (
                                          <button
                                            key={category}
                                            type="button"
                                            role="menuitemradio"
                                            aria-checked={isSelected}
                                            onClick={() =>
                                              void handleSelectCategory(
                                                doc,
                                                category,
                                              )
                                            }
                                            className={`flex items-center justify-between gap-1 rounded px-2 py-1.5 text-left text-xs transition-colors duration-150 cursor-pointer ${
                                              isSelected
                                                ? 'bg-[#F5E9D5] font-semibold text-[#1F241D]'
                                                : 'text-[#343C2C] hover:bg-[#F5E9D5]/70'
                                            }`}
                                          >
                                            <span className="truncate">
                                              {category}
                                            </span>
                                            {isSelected && (
                                              <Check
                                                className="h-3 w-3 shrink-0 text-[#C65C3B]"
                                                aria-hidden="true"
                                              />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {/* Open & Delete Actions */}
                                    <div className="my-1 border-t border-[#E2E0D6]" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuDocId(null);
                                        onOpenDocument(doc.id);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs font-medium text-[#343C2C] hover:bg-[#F5E9D5] transition-colors duration-150 cursor-pointer"
                                    >
                                      <FileText
                                        className="h-3.5 w-3.5 shrink-0 text-[#5D6B42]"
                                        aria-hidden="true"
                                      />
                                      <span>Open Document</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuDocId(null);
                                        setPendingDeleteDoc(doc);
                                      }}
                                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs font-medium text-[#8E3B21] hover:bg-[#F5E9D5] transition-colors duration-150 cursor-pointer"
                                    >
                                      <Trash2
                                        className="h-3.5 w-3.5 shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {pendingDeleteDoc && (
        <DeleteDocumentModal
          documentTitle={pendingDeleteDoc.title}
          onClose={() => setPendingDeleteDoc(null)}
          onConfirm={() => onDeleteDocument(pendingDeleteDoc.id)}
        />
      )}
    </section>
  );
}
