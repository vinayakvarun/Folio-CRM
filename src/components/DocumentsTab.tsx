import { useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { ClientDocument } from '../types/crm';
import { filterDocuments, formatShortDate } from '../utils/crmHelpers';
import { shouldOpenDocumentFromRowClick } from '../utils/editorHighlight';
import { DeleteDocumentModal } from './DeleteDocumentModal';
import { StatusBadge } from './StatusBadge';

interface DocumentsTabProps {
  clientName: string;
  documents: ClientDocument[];
  loading: boolean;
  onNewDocument: () => void;
  onOpenDocument: (documentId: string) => void;
  onDeleteDocument: (documentId: string) => Promise<void>;
}

export function DocumentsTab({
  clientName,
  documents,
  loading,
  onNewDocument,
  onOpenDocument,
  onDeleteDocument,
}: DocumentsTabProps) {
  const [query, setQuery] = useState('');
  const [pendingDeleteDoc, setPendingDeleteDoc] =
    useState<ClientDocument | null>(null);

  const visibleDocuments = filterDocuments(documents, query);

  return (
    <section
      id="panel-documents"
      role="tabpanel"
      aria-labelledby="tab-documents"
      className="px-6 py-7 sm:px-10"
    >
      <div className="mx-auto max-w-5xl">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {documents.length > 0 ? (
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
          ) : visibleDocuments.length === 0 ? (
            <div className="rounded-md border border-[#E2E0D6] bg-white px-6 py-10">
              <p className="text-sm font-medium text-[#1F241D]">
                No matching documents
              </p>
              <p className="mt-1 text-xs text-[#565E50]">
                Nothing matched &ldquo;{query.trim()}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-3 text-xs font-medium text-[#C65C3B] hover:text-[#343C2C] underline underline-offset-2 cursor-pointer"
              >
                Clear filter
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-[#E2E0D6] bg-white">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E0D6] bg-[#FAF9F5]/80 text-xs font-medium text-[#565E50]">
                    <th scope="col" className="px-4 py-2.5">
                      Title
                    </th>
                    <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                      Category
                    </th>
                    <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-2.5 whitespace-nowrap">
                      Updated
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-2.5 text-right whitespace-nowrap"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D6] text-sm">
                  {visibleDocuments.map((doc) => (
                    <tr
                      key={doc.id}
                      data-testid={`document-row-${doc.id}`}
                      onClick={(event) => {
                        const target = event.target as HTMLElement | null;
                        const clickedInteractiveChild = Boolean(
                          target?.closest('button, a, input, select, textarea'),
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
                      className="group cursor-pointer hover:bg-[#F5E9D5]/55 transition-colors duration-150"
                    >
                      <td className="px-4 py-3 align-top">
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
                      <td className="px-4 py-3 align-top text-xs text-[#565E50] whitespace-nowrap">
                        {doc.category}
                      </td>
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <StatusBadge status={doc.status} />
                      </td>
                      <td className="px-4 py-3 align-top font-mono text-xs tabular-nums text-[#565E50] whitespace-nowrap">
                        {formatShortDate(doc.updatedAt)}
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onOpenDocument(doc.id);
                            }}
                            aria-label={`Open document ${doc.title}`}
                            className="font-medium text-[#5D6B42] hover:text-[#343C2C] cursor-pointer"
                          >
                            Open
                          </button>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setPendingDeleteDoc(doc);
                            }}
                            aria-label={`Delete document ${doc.title}`}
                            className="font-medium text-[#8E3B21] hover:text-[#C65C3B] cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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
