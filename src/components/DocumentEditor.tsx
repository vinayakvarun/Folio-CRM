import { useCallback, useEffect, useRef, useState } from 'react';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { EditorContent, Mark, mergeAttributes, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  ArrowLeft,
  Bold,
  CheckSquare,
  ChevronDown,
  Code2,
  Download,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Minus,
  Printer,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  extractAssetIdsFromHtml,
  hydrateDocumentHtmlImages,
  prepareDocumentHtmlForMount,
  storageService,
} from '../services/storageService';
import type {
  ClientDocument,
  ClientDocumentInput,
  DocumentCategory,
  DocumentStatus,
} from '../types/crm';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUSES,
  normalizeTags,
  parseTagInput,
} from '../utils/crmHelpers';
import {
  buildDocumentMarkdown,
  downloadMarkdownFile,
  sanitizeExportFilename,
} from '../utils/documentExport';
import {
  HIGHLIGHT_PALETTE,
  getHighlightPreset,
  getNextHighlightColor,
  resolveHighlightColorFromElement,
  type HighlightColorKey,
} from '../utils/editorHighlight';
import { stripHtmlToText } from '../utils/globalSearch';
import { formatAuditStamp, sanitizeImageSrc } from '../utils/supabaseMappers';
import { DeleteDocumentModal } from './DeleteDocumentModal';
import { ImageLightbox } from './ImageLightbox';

const SWATCH_CLASS_BY_COLOR: Record<HighlightColorKey, string> = {
  yellow: 'bg-[#FEF08A] border-[#EAB308]/80',
  orange: 'bg-[#FED7AA] border-[#EA8C42]/80',
  blue: 'bg-[#DBEAFE] border-[#60A5FA]/80',
};

const PastelHighlight = Mark.create({
  name: 'pastelHighlight',
  inclusive: false,

  addAttributes() {
    return {
      color: {
        default: 'yellow',
        parseHTML: (element) =>
          resolveHighlightColorFromElement(
            element.getAttribute('data-highlight'),
            element.style.backgroundColor,
          ) ?? 'yellow',
        renderHTML: (attributes) => {
          const preset = getHighlightPreset(attributes.color);
          if (!preset) return {};
          return {
            'data-highlight': preset.id,
            style: `background-color: ${preset.background}`,
          };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'mark[data-highlight]',
      },
      {
        tag: 'mark',
        getAttrs: (node) => {
          if (typeof HTMLElement === 'undefined' || !(node instanceof HTMLElement)) {
            return false;
          }
          const resolved = resolveHighlightColorFromElement(
            node.getAttribute('data-highlight'),
            node.style.backgroundColor,
          );
          return resolved ? { color: resolved } : false;
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes), 0];
  },
});

const PersistedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      'data-asset-id': {
        default: null,
        parseHTML: (element) => element.getAttribute('data-asset-id'),
        renderHTML: (attributes) => {
          if (!attributes['data-asset-id']) {
            return {};
          }
          return { 'data-asset-id': attributes['data-asset-id'] };
        },
      },
    };
  },
});

interface DocumentEditorProps {
  document: ClientDocument;
  clientName: string;
  onBack: () => void;
  onPersistDocument: (
    documentId: string,
    input: ClientDocumentInput,
  ) => Promise<ClientDocument>;
  onDeleteDocument: (documentId: string) => Promise<void>;
}

export const AUTOSAVE_DEBOUNCE_MS = 20_000;

type SaveStatus = 'saved' | 'pending' | 'saving' | 'error';

interface DraftSnapshot {
  title: string;
  category: DocumentCategory;
  status: DocumentStatus;
  tags: string[];
  content: string;
}

function deriveSummary(contentHtml: string): string {
  const plain = stripHtmlToText(contentHtml);
  if (!plain) return '';
  return plain.length > 140 ? `${plain.slice(0, 139).trimEnd()}…` : plain;
}

