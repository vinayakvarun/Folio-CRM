import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ImageLightboxProps {
  src: string;
  alt: string;
  onClose: () => void;
}

export function ImageLightbox({ src, alt, onClose }: ImageLightboxProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Image preview: ${alt || 'Document image'}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F241D]/85 p-4 sm:p-8"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="relative flex max-h-[90vh] max-w-[90vw] flex-col overflow-hidden rounded-md border border-[#46503B] bg-white">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E0D6] bg-[#FAF9F5] px-4 py-2.5">
          <span className="truncate text-xs font-medium text-[#343C2C]">
            {alt || 'Image Preview'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#565E50] hover:bg-[#F5E9D5] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-center overflow-auto bg-[#FAF9F5] p-4">
          <img
            src={src}
            alt={alt || 'Document image'}
            className="max-h-[76vh] max-w-full object-contain rounded-sm border border-[#E2E0D6] bg-white"
          />
        </div>
      </div>
    </div>
  );
}
