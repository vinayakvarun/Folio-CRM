import { useState } from 'react';
import type { ClientNote } from '../types/crm';
import { formatTimestamp, validateNoteBody } from '../utils/crmHelpers';

interface ClientNotesTabProps {
  clientName: string;
  notes: ClientNote[];
  loading: boolean;
  onCreateNote: (body: string) => Promise<void>;
  onUpdateNote: (noteId: string, body: string) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

export function ClientNotesTab({
  clientName,
  notes,
  loading,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: ClientNotesTabProps) {
  const [draftBody, setDraftBody] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreate = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const validationError = validateNoteBody(draftBody);
    if (validationError) {
      setComposerError(validationError);
      return;
    }

    setComposerError(null);
    setSubmitting(true);
    try {
      await onCreateNote(draftBody);
      setDraftBody('');
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'Unable to save note.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleComposerKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      void handleCreate();
    }
  };

  const startEditing = (note: ClientNote) => {
    setConfirmDeleteId(null);
    setEditingNoteId(note.id);
    setEditingBody(note.body);
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingNoteId(null);
    setEditingBody('');
    setEditError(null);
  };

  const handleSaveEdit = async (noteId: string) => {
    const validationError = validateNoteBody(editingBody);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    setEditError(null);
    setSavingEdit(true);
    try {
      await onUpdateNote(noteId, editingBody);
      cancelEditing();
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Unable to update note.',
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (noteId: string) => {
    setDeletingId(noteId);
    try {
      await onDeleteNote(noteId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      id="panel-notes"
      role="tabpanel"
      aria-labelledby="tab-notes"
      className="px-6 py-7 sm:px-10"
    >
      <div className="mx-auto max-w-5xl">
      {/* Note Composer */}
      <form
        onSubmit={handleCreate}
        noValidate
        className="rounded-md border border-[#E2E0D6] bg-white p-4"
      >
        <label
          htmlFor="new-client-note-input"
          className="block text-xs font-semibold text-[#343C2C]"
        >
          Add Note for {clientName}
        </label>
        <textarea
          id="new-client-note-input"
          rows={3}
          value={draftBody}
          onChange={(event) => {
            setDraftBody(event.target.value);
            if (composerError) setComposerError(null);
          }}
          onKeyDown={handleComposerKeyDown}
          placeholder="Record call takeaways, key decisions, or account context..."
          aria-invalid={Boolean(composerError)}
          aria-describedby={composerError ? 'new-note-error' : undefined}
          className={`mt-2 w-full resize-y rounded border bg-[#FAF9F5]/40 px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:bg-white focus:outline-none focus:ring-1 ${
            composerError
              ? 'border-[#C65C3B] focus:border-[#C65C3B] focus:ring-[#C65C3B]'
              : 'border-[#D5D2C6] focus:border-[#C65C3B] focus:ring-[#C65C3B]'
          }`}
        />
        {composerError && (
          <p
            id="new-note-error"
            role="alert"
            className="mt-1.5 text-xs text-[#B24F31]"
          >
            {composerError}
          </p>
        )}
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs text-[#6E7667]">
            Press Ctrl/Cmd + Enter to save
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="rounded bg-[#5D6B42] px-4 py-2 text-xs font-medium text-white hover:bg-[#343C2C] disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            {submitting ? 'Saving...' : 'Add Note'}
          </button>
        </div>
      </form>

      {/* Timestamped Note Feed */}
      <div className="mt-6">
        {loading ? (
          <div
            aria-live="polite"
            className="rounded-md border border-[#E2E0D6] bg-white px-6 py-10 text-sm text-[#565E50]"
          >
            Loading notes...
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-md border border-[#E2E0D6] bg-white px-6 py-10 sm:px-8">
            <h3 className="text-sm font-semibold text-[#1F241D]">
              No client notes recorded yet
            </h3>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-[#565E50]">
              Use the composer above to log meeting summaries, preferences, or
              follow-ups. Every entry is saved chronologically with timestamps.
            </p>
          </div>
        ) : (
          <div
            data-testid="notes-feed"
            className="divide-y divide-[#E2E0D6] rounded-md border border-[#E2E0D6] bg-white"
          >
            {notes.map((note) => {
              const isEditing = editingNoteId === note.id;
              const isConfirmingDelete = confirmDeleteId === note.id;
              const isDeleting = deletingId === note.id;
              const wasEdited = note.updatedAt !== note.createdAt;

              return (
                <article key={note.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 sm:items-center">
                    <div className="flex flex-col gap-0.5 font-mono text-xs tabular-nums text-[#565E50] sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                      <time dateTime={note.createdAt}>
                        {formatTimestamp(note.createdAt)}
                      </time>
                      {wasEdited && (
                        <>
                          <span aria-hidden="true" className="hidden sm:inline">
                            ·
                          </span>
                          <span>Edited {formatTimestamp(note.updatedAt)}</span>
                        </>
                      )}
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-3 text-xs">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(note.id)}
                              className="rounded bg-[#A83C20] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#8E3119] disabled:opacity-60 cursor-pointer"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-[#D5D2C6] bg-white px-2.5 py-1 text-xs font-medium text-[#343C2C] hover:bg-[#FAF9F5] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditing(note)}
                              aria-label={`Edit note from ${formatTimestamp(note.createdAt)}`}
                              className="font-medium text-[#5D6B42] hover:text-[#343C2C] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(note.id)}
                              aria-label={`Delete note from ${formatTimestamp(note.createdAt)}`}
                              className="font-medium text-[#8E3B21] hover:text-[#C65C3B] cursor-pointer"
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="mt-3">
                      <label
                        htmlFor={`edit-note-${note.id}`}
                        className="sr-only"
                      >
                        Edit note content
                      </label>
                      <textarea
                        id={`edit-note-${note.id}`}
                        rows={3}
                        value={editingBody}
                        onChange={(event) => {
                          setEditingBody(event.target.value);
                          if (editError) setEditError(null);
                        }}
                        className="w-full resize-y rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
                      />
                      {editError && (
                        <p role="alert" className="mt-1 text-xs text-[#B24F31]">
                          {editError}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(note.id)}
                          className="rounded bg-[#C65C3B] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#E88A5B] disabled:opacity-60 transition-colors duration-150 cursor-pointer"
                        >
                          {savingEdit ? 'Saving...' : 'Save Changes'}
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={cancelEditing}
                          className="rounded border border-[#D5D2C6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#343C2C] hover:bg-[#FAF9F5] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2.5 max-w-[72ch] whitespace-pre-wrap text-sm leading-relaxed text-[#1F241D]">
                      {note.body}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
      </div>
    </section>
  );
}