export function DocumentEditor({
  document: doc,
  clientName,
  onBack,
  onPersistDocument,
  onDeleteDocument,
}: DocumentEditorProps) {
  const [title, setTitle] = useState(doc.title);
  const [category, setCategory] = useState<DocumentCategory>(doc.category);
  const [status, setStatus] = useState<DocumentStatus>(doc.status);
  const [tags, setTags] = useState<string[]>(doc.tags);
  const [tagDraft, setTagDraft] = useState('');

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isDraggingImage, setIsDraggingImage] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    alt: string;
  } | null>(null);

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<DraftSnapshot>({
    title: doc.title,
    category: doc.category,
    status: doc.status,
    tags: doc.tags,
    content: doc.content,
  });
  const persistFnRef = useRef(onPersistDocument);
  persistFnRef.current = onPersistDocument;

  const commitSaveNow = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (!dirtyRef.current) return;
    dirtyRef.current = false;

    const snap = latestDraftRef.current;
    const safeTitle = snap.title.trim() || 'Untitled Document';

    setSaveStatus('saving');
    setSaveError(null);
    try {
      await persistFnRef.current(doc.id, {
        title: safeTitle,
        category: snap.category,
        status: snap.status,
        summary: deriveSummary(snap.content),
        tags: snap.tags,
        content: snap.content,
      });
      setSaveStatus('saved');
    } catch (err) {
      dirtyRef.current = true;
      setSaveStatus('error');
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save changes.',
      );
    }
  }, [doc.id]);

  const scheduleAutoSave = useCallback(
    (patch: Partial<DraftSnapshot>) => {
      latestDraftRef.current = {
        ...latestDraftRef.current,
        ...patch,
      };
      dirtyRef.current = true;
      setSaveStatus('pending');
      setSaveError(null);

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = window.setTimeout(() => {
        void commitSaveNow();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [commitSaveNow],
  );

  // Ctrl+S / Cmd+S instant manual save shortcut
  useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (dirtyRef.current) {
          void commitSaveNow();
        }
      }
    };
    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, [commitSaveNow]);

  // Flush unsaved edits cleanly on tab hide, window unload, unmount, or document switch
  useEffect(() => {
    const flushIfDirty = () => {
      if (dirtyRef.current) {
        void commitSaveNow();
      }
    };

    const handleVisibilityChange = () => {
      if (window.document.visibilityState === 'hidden') {
        flushIfDirty();
      }
    };

    window.addEventListener('beforeunload', flushIfDirty);
    window.document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', flushIfDirty);
      window.document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      if (dirtyRef.current) {
        const snap = latestDraftRef.current;
        void persistFnRef.current(doc.id, {
          title: snap.title.trim() || 'Untitled Document',
          category: snap.category,
          status: snap.status,
          summary: deriveSummary(snap.content),
          tags: snap.tags,
          content: snap.content,
        });
      }
    };
  }, [doc.id, commitSaveNow]);

  const insertImageFiles = useCallback(
    async (
      files: File[],
      editorInstance: ReturnType<typeof useEditor> | null,
      insertPos?: number,
    ) => {
      if (!editorInstance || files.length === 0) return;

      const imageFiles = files.filter((file) => file.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        setUploadError('Only image files can be added to a document.');
        return;
      }

      setUploadError(null);
      setUploadingImage(true);
      try {
        for (const file of imageFiles) {
          const asset = await storageService.uploadImage(file);
          const imageAttrs = {
            src: asset.url,
            alt: asset.fileName,
            title: asset.fileName,
            'data-asset-id': asset.assetId,
          };

          if (typeof insertPos === 'number') {
            editorInstance
              .chain()
              .focus()
              .insertContentAt(insertPos, {
                type: 'image',
                attrs: imageAttrs,
              })
              .run();
          } else {
            editorInstance
              .chain()
              .focus()
              .insertContent({
                type: 'image',
                attrs: imageAttrs,
              })
              .run();
          }
        }
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Unable to upload image.',
        );
      } finally {
        setUploadingImage(false);
      }
    },
    [],
  );

  const editorRef = useRef<ReturnType<typeof useEditor> | null>(null);

  const editor = useEditor({
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      PersistedImage.configure({
        inline: false,
        allowBase64: true,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      PastelHighlight,
      Placeholder.configure({
        placeholder:
          'Write here, paste an image with Ctrl+V, or drag and drop images into the sheet...',
      }),
    ],
    content: prepareDocumentHtmlForMount(doc.content || ''),
    editorProps: {
      attributes: {
        class: 'folio-editor focus:outline-none min-h-[420px]',
        'aria-label': 'Document body editor',
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length === 0) return false;

        event.preventDefault();
        setIsDraggingImage(false);
        const coords = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        });
        void insertImageFiles(files, editorRef.current, coords?.pos);
        return true;
      },
      handlePaste: (_view, event) => {
        const clipboardFiles = Array.from(
          event.clipboardData?.files ?? [],
        ).filter((f) => f.type.startsWith('image/'));

        const itemFiles = Array.from(event.clipboardData?.items ?? [])
          .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
          .map((item) => item.getAsFile())
          .filter((file): file is File => file !== null);

        const files = clipboardFiles.length > 0 ? clipboardFiles : itemFiles;
        if (files.length === 0) return false;

        event.preventDefault();
        void insertImageFiles(files, editorRef.current);
        return true;
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      scheduleAutoSave({ content: activeEditor.getHTML() });
    },
  });

  editorRef.current = editor;

  // Hydrate IndexedDB object URLs on mount so images survive page reload
  useEffect(() => {
    if (!editor || !doc.content) return;
    let cancelled = false;

    void hydrateDocumentHtmlImages(doc.content).then((hydratedHtml) => {
      if (cancelled || !editor || editor.isDestroyed) return;
      if (hydratedHtml !== doc.content) {
        editor.commands.setContent(hydratedHtml, { emitUpdate: false });
        latestDraftRef.current = {
          ...latestDraftRef.current,
          content: hydratedHtml,
        };
      }
    });

    return () => {
      cancelled = true;
    };
  }, [editor, doc.id, doc.content]);

  // Sync incoming Realtime edits from teammates when user is not mid-edit
  useEffect(() => {
    if (dirtyRef.current) return;
    if (doc.title !== title) {
      setTitle(doc.title);
    }
    if (doc.category !== category) {
      setCategory(doc.category);
    }
    if (doc.status !== status) {
      setStatus(doc.status);
    }
    if (JSON.stringify(doc.tags) !== JSON.stringify(tags)) {
      setTags(doc.tags);
    }
    if (editor && !editor.isDestroyed && doc.content !== editor.getHTML()) {
      editor.commands.setContent(prepareDocumentHtmlForMount(doc.content), {
        emitUpdate: false,
      });
    }
    latestDraftRef.current = {
      title: doc.title,
      category: doc.category,
      status: doc.status,
      tags: doc.tags,
      content: doc.content,
    };
  }, [doc.updatedAt]);

  // Autofocus title for brand-new untitled documents
  useEffect(() => {
    if (doc.title === 'Untitled Document' && !doc.content) {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [doc.id, doc.title, doc.content]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    scheduleAutoSave({ title: value });
  };

  const handleCategoryChange = (value: DocumentCategory) => {
    setCategory(value);
    scheduleAutoSave({ category: value });
  };

  const handleStatusChange = (value: DocumentStatus) => {
    setStatus(value);
    scheduleAutoSave({ status: value });
  };

  const commitTagDraft = (raw: string) => {
    const parsed = parseTagInput(raw);
    if (parsed.length === 0) {
      setTagDraft('');
      return;
    }
    const nextTags = normalizeTags([...tags, ...parsed]);
    setTags(nextTags);
    setTagDraft('');
    scheduleAutoSave({ tags: nextTags });
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const nextTags = tags.filter((tag) => tag !== tagToRemove);
    setTags(nextTags);
    scheduleAutoSave({ tags: nextTags });
  };

  const handleTagKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitTagDraft(tagDraft);
    } else if (
      event.key === 'Backspace' &&
      tagDraft === '' &&
      tags.length > 0
    ) {
      handleRemoveTag(tags[tags.length - 1]);
    }
  };

  const handleFileInputChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length > 0) {
      void insertImageFiles(files, editor);
    }
    event.target.value = '';
  };

  const handleEditorCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target && target.tagName === 'IMG') {
      const img = target as HTMLImageElement;
      const safeSrc = img.src ? sanitizeImageSrc(img.src) : null;
      if (safeSrc) {
        setLightboxImage({
          src: safeSrc,
          alt: img.alt || img.title || 'Document image',
        });
      }
    }
  };

  const handleBackClick = async () => {
    await commitSaveNow();
    onBack();
  };

  const handleConfirmDelete = async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    dirtyRef.current = false;

    const assetIds = extractAssetIdsFromHtml(latestDraftRef.current.content);
    await onDeleteDocument(doc.id);
    await Promise.all(
      assetIds.map((assetId) =>
        storageService.deleteImage(assetId).catch(() => undefined),
      ),
    );
  };

  // Close export dropdown on outside click or Escape
  useEffect(() => {
    if (!exportMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setExportMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [exportMenuOpen]);

  const handleExportMarkdown = () => {
    const snap = latestDraftRef.current;
    const htmlContent =
      editor && !editor.isDestroyed ? editor.getHTML() : snap.content;
    const markdown = buildDocumentMarkdown({
      title: snap.title,
      clientName,
      category: snap.category,
      status: snap.status,
      tags: snap.tags,
      updatedByName: doc.updatedByName,
      updatedAt: doc.updatedAt,
      contentHtml: htmlContent,
    });
    const filename = sanitizeExportFilename(snap.title);
    downloadMarkdownFile(filename, markdown);
    setExportMenuOpen(false);
  };

  const handlePrintPdf = () => {
    setExportMenuOpen(false);
    window.requestAnimationFrame(() => {
      if (window.folioDesktop?.printDocument) {
        window.folioDesktop.printDocument();
      } else {
        window.print();
      }
    });
  };

  const rawHighlightColor = editor?.isActive('pastelHighlight')
    ? editor.getAttributes('pastelHighlight').color
    : null;
  const activeHighlightColor: HighlightColorKey | null =
    getHighlightPreset(rawHighlightColor)?.id ?? null;
  const hasActiveHighlight = editor?.isActive('pastelHighlight') ?? false;

  const handleToggleHighlight = (color: HighlightColorKey) => {
    if (!editor) return;
    const nextColor = getNextHighlightColor(activeHighlightColor, color);
    if (nextColor) {
      editor
        .chain()
        .focus()
        .setMark('pastelHighlight', { color: nextColor })
        .run();
    } else {
      editor.chain().focus().unsetMark('pastelHighlight').run();
    }
  };

  const handleClearHighlight = () => {
    editor?.chain().focus().unsetMark('pastelHighlight').run();
  };

  const toolbarBtnClass = (active: boolean) =>
    `flex h-8 min-w-8 items-center justify-center rounded px-2 text-xs font-medium transition-colors duration-150 cursor-pointer ${
      active
        ? 'bg-[#343C2C] text-[#FAF9F5]'
        : 'text-[#343C2C] hover:bg-[#F5E9D5] hover:text-[#1F241D]'
    }`;

  return (
    <div className="print-editor-root min-h-full bg-[#FAF9F5] pb-16">
      {/* Compact Document Action Bar */}
      <div className="no-print sticky top-0 z-20 border-b border-[#E2E0D6] bg-[#FAF9F5] px-4 py-2.5 sm:px-8">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleBackClick()}
            className="inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium text-[#343C2C] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Back to {clientName}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Subtle Save Status Indicator (20s pause debounce) */}
            <span
              role="status"
              aria-live="polite"
              data-testid="editor-save-status"
              className={`font-mono text-[11px] tabular-nums whitespace-nowrap ${
                saveStatus === 'error'
                  ? 'text-[#B24F31]'
                  : saveStatus === 'saving' || saveStatus === 'pending'
                    ? 'text-[#C65C3B]'
                    : 'text-[#5D6B42]'
              }`}
            >
              {uploadingImage
                ? 'Uploading image...'
                : saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'pending'
                    ? 'Unsaved · saves in 20s'
                    : saveStatus === 'error'
                      ? 'Save failed'
                      : 'Saved'}
            </span>

            <button
              type="button"
              onClick={() => void commitSaveNow()}
              disabled={saveStatus === 'saved' || saveStatus === 'saving'}
              title="Save immediately (Ctrl+S)"
              className="inline-flex items-center gap-1.5 rounded bg-[#C65C3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#E88A5B] disabled:bg-[#E2E0D6] disabled:text-[#6E7667] transition-colors duration-150 whitespace-nowrap cursor-pointer disabled:cursor-default"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save</span>
            </button>

            <select
              aria-label="Document category"
              value={category}
              onChange={(event) =>
                handleCategoryChange(event.target.value as DocumentCategory)
              }
              className="rounded border border-[#D5D2C6] bg-white px-2.5 py-1.5 text-xs text-[#1F241D] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
            >
              {DOCUMENT_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              aria-label="Document status"
              value={status}
              onChange={(event) =>
                handleStatusChange(event.target.value as DocumentStatus)
              }
              className="rounded border border-[#D5D2C6] bg-white px-2.5 py-1.5 text-xs text-[#1F241D] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
            >
              {DOCUMENT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            {/* Export Dropdown (Markdown + Print-to-PDF) */}
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                aria-label="Export document"
                className="inline-flex items-center gap-1.5 rounded border border-[#D5D2C6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#343C2C] hover:border-[#343C2C] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#5D6B42]" aria-hidden="true" />
                <span>Export</span>
                <ChevronDown className="h-3 w-3 text-[#565E50]" aria-hidden="true" />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  aria-label="Export options"
                  className="absolute right-0 z-30 mt-1.5 w-52 rounded border border-[#D5D2C6] bg-white py-1 shadow-sm"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleExportMarkdown}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#1F241D] hover:bg-[#F5E9D5] transition-colors duration-150 cursor-pointer"
                  >
                    <FileText
                      className="h-3.5 w-3.5 shrink-0 text-[#5D6B42]"
                      aria-hidden="true"
                    />
                    <span>Download Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handlePrintPdf}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-[#1F241D] hover:bg-[#F5E9D5] transition-colors duration-150 cursor-pointer"
                  >
                    <Printer
                      className="h-3.5 w-3.5 shrink-0 text-[#5D6B42]"
                      aria-hidden="true"
                    />
                    <span>Print / Save as PDF</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              aria-label="Delete document"
              className="inline-flex items-center gap-1.5 rounded border border-[#E2E0D6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#8E3B21] hover:border-[#C65C3B]/45 hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>

      {/* Distraction-Free White Document Sheet */}
      <div className="print-sheet-wrapper px-4 pt-6 sm:px-8 sm:pt-8">
        <div
          onDragOver={(event) => {
            if (Array.from(event.dataTransfer.types).includes('Files')) {
              event.preventDefault();
              setIsDraggingImage(true);
            }
          }}
          onDragLeave={(event) => {
            if (event.currentTarget === event.target) {
              setIsDraggingImage(false);
            }
          }}
          onDrop={() => setIsDraggingImage(false)}
          className={`print-document-sheet mx-auto max-w-4xl rounded-md border bg-white transition-colors duration-150 ${
            isDraggingImage
              ? 'border-[#C65C3B] ring-2 ring-[#F5E9D5]'
              : 'border-[#E2E0D6]'
          }`}
        >
          {/* Minimal Formatting Toolbar */}
          <div
            role="toolbar"
            aria-label="Document formatting toolbar"
            className="no-print flex flex-wrap items-center gap-1 border-b border-[#E2E0D6] bg-white px-3 py-2 rounded-t-md"
          >
            <button
              type="button"
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 1 }).run()
              }
              aria-label="Heading 1"
              aria-pressed={editor?.isActive('heading', { level: 1 }) ?? false}
              title="Heading 1"
              className={toolbarBtnClass(
                editor?.isActive('heading', { level: 1 }) ?? false,
              )}
            >
              <Heading1 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 2 }).run()
              }
              aria-label="Heading 2"
              aria-pressed={editor?.isActive('heading', { level: 2 }) ?? false}
              title="Heading 2"
              className={toolbarBtnClass(
                editor?.isActive('heading', { level: 2 }) ?? false,
              )}
            >
              <Heading2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 3 }).run()
              }
              aria-label="Heading 3"
              aria-pressed={editor?.isActive('heading', { level: 3 }) ?? false}
              title="Heading 3"
              className={toolbarBtnClass(
                editor?.isActive('heading', { level: 3 }) ?? false,
              )}
            >
              <Heading3 className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="mx-1 h-4 w-px bg-[#E2E0D6]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleBold().run()}
              aria-label="Bold"
              aria-pressed={editor?.isActive('bold') ?? false}
              title="Bold"
              className={toolbarBtnClass(editor?.isActive('bold') ?? false)}
            >
              <Bold className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              aria-label="Italic"
              aria-pressed={editor?.isActive('italic') ?? false}
              title="Italic"
              className={toolbarBtnClass(editor?.isActive('italic') ?? false)}
            >
              <Italic className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="mx-1 h-4 w-px bg-[#E2E0D6]" aria-hidden="true" />

            {/* Simple 3-color pastel text highlight controls */}
            <div
              role="group"
              aria-label="Text highlight colors"
              className="flex items-center gap-0.5"
            >
              {HIGHLIGHT_PALETTE.map((swatch) => {
                const isActive = activeHighlightColor === swatch.id;
                return (
                  <button
                    key={swatch.id}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleToggleHighlight(swatch.id)}
                    aria-label={swatch.ariaLabel}
                    aria-pressed={isActive}
                    title={`${swatch.ariaLabel}${isActive ? ' (click to remove)' : ''}`}
                    className={`flex h-8 w-8 items-center justify-center rounded transition-colors duration-150 cursor-pointer ${
                      isActive
                        ? 'bg-[#F5E9D5] ring-1 ring-[#343C2C]'
                        : 'hover:bg-[#F5E9D5]/75'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-4 w-4 rounded-sm border transition-transform duration-150 ${
                        SWATCH_CLASS_BY_COLOR[swatch.id]
                      } ${isActive ? 'scale-105 ring-1 ring-[#343C2C]/60' : ''}`}
                    />
                  </button>
                );
              })}

              {hasActiveHighlight && (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={handleClearHighlight}
                  aria-label="Remove highlight"
                  title="Remove highlight"
                  className="flex h-8 w-7 items-center justify-center rounded text-[#565E50] hover:bg-[#F5E9D5] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="mx-1 h-4 w-px bg-[#E2E0D6]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              aria-label="Bullet List"
              aria-pressed={editor?.isActive('bulletList') ?? false}
              title="Bullet List"
              className={toolbarBtnClass(
                editor?.isActive('bulletList') ?? false,
              )}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              aria-label="Numbered List"
              aria-pressed={editor?.isActive('orderedList') ?? false}
              title="Numbered List"
              className={toolbarBtnClass(
                editor?.isActive('orderedList') ?? false,
              )}
            >
              <ListOrdered className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleTaskList().run()}
              aria-label="Checklist"
              aria-pressed={editor?.isActive('taskList') ?? false}
              title="Checklist"
              className={toolbarBtnClass(editor?.isActive('taskList') ?? false)}
            >
              <CheckSquare className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="mx-1 h-4 w-px bg-[#E2E0D6]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleCodeBlock().run()}
              aria-label="Code Block"
              aria-pressed={editor?.isActive('codeBlock') ?? false}
              title="Code Block"
              className={toolbarBtnClass(
                editor?.isActive('codeBlock') ?? false,
              )}
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setHorizontalRule().run()}
              aria-label="Insert Divider"
              title="Insert Divider"
              className={toolbarBtnClass(false)}
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="mx-1 h-4 w-px bg-[#E2E0D6]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImage}
              aria-label="Insert Image"
              title="Insert Image"
              className="inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium text-[#343C2C] hover:bg-[#F5E9D5] hover:text-[#1F241D] disabled:opacity-50 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <ImagePlus className="h-4 w-4 text-[#5D6B42]" aria-hidden="true" />
              <span>Insert Image</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileInputChange}
              aria-label="Upload image file"
              className="hidden"
            />
          </div>

          {/* Inline Error Alerts */}
          {(saveError || uploadError) && (
            <div
              role="alert"
              className="border-b border-[#C65C3B]/35 bg-[#F5E9D5] px-6 py-2 text-xs text-[#8E3B21]"
            >
              {uploadError ?? saveError}
            </div>
          )}

          {/* Document Title & Tags Header */}
          <div className="print-document-header border-b border-[#E2E0D6] px-6 pt-7 pb-5 sm:px-10">
            <p className="hidden print:block mb-2 font-mono text-[11px] text-[#565E50]">
              {clientName} · {category} · {status}
            </p>

            <label htmlFor="editor-document-title" className="sr-only">
              Document Title
            </label>
            <input
              ref={titleInputRef}
              id="editor-document-title"
              type="text"
              value={title}
              onChange={(event) => handleTitleChange(event.target.value)}
              placeholder="Untitled Document"
              className="w-full bg-transparent font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[#1F241D] placeholder:text-[#A0A79A] focus:outline-none sm:text-3xl"
            />

            {/* Inline Document Tags Input */}
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-sm border border-[#E6D6BC] bg-[#F5E9D5] px-2 py-0.5 text-xs font-medium text-[#343C2C]"
                >
                  <span>{tag}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove document tag ${tag}`}
                    className="no-print text-[#565E50] hover:text-[#1F241D] cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}

              <label htmlFor="editor-document-tags" className="sr-only">
                Document tags
              </label>
              <input
                id="editor-document-tags"
                type="text"
                value={tagDraft}
                onChange={(event) => setTagDraft(event.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={() => {
                  if (tagDraft.trim()) {
                    commitTagDraft(tagDraft);
                  }
                }}
                placeholder={
                  tags.length === 0 ? 'Add tags (press Enter)...' : 'Add tag...'
                }
                className="no-print min-w-[140px] flex-1 bg-transparent py-0.5 text-xs text-[#1F241D] placeholder:text-[#8E9587] focus:outline-none"
              />
            </div>

            {/* Subtle Audit Stamp */}
            <p
              data-testid="document-audit-stamp"
              className="mt-3 font-mono text-[11px] tabular-nums text-[#6E7667]"
            >
              {formatAuditStamp(doc.updatedByName, doc.updatedAt)}
            </p>
          </div>

          {/* Rich Text Canvas */}
          <div
            onClick={handleEditorCanvasClick}
            className="print-document-body px-6 py-6 sm:px-10 sm:py-8"
          >
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && (
        <DeleteDocumentModal
          documentTitle={title}
          onClose={() => setDeleteModalOpen(false)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Full-Size Image Lightbox */}
      {lightboxImage && (
        <ImageLightbox
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>
  );
}
