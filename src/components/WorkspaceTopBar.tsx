import { Search } from 'lucide-react';
import type { Client, ClientDocument, WorkspaceTab } from '../types/crm';
import type { WorldClockCity } from '../utils/worldClockHelpers';
import { WorldClockSpace } from './WorldClockSpace';

interface WorkspaceTopBarProps {
  selectedClient: Client | null;
  activeTab: WorkspaceTab;
  activeDocument: ClientDocument | null;
  nowMs: number;
  memberName?: string;
  clocks: WorldClockCity[];
  onAddClock: (city: WorldClockCity) => void;
  onRemoveClock: (timeZone: string) => void;
  onResetClocks: () => void;
  onOpenSearch: () => void;
  onExitDocument: () => void;
}

export function WorkspaceTopBar({
  selectedClient,
  activeTab,
  activeDocument,
  nowMs,
  memberName,
  clocks,
  onAddClock,
  onRemoveClock,
  onResetClocks,
  onOpenSearch,
  onExitDocument,
}: WorkspaceTopBarProps) {
  return (
    <div className="no-print hidden h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E2E0D6] bg-[#FAF9F5] px-6 sm:px-10 md:flex">
      {/* Contextual Breadcrumb */}
      <nav
        aria-label="Workspace breadcrumb"
        className="flex min-w-0 items-center gap-2 text-xs text-[#565E50]"
      >
        {!selectedClient ? (
          <span className="font-medium text-[#343C2C]">Workspace</span>
        ) : activeDocument ? (
          <>
            <button
              type="button"
              onClick={onExitDocument}
              className="truncate text-[#565E50] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
            >
              {selectedClient.name}
            </button>
            <span aria-hidden="true" className="text-[#8D985D]">
              /
            </span>
            <button
              type="button"
              onClick={onExitDocument}
              className="whitespace-nowrap text-[#565E50] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer"
            >
              Documents
            </button>
            <span aria-hidden="true" className="text-[#8D985D]">
              /
            </span>
            <span className="truncate font-medium text-[#1F241D]">
              {activeDocument.title || 'Untitled Document'}
            </span>
          </>
        ) : (
          <>
            <span className="truncate font-medium text-[#1F241D]">
              {selectedClient.name}
            </span>
            <span aria-hidden="true" className="text-[#8D985D]">
              /
            </span>
            <span className="whitespace-nowrap text-[#565E50]">
              {activeTab === 'documents'
                ? 'Documents'
                : activeTab === 'notes'
                  ? 'Client Notes'
                  : 'Reminders'}
            </span>
          </>
        )}
      </nav>

      {/* Right Utility Cluster: Personal World Clock Space + Global Search */}
      <div className="flex shrink-0 items-center gap-3">
        <WorldClockSpace
          clocks={clocks}
          nowMs={nowMs}
          memberName={memberName}
          variant="desktop"
          onAddClock={onAddClock}
          onRemoveClock={onRemoveClock}
          onResetDefault={onResetClocks}
        />

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Open global search (Ctrl+K)"
          className="flex w-52 shrink-0 items-center justify-between gap-3 rounded border border-[#D5D2C6] bg-white px-3 py-1.5 text-xs text-[#6E7667] hover:border-[#343C2C] hover:text-[#1F241D] transition-colors duration-150 cursor-pointer lg:w-60"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Search className="h-3.5 w-3.5 text-[#5D6B42]" aria-hidden="true" />
            <span>Search workspace...</span>
          </span>
          <kbd className="rounded border border-[#E2E0D6] bg-[#FAF9F5] px-1.5 py-0.5 font-mono text-[10px] text-[#565E50]">
            Ctrl K
          </kbd>
        </button>
      </div>
    </div>
  );
}
