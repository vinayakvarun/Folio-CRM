import { Plus } from 'lucide-react';

interface WorkspaceEmptyStateProps {
  hasClients: boolean;
  onAddClient: () => void;
}

export function WorkspaceEmptyState({
  hasClients,
  onAddClient,
}: WorkspaceEmptyStateProps) {
  return (
    <div className="flex h-full items-center justify-center px-6 py-12 sm:px-10">
      <div className="w-full max-w-xl">
        <p className="text-xs font-medium text-[#5D6B42]">
          Client Directory &amp; Knowledgebase
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#1F241D] sm:text-3xl [text-wrap:balance]">
          {hasClients
            ? 'Select a client from the sidebar'
            : 'Start your workspace by adding a client'}
        </h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#565E50]">
          {hasClients
            ? 'Choose an account on the left to review its documents and notes, or create a new client profile.'
            : 'Folio starts completely blank—no sample accounts or placeholder files. Add your first client to track status, primary contacts, documents, and timestamped notes.'}
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={onAddClient}
            className="inline-flex items-center gap-2 rounded bg-[#C65C3B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{hasClients ? 'Add Client' : 'Add Your First Client'}</span>
          </button>
        </div>

        {!hasClients && (
          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-[#E2E0D6] pt-6 sm:grid-cols-3">
            <div>
              <h2 className="text-xs font-semibold text-[#343C2C]">
                01. Accounts
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                Group clients across Active, Onboarding, and Archived with live
                filtering and tags.
              </p>
            </div>
            <div>
              <h2 className="text-xs font-semibold text-[#343C2C]">
                02. Documents
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                Keep structured draft records for proposals, briefs, contracts,
                and SOPs per client.
              </p>
            </div>
            <div>
              <h2 className="text-xs font-semibold text-[#343C2C]">
                03. Notes
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                Log chronological, timestamped call notes and account decisions
                stored locally.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
