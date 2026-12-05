import { Pencil, Users } from 'lucide-react';
import type { Client, UserProfile, WorkspaceTab } from '../types/crm';
import { formatAuditStamp } from '../utils/supabaseMappers';
import { StatusBadge } from './StatusBadge';

interface ClientHeaderProps {
  client: Client;
  activeTab: WorkspaceTab;
  documentsCount: number;
  notesCount: number;
  remindersCount: number;
  assignedMembers: UserProfile[];
  isAdmin: boolean;
  onTabChange: (tab: WorkspaceTab) => void;
  onEditClient: () => void;
  onAssignTeam: () => void;
}

export function ClientHeader({
  client,
  activeTab,
  documentsCount,
  notesCount,
  remindersCount,
  assignedMembers,
  isAdmin,
  onTabChange,
  onEditClient,
  onAssignTeam,
}: ClientHeaderProps) {
  const hasMetadata = Boolean(
    client.industry || client.primaryContactName || client.contactEmail,
  );

  return (
    <header className="border-b border-[#E2E0D6] bg-[#FAF9F5] px-6 pt-7 sm:px-10">
      <div className="mx-auto max-w-5xl">
        {/* Title Row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-[#1F241D] [text-wrap:balance]">
                {client.name}
              </h1>
              <StatusBadge status={client.status} />
            </div>

            {/* Unboxed Metadata Line */}
            {hasMetadata ? (
              <div className="mt-2 flex flex-col gap-y-1 text-sm text-[#565E50] sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
                {client.industry && <span>{client.industry}</span>}
                {client.industry &&
                  (client.primaryContactName || client.contactEmail) && (
                    <span
                      aria-hidden="true"
                      className="hidden text-[#8D985D] sm:inline"
                    >
                      ·
                    </span>
                  )}
                {client.primaryContactName && (
                  <span className="text-[#343C2C]">
                    {client.primaryContactName}
                  </span>
                )}
                {client.primaryContactName && client.contactEmail && (
                  <span
                    aria-hidden="true"
                    className="hidden text-[#8D985D] sm:inline"
                  >
                    ·
                  </span>
                )}
                {client.contactEmail && (
                  <a
                    href={`mailto:${client.contactEmail}`}
                    className="w-fit text-[#5D6B42] hover:text-[#C65C3B] underline decoration-[#5D6B42]/40 underline-offset-2 transition-colors duration-150"
                  >
                    {client.contactEmail}
                  </a>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#6E7667]">
                No industry or contact details recorded yet.
              </p>
            )}

            {/* Tags Row */}
            {client.tags.length > 0 && (
              <div
                aria-label="Client tags"
                className="mt-3 flex flex-wrap items-center gap-1.5"
              >
                {client.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center rounded-sm border border-[#E6D6BC] bg-[#F5E9D5] px-2 py-0.5 text-xs font-medium text-[#343C2C]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            {/* Assigned Team & Audit Stamp */}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E7667]">
              <p
                data-testid="client-audit-stamp"
                className="font-mono text-[11px] tabular-nums"
              >
                {formatAuditStamp(client.updatedByName, client.updatedAt)}
              </p>
              <span aria-hidden="true" className="text-[#8D985D]">
                ·
              </span>
              <span
                data-testid="client-assigned-summary"
                className="text-xs text-[#565E50]"
              >
                {assignedMembers.length > 0
                  ? `Assigned team: ${assignedMembers.map((m) => m.fullName).join(', ')}`
                  : 'Assigned team: None'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={onAssignTeam}
                className="inline-flex items-center gap-1.5 rounded border border-[#343C2C]/25 bg-white px-3.5 py-2 text-xs font-medium text-[#1F241D] hover:border-[#343C2C] hover:bg-[#F5E9D5]/45 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users
                  className="h-3.5 w-3.5 text-[#C65C3B]"
                  aria-hidden="true"
                />
                <span>Assign Team</span>
              </button>
            )}

            <button
              type="button"
              onClick={onEditClient}
              className="inline-flex items-center gap-1.5 rounded border border-[#343C2C]/25 bg-white px-3.5 py-2 text-xs font-medium text-[#1F241D] hover:border-[#343C2C] hover:bg-[#F5E9D5]/45 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-[#5D6B42]" aria-hidden="true" />
              <span>Edit Client</span>
            </button>
          </div>
        </div>

        {/* Workspace Tabs */}
        <div
          role="tablist"
          aria-label="Client workspace sections"
          className="mt-6 flex items-center gap-6 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            id="tab-documents"
            aria-selected={activeTab === 'documents'}
            aria-controls="panel-documents"
            onClick={() => onTabChange('documents')}
            className={`relative -mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'documents'
                ? 'border-[#C65C3B] text-[#1F241D]'
                : 'border-transparent text-[#565E50] hover:text-[#1F241D]'
            }`}
          >
            <span>Documents</span>
            <span className="font-mono text-xs tabular-nums text-[#6E7667]">
              {documentsCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-notes"
            aria-selected={activeTab === 'notes'}
            aria-controls="panel-notes"
            onClick={() => onTabChange('notes')}
            className={`relative -mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'notes'
                ? 'border-[#C65C3B] text-[#1F241D]'
                : 'border-transparent text-[#565E50] hover:text-[#1F241D]'
            }`}
          >
            <span>Client Notes</span>
            <span className="font-mono text-xs tabular-nums text-[#6E7667]">
              {notesCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-reminders"
            aria-selected={activeTab === 'reminders'}
            aria-controls="panel-reminders"
            onClick={() => onTabChange('reminders')}
            className={`relative -mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'reminders'
                ? 'border-[#C65C3B] text-[#1F241D]'
                : 'border-transparent text-[#565E50] hover:text-[#1F241D]'
            }`}
          >
            <span>Reminders</span>
            <span className="font-mono text-xs tabular-nums text-[#6E7667]">
              {remindersCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

