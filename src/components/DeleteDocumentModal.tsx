import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface DeleteDocumentModalProps {
  documentTitle: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteDocumentModal({
  documentTitle,
  onClose,
  onConfirm,
}: DeleteDocumentModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, deleting]);

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete document.',
      );
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-document-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F241D]/45 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-md border border-[#D8D5C9] bg-white text-[#1F241D]">
        <div className="flex items-center justify-between border-b border-[#E2E0D6] px-6 py-4">
          <h2
            id="delete-document-modal-title"
            className="text-base font-semibold tracking-tight text-[#1F241D]"
          >
            Delete Document
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close delete confirmation"
            className="flex h-8 w-8 items-center justify-center rounded text-[#565E50] hover:bg-[#FAF9F5] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-5">
          {error && (
            <div
              role="alert"
              className="mb-3 rounded border border-[#C65C3B]/40 bg-[#F5E9D5] px-3 py-2 text-xs text-[#8E3B21]"
            >
              {error}
            </div>
          )}

          <p className="text-sm leading-relaxed text-[#1F241D]">
            Permanently delete{' '}
            <span className="font-semibold">
              &ldquo;{documentTitle || 'Untitled Document'}&rdquo;
            </span>
            ?
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[#565E50]">
            This removes the document and any embedded local images from this
            client&rsquo;s knowledgebase. This action cannot be undone.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E2E0D6] bg-[#FAF9F5] px-6 py-3.5 rounded-b-md">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="rounded border border-[#D5D2C6] bg-white px-4 py-2 text-xs font-medium text-[#343C2C] hover:bg-[#F5E9D5]/50 disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="rounded bg-[#A83C20] px-4 py-2 text-xs font-medium text-white hover:bg-[#8E3119] disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            {deleting ? 'Deleting...' : 'Delete Document'}
          </button>
        </div>
      </div>
    </div>
  );
}
