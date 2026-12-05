import { useEffect, useState } from 'react';
import { Users, X } from 'lucide-react';
import type { Client, UserProfile } from '../types/crm';

interface ClientTeamModalProps {
  client: Client;
  teamProfiles: UserProfile[];
  initialAssignedIds: string[];
  onClose: () => void;
  onSave: (clientId: string, userIds: string[]) => Promise<void>;
}

export function ClientTeamModal({
  client,
  teamProfiles,
  initialAssignedIds,
  onClose,
  onSave,
}: ClientTeamModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialAssignedIds);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId],
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(client.id, selectedIds);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update team assignments.',
      );
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F241D]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-team-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-md border border-[#D8D5C9] bg-white text-[#1F241D]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E0D6] px-6 py-4">
          <div className="flex items-center gap-2 min-w-0">
            <Users
              className="h-4 w-4 shrink-0 text-[#C65C3B]"
              aria-hidden="true"
            />
            <h2
              id="assign-team-modal-title"
              className="truncate text-base font-semibold tracking-tight text-[#1F241D]"
            >
              Assign Team · {client.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team assignment modal"
            className="flex h-8 w-8 items-center justify-center rounded text-[#565E50] hover:bg-[#FAF9F5] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5">
            <p className="text-xs leading-relaxed text-[#565E50]">
              Select which team members are assigned to{' '}
              <strong className="font-semibold text-[#1F241D]">
                {client.name}
              </strong>
              . Only assigned members will hear the jingle and see the in-screen
              popup when a reminder hits for this client.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded border border-[#C65C3B]/40 bg-[#F5E9D5] px-3 py-2 text-xs text-[#8E3B21]"
              >
                {error}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="font-mono text-[11px] tabular-nums text-[#6E7667]">
                {selectedIds.length} of {teamProfiles.length} selected
              </span>
              {teamProfiles.length > 0 && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(teamProfiles.map((member) => member.id))
                    }
                    className="text-xs font-medium text-[#5D6B42] hover:text-[#343C2C] underline underline-offset-2 cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-xs font-medium text-[#6E7667] hover:text-[#1F241D] underline underline-offset-2 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {teamProfiles.length === 0 ? (
              <div className="mt-3 rounded border border-[#E2E0D6] bg-[#FAF9F5] p-4 text-xs text-[#565E50]">
                No team member profiles found yet. Once team members sign up,
                they will appear here for assignment.
              </div>
            ) : (
              <ul
                aria-label="Team members"
                className="mt-3 max-h-64 divide-y divide-[#E2E0D6] overflow-y-auto rounded border border-[#E2E0D6]"
              >
                {teamProfiles.map((member) => {
                  const checked = selectedIds.includes(member.id);
                  const checkboxId = `assign-member-${member.id}`;
                  return (
                    <li
                      key={member.id}
                      className={`transition-colors duration-150 ${
                        checked ? 'bg-[#F5E9D5]/45' : 'bg-white hover:bg-[#FAF9F5]'
                      }`}
                    >
                      <label
                        htmlFor={checkboxId}
                        className="flex cursor-pointer items-center gap-3 px-3.5 py-2.5"
                      >
                        <input
                          id={checkboxId}
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMember(member.id)}
                          className="h-4 w-4 rounded border-[#C8C4B6] accent-[#C65C3B] cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-[#1F241D]">
                              {member.fullName}
                            </span>
                            {member.role === 'admin' && (
                              <span className="font-mono text-[10px] text-[#C65C3B] shrink-0">
                                Admin
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-[#6E7667]">
                            {member.email}
                          </p>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E0D6] bg-[#FAF9F5] px-6 py-3.5 rounded-b-md">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded border border-[#D5D2C6] bg-white px-4 py-2 text-xs font-medium text-[#343C2C] hover:bg-[#F5E9D5]/50 disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-[#C65C3B] px-4 py-2 text-xs font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] disabled:opacity-60 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Assignments'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
