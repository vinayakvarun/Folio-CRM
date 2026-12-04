import { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type {
  Client,
  ClientInput,
  ClientStatus,
  ClientValidationErrors,
} from '../types/crm';
import {
  CLIENT_STATUS_ORDER,
  normalizeTags,
  parseTagInput,
  validateClientInput,
} from '../utils/crmHelpers';

interface ClientModalProps {
  mode: 'create' | 'edit';
  initialClient?: Client | null;
  canDelete?: boolean;
  onClose: () => void;
  onSave: (input: ClientInput) => Promise<void>;
  onDelete?: (clientId: string) => Promise<void>;
}

export function ClientModal({
  mode,
  initialClient,
  canDelete = false,
  onClose,
  onSave,
  onDelete,
}: ClientModalProps) {
  const [name, setName] = useState(initialClient?.name ?? '');
  const [status, setStatus] = useState<ClientStatus>(
    initialClient?.status ?? 'Active',
  );
  const [industry, setIndustry] = useState(initialClient?.industry ?? '');
  const [primaryContactName, setPrimaryContactName] = useState(
    initialClient?.primaryContactName ?? '',
  );
  const [contactEmail, setContactEmail] = useState(
    initialClient?.contactEmail ?? '',
  );
  const [tags, setTags] = useState<string[]>(initialClient?.tags ?? []);
  const [tagDraft, setTagDraft] = useState('');

  const [errors, setErrors] = useState<ClientValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving, deleting]);

  const commitTagDraft = (raw: string) => {
    const parsed = parseTagInput(raw);
    if (parsed.length === 0) {
      setTagDraft('');
      return;
    }
    setTags((prev) => normalizeTags([...prev, ...parsed]));
    setTagDraft('');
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
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((tag) => tag !== tagToRemove));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);

    const finalTags = normalizeTags([...tags, ...parseTagInput(tagDraft)]);
    const payload: ClientInput = {
      name,
      status,
      industry,
      primaryContactName,
      contactEmail,
      tags: finalTags,
    };

    const validationErrors = validateClientInput(payload);
    if (validationErrors.name || validationErrors.contactEmail) {
      setErrors(validationErrors);
      if (validationErrors.name) {
        nameInputRef.current?.focus();
      }
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save client.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!initialClient || !onDelete) return;
    setDeleting(true);
    setSubmitError(null);
    try {
      await onDelete(initialClient.id);
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to delete client.',
      );
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F241D]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving && !deleting) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-md border border-[#D8D5C9] bg-white text-[#1F241D]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E0D6] px-6 py-4">
          <h2
            id="client-modal-title"
            className="text-base font-semibold tracking-tight text-[#1F241D]"
          >
            {mode === 'create' ? 'Add Client' : 'Edit Client'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close client modal"
            className="flex h-8 w-8 items-center justify-center rounded text-[#565E50] hover:bg-[#FAF9F5] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate>
          <div className="max-h-[75vh] space-y-4 overflow-y-auto px-6 py-5">
            {submitError && (
              <div
                role="alert"
                className="rounded border border-[#C65C3B]/40 bg-[#F5E9D5] px-3 py-2 text-xs text-[#8E3B21]"
              >
                {submitError}
              </div>
            )}

            {/* Client Name */}
            <div>
              <label
                htmlFor="client-name-input"
                className="block text-xs font-medium text-[#343C2C]"
              >
                Client Name <span className="text-[#C65C3B]">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="client-name-input"
                type="text"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (errors.name) {
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
                placeholder="e.g., Northstar Architecture"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'client-name-error' : undefined}
                className={`mt-1.5 w-full rounded border bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:outline-none focus:ring-1 ${
                  errors.name
                    ? 'border-[#C65C3B] focus:border-[#C65C3B] focus:ring-[#C65C3B]'
                    : 'border-[#D5D2C6] focus:border-[#C65C3B] focus:ring-[#C65C3B]'
                }`}
              />
              {errors.name && (
                <p
                  id="client-name-error"
                  role="alert"
                  className="mt-1 text-xs text-[#B24F31]"
                >
                  {errors.name}
                </p>
              )}
            </div>

            {/* Status */}
            <div>
              <span
                id="client-status-label"
                className="block text-xs font-medium text-[#343C2C]"
              >
                Status
              </span>
              <div
                role="radiogroup"
                aria-labelledby="client-status-label"
                className="mt-1.5 grid grid-cols-3 gap-2"
              >
                {CLIENT_STATUS_ORDER.map((option) => {
                  const isActive = status === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setStatus(option)}
                      className={`rounded border px-3 py-2 text-xs font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'border-[#343C2C] bg-[#343C2C] text-[#FAF9F5]'
                          : 'border-[#D5D2C6] bg-[#FAF9F5] text-[#565E50] hover:border-[#5D6B42] hover:text-[#1F241D]'
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Industry / Category */}
            <div>
              <label
                htmlFor="client-industry-input"
                className="block text-xs font-medium text-[#343C2C]"
              >
                Industry / Category
              </label>
              <input
                id="client-industry-input"
                type="text"
                value={industry}
                onChange={(event) => setIndustry(event.target.value)}
                placeholder="e.g., Industrial Design, Hospitality, Healthcare"
                className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
              />
            </div>

            {/* Contact Details */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="client-contact-name-input"
                  className="block text-xs font-medium text-[#343C2C]"
                >
                  Primary Contact Name
                </label>
                <input
                  id="client-contact-name-input"
                  type="text"
                  value={primaryContactName}
                  onChange={(event) =>
                    setPrimaryContactName(event.target.value)
                  }
                  placeholder="e.g., Elena Rostova"
                  className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
                />
              </div>

              <div>
                <label
                  htmlFor="client-contact-email-input"
                  className="block text-xs font-medium text-[#343C2C]"
                >
                  Contact Email
                </label>
                <input
                  id="client-contact-email-input"
                  type="email"
                  value={contactEmail}
                  onChange={(event) => {
                    setContactEmail(event.target.value);
                    if (errors.contactEmail) {
                      setErrors((prev) => ({
                        ...prev,
                        contactEmail: undefined,
                      }));
                    }
                  }}
                  placeholder="name@company.com"
                  aria-invalid={Boolean(errors.contactEmail)}
                  aria-describedby={
                    errors.contactEmail ? 'client-email-error' : undefined
                  }
                  className={`mt-1.5 w-full rounded border bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:outline-none focus:ring-1 ${
                    errors.contactEmail
                      ? 'border-[#C65C3B] focus:border-[#C65C3B] focus:ring-[#C65C3B]'
                      : 'border-[#D5D2C6] focus:border-[#C65C3B] focus:ring-[#C65C3B]'
                  }`}
                />
                {errors.contactEmail && (
                  <p
                    id="client-email-error"
                    role="alert"
                    className="mt-1 text-xs text-[#B24F31]"
                  >
                    {errors.contactEmail}
                  </p>
                )}
              </div>
            </div>

            {/* Tags */}
            <div>
              <label
                htmlFor="client-tags-input"
                className="block text-xs font-medium text-[#343C2C]"
              >
                Tags
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="client-tags-input"
                  type="text"
                  value={tagDraft}
                  onChange={(event) => setTagDraft(event.target.value)}
                  onKeyDown={handleTagKeyDown}
                  placeholder="Type a tag and press Enter"
                  className="flex-1 rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
                />
                <button
                  type="button"
                  onClick={() => commitTagDraft(tagDraft)}
                  className="rounded border border-[#D5D2C6] bg-[#FAF9F5] px-3 py-2 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                >
                  Add Tag
                </button>
              </div>
              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-sm border border-[#E6D6BC] bg-[#F5E9D5] px-2 py-0.5 text-xs font-medium text-[#343C2C]"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-[#565E50] hover:text-[#1F241D] cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Confirmed Permanent Delete Panel (Admin-only in Edit mode) */}
            {mode === 'edit' &&
              canDelete &&
              initialClient &&
              onDelete &&
              confirmingDelete && (
                <div className="rounded border border-[#C65C3B]/45 bg-[#F5E9D5] p-3.5">
                  <p className="text-xs font-semibold text-[#1F241D]">
                    Permanently delete &ldquo;{initialClient.name}&rdquo;?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                    This removes the client along with all associated documents
                    and notes. To keep history without deleting, set Status to
                    Archived instead.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleConfirmDelete}
                      className="rounded bg-[#A83C20] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#8E3119] disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      {deleting ? 'Deleting...' : 'Confirm Permanent Delete'}
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmingDelete(false)}
                      className="rounded border border-[#D5D2C6] bg-white px-3 py-1.5 text-xs font-medium text-[#343C2C] hover:bg-[#FAF9F5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between gap-3 border-t border-[#E2E0D6] bg-[#FAF9F5] px-6 py-3.5 rounded-b-md">
            <div>
              {mode === 'edit' && initialClient && onDelete && !confirmingDelete && (
                canDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="inline-flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium text-[#A83C20] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete Client</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-[#6E7667]">
                    Admin role required to delete clients
                  </span>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving || deleting}
                className="rounded border border-[#D5D2C6] bg-white px-4 py-2 text-xs font-medium text-[#343C2C] hover:bg-[#F5E9D5]/50 disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="rounded bg-[#C65C3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                {saving
                  ? 'Saving...'
                  : mode === 'create'
                    ? 'Create Client'
                    : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
