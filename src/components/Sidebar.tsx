import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { Client, ClientStatus, UserProfile } from '../types/crm';
import {
  CLIENT_STATUS_ORDER,
  filterClients,
  groupClientsByStatus,
} from '../utils/crmHelpers';
import { FolioLogo } from './FolioLogo';

interface SidebarProps {
  clients: Client[];
  selectedClientId: string | null;
  searchQuery: string;
  collapsed: boolean;
  mobileOpen: boolean;
  isOnline: boolean;
  currentUser: UserProfile | null;
  companyName: string;
  onUpdateCompanyName: (name: string) => Promise<void>;
  onSearchChange: (query: string) => void;
  onSelectClient: (clientId: string) => void;
  onAddClient: () => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

function getClientInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function Sidebar({
  clients,
  selectedClientId,
  searchQuery,
  collapsed,
  mobileOpen,
  isOnline,
  currentUser,
  companyName,
  onUpdateCompanyName,
  onSearchChange,
  onSelectClient,
  onAddClient,
  onToggleCollapse,
  onCloseMobile,
  onSignOut,
}: SidebarProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<ClientStatus, boolean>
  >({
    Active: false,
    Onboarding: false,
    Archived: false,
  });

  const [editingCompany, setEditingCompany] = useState(false);
  const [companyDraft, setCompanyDraft] = useState(companyName);
  const [savingCompany, setSavingCompany] = useState(false);
  const companyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCompanyDraft(companyName);
  }, [companyName]);

  useEffect(() => {
    if (editingCompany) {
      companyInputRef.current?.focus();
      companyInputRef.current?.select();
    }
  }, [editingCompany]);

  const handleSaveCompany = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (savingCompany) return;
    setSavingCompany(true);
    try {
      await onUpdateCompanyName(companyDraft.trim());
      setEditingCompany(false);
    } finally {
      setSavingCompany(false);
    }
  };

  const filtered = filterClients(clients, searchQuery);
  const grouped = groupClientsByStatus(filtered);
  const visibleStatuses = CLIENT_STATUS_ORDER.filter(
    (status) => grouped[status].length > 0,
  );

  const toggleGroup = (status: ClientStatus) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [status]: !prev[status],
    }));
  };

  const handleSelect = (clientId: string) => {
    onSelectClient(clientId);
    onCloseMobile();
  };

  const handleAdd = () => {
    onAddClient();
    onCloseMobile();
  };

  const renderExpandedContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-[#343C2C] text-[#FAF9F5]">
      {/* Workspace Header: Bold Company Name above Folio & Isometric Sliced Orange Logo */}
      <div className="border-b border-[#46503B] px-4 py-3 shrink-0">
        {/* Bold Company Name Row directly above Folio */}
        <div className="mb-1.5">
          {editingCompany ? (
            <form
              onSubmit={(event) => void handleSaveCompany(event)}
              className="flex items-center gap-1"
            >
              <input
                ref={companyInputRef}
                type="text"
                value={companyDraft}
                maxLength={80}
                onChange={(event) => setCompanyDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setCompanyDraft(companyName);
                    setEditingCompany(false);
                  }
                }}
                placeholder="Company name..."
                aria-label="Company name"
                className="min-w-0 flex-1 rounded border border-[#C65C3B] bg-[#262C20] px-2 py-1 text-xs font-bold text-[#FAF9F5] placeholder:font-normal placeholder:text-[#9AA38C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={savingCompany}
                aria-label="Save company name"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#C65C3B] text-white hover:bg-[#E88A5B] transition-colors cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompanyDraft(companyName);
                  setEditingCompany(false);
                }}
                aria-label="Cancel editing company name"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          ) : companyName ? (
            <div className="group flex items-center justify-between gap-1.5">
              <span
                data-testid="sidebar-company-name"
                title={companyName}
                className="truncate font-[var(--font-display)] text-[14px] font-bold leading-tight tracking-tight text-[#FAF9F5]"
              >
                {companyName}
              </span>
              <button
                type="button"
                onClick={() => setEditingCompany(true)}
                aria-label="Edit company name"
                title="Edit company name"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#A9B29B] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors cursor-pointer"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditingCompany(true)}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-medium text-[#E88A5B] hover:bg-[#414B37] hover:text-[#F5E9D5] transition-colors cursor-pointer"
            >
              <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Add company name</span>
            </button>
          )}
        </div>

        {/* Folio Isometric Orange Brand Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FolioLogo size={24} className="shrink-0" />
            <span className="font-[var(--font-display)] text-[14px] font-semibold tracking-tight text-[#E5E7DF] whitespace-nowrap">
              Folio
            </span>
          </div>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="flex h-8 w-8 items-center justify-center rounded text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-8 w-8 items-center justify-center rounded text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Primary Action & Live Filter */}
      <div className="space-y-2.5 border-b border-[#46503B] p-3 shrink-0">
        <button
          type="button"
          onClick={handleAdd}
          className="flex w-full items-center justify-center gap-1.5 rounded bg-[#C65C3B] px-3 py-2 text-sm font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] transition-colors duration-150 whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Add Client</span>
        </button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9AA38C]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Filter clients..."
            aria-label="Filter clients"
            className="w-full rounded border border-[#46503B] bg-[#2B3224] py-1.5 pl-8 pr-7 text-xs text-[#FAF9F5] placeholder:text-[#9AA38C] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B] transition-colors duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear client filter"
              className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[#A9B29B] hover:text-[#FAF9F5] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Client Directory */}
      <nav
        aria-label="Client directory"
        className="sidebar-scroll flex-1 overflow-y-auto px-2 py-3"
      >
        {clients.length === 0 ? (
          <div className="px-2.5 py-6 text-left">
            <p className="text-xs font-medium text-[#E5E7DF]">No clients yet</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A9B29B]">
              Add your first client to organize documents and notes in one place.
            </p>
          </div>
        ) : visibleStatuses.length === 0 ? (
          <div className="px-2.5 py-6 text-left">
            <p className="text-xs font-medium text-[#E5E7DF]">
              No matching clients
            </p>
            <p className="mt-1 text-xs text-[#A9B29B]">
              Nothing matched &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="mt-2.5 text-xs font-medium text-[#E88A5B] hover:text-[#F5E9D5] underline underline-offset-2 cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleStatuses.map((status) => {
              const items = grouped[status];
              const isGroupCollapsed = collapsedGroups[status];

              return (
                <div key={status} data-testid={`sidebar-group-${status.toLowerCase()}`}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(status)}
                    aria-expanded={!isGroupCollapsed}
                    className="flex w-full items-center justify-between rounded px-2 py-1 text-xs font-medium text-[#B7C0A8] hover:bg-[#414B37]/70 hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 whitespace-nowrap">
                      {isGroupCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{status}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#9AA38C]">
                      {items.length}
                    </span>
                  </button>

                  {!isGroupCollapsed && (
                    <ul className="mt-1 space-y-0.5">
                      {items.map((client) => {
                        const isSelected = client.id === selectedClientId;
                        return (
                          <li key={client.id}>
                            <button
                              type="button"
                              onClick={() => handleSelect(client.id)}
                              aria-current={isSelected ? 'page' : undefined}
                              className={`flex w-full flex-col rounded px-2.5 py-2 text-left transition-colors duration-150 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#F5E9D5] text-[#1F241D]'
                                  : 'text-[#ECEEE7] hover:bg-[#414B37]'
                              }`}
                            >
                              <span
                                className={`truncate text-[13px] leading-snug ${
                                  isSelected ? 'font-semibold' : 'font-medium'
                                }`}
                              >
                                {client.name}
                              </span>
                              {client.industry && (
                                <span
                                  className={`mt-0.5 truncate text-[11px] ${
                                    isSelected
                                      ? 'text-[#565E50]'
                                      : 'text-[#A9B29B]'
                                  }`}
                                >
                                  {client.industry}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </nav>

      {/* Logged-in User, Connection Status & Logout Footer */}
      <div className="border-t border-[#46503B] px-3.5 py-3 shrink-0 space-y-2.5">
        <div
          role="status"
          aria-live="polite"
          data-testid="connection-status"
          className="flex items-center justify-between text-[11px]"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-[#B7C0A8]">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isOnline ? 'bg-[#8D985D]' : 'bg-[#C65C3B]'
              }`}
            />
            <span className={isOnline ? 'text-[#C7CEBD]' : 'text-[#E88A5B]'}>
              {isOnline ? 'Online' : 'Offline'}
            </span>
          </span>
          <span className="font-mono text-[10px] tabular-nums text-[#9AA38C]">
            {clients.length === 1 ? '1 client' : `${clients.length} clients`}
          </span>
        </div>

        {currentUser && (
          <div className="flex items-center justify-between gap-2 border-t border-[#46503B]/70 pt-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-medium text-[#FAF9F5]">
                  {currentUser.fullName}
                </p>
                {currentUser.role === 'admin' && (
                  <span className="text-[10px] font-mono text-[#E88A5B] shrink-0">
                    Admin
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-[10px] text-[#9AA38C]">
                {currentUser.email}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Log out"
              title="Log out"
              className="flex h-8 shrink-0 items-center gap-1 rounded px-2 text-xs text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (260px expanded / 52px collapsed rail) */}
      <aside
        aria-label="Workspace sidebar"
        data-collapsed={collapsed ? 'true' : 'false'}
        className={`no-print hidden md:flex md:flex-col md:shrink-0 border-r border-[#262C20] bg-[#343C2C] ${
          collapsed ? 'w-[52px]' : 'w-[260px]'
        }`}
      >
        {collapsed ? (
          <div className="flex h-full flex-col items-center bg-[#343C2C] py-3">
            <div
              title={companyName ? `${companyName} · Folio` : 'Folio'}
              className="mb-2 flex h-8 w-8 items-center justify-center"
            >
              <FolioLogo size={24} />
            </div>

            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="my-3 h-px w-6 bg-[#46503B]" aria-hidden="true" />

            <button
              type="button"
              onClick={onAddClient}
              aria-label="Add Client"
              title="Add Client"
              className="flex h-8 w-8 items-center justify-center rounded bg-[#C65C3B] text-white hover:bg-[#E88A5B] transition-colors duration-150 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="sidebar-scroll mt-3 flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1.5">
              {clients.map((client) => {
                const isSelected = client.id === selectedClientId;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => onSelectClient(client.id)}
                    aria-label={client.name}
                    aria-current={isSelected ? 'page' : undefined}
                    title={`${client.name} (${client.status})`}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded text-[11px] font-medium transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-[#F5E9D5] text-[#1F241D] font-semibold'
                        : 'bg-[#2B3224] text-[#D7DDD0] hover:bg-[#414B37]'
                    }`}
                  >
                    {getClientInitials(client.name)}
                  </button>
                );
              })}
            </div>

            <div className="my-2 h-px w-6 bg-[#46503B]" aria-hidden="true" />
            <div
              role="status"
              aria-label={isOnline ? 'Connection: Online' : 'Connection: Offline'}
              title={isOnline ? 'Online' : 'Offline'}
              className="flex h-7 w-7 items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isOnline ? 'bg-[#8D985D]' : 'bg-[#C65C3B]'
                }`}
              />
            </div>

            {currentUser && (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Log out"
                title={`Log out (${currentUser.fullName})`}
                className="mt-1 flex h-8 w-8 items-center justify-center rounded text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          renderExpandedContent(false)
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Client navigation"
        >
          <div
            className="fixed inset-0 bg-[#1F241D]/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[260px] max-w-[85vw] border-r border-[#262C20] bg-[#343C2C]">
            {renderExpandedContent(true)}
          </div>
        </div>
      )}
    </>
  );
}
