import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Plus, Search } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { AuthScreen } from './components/AuthScreen';
import { ClientHeader } from './components/ClientHeader';
import { ClientModal } from './components/ClientModal';
import { ClientNotesTab } from './components/ClientNotesTab';
import { CommandPalette } from './components/CommandPalette';
import { DocumentEditor } from './components/DocumentEditor';
import { DocumentsTab } from './components/DocumentsTab';
import { Sidebar } from './components/Sidebar';
import { SupabaseSetupScreen } from './components/SupabaseSetupScreen';
import { WorkspaceEmptyState } from './components/WorkspaceEmptyState';
import { WorkspaceTopBar } from './components/WorkspaceTopBar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { authService } from './services/authService';
import { dataService } from './services/dataService';
import {
  extractAssetIdsFromHtml,
  storageService,
} from './services/storageService';
import { isSupabaseConfigured } from './services/supabaseClient';
import type {
  Client,
  ClientDocument,
  ClientDocumentInput,
  ClientInput,
  ClientNote,
  UserProfile,
  WorkspaceTab,
} from './types/crm';
import {
  buildClientPath,
  buildDocumentPath,
  buildRootPath,
  parseWorkspaceRoute,
} from './utils/hashRoutes';
import {
  canDeleteClient,
  mergeRealtimeRecord,
} from './utils/supabaseMappers';

type ClientModalState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; client: Client };

export default function App() {
  const supabaseReady = isSupabaseConfigured();
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const navigate = useNavigate();

  const route = useMemo(
    () => parseWorkspaceRoute(location.pathname),
    [location.pathname],
  );
  const selectedClientId = route.clientId;
  const activeTab: WorkspaceTab = route.tab;
  const activeDocumentId = route.documentId;

  const [authChecking, setAuthChecking] = useState(supabaseReady);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [allDocuments, setAllDocuments] = useState<ClientDocument[]>([]);
  const [allNotes, setAllNotes] = useState<ClientNote[]>([]);
  const [workspaceBootLoading, setWorkspaceBootLoading] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [clientModal, setClientModal] = useState<ClientModalState>({
    open: false,
  });

  // 1. Check Supabase Auth session and listen for sign-in / sign-out transitions
  useEffect(() => {
    if (!supabaseReady) return;
    let active = true;

    void authService
      .getCurrentProfile()
      .then((profile) => {
        if (!active) return;
        setCurrentUser(profile);
        dataService.setCurrentUser?.(profile);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    const unsubscribe = authService.onAuthStateChange((profile) => {
      if (!active) return;
      setCurrentUser(profile);
      dataService.setCurrentUser?.(profile);
      if (!profile) {
        setClients([]);
        setAllDocuments([]);
        setAllNotes([]);
        void navigate(buildRootPath(), { replace: true });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [supabaseReady, navigate]);

  const selectedClient = useMemo(
    () => clients.find((client) => client.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  );

  const clientDocuments = useMemo(
    () =>
      selectedClientId
        ? allDocuments
            .filter((doc) => doc.clientId === selectedClientId)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : [],
    [allDocuments, selectedClientId],
  );

  const clientNotes = useMemo(
    () =>
      selectedClientId
        ? allNotes
            .filter((note) => note.clientId === selectedClientId)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [allNotes, selectedClientId],
  );

  const activeDocument = useMemo(
    () =>
      activeDocumentId
        ? allDocuments.find((doc) => doc.id === activeDocumentId) ?? null
        : null,
    [allDocuments, activeDocumentId],
  );

  const loadWorkspaceData = useCallback(async () => {
    setWorkspaceBootLoading(true);
    setAppError(null);
    try {
      const [clientList, docsList, notesList] = await Promise.all([
        dataService.listClients(),
        dataService.listAllDocuments(),
        dataService.listAllNotes(),
      ]);
      setClients(clientList);
      setAllDocuments(docsList);
      setAllNotes(notesList);
    } catch (err) {
      setAppError(
        err instanceof Error ? err.message : 'Unable to load workspace data.',
      );
    } finally {
      setWorkspaceBootLoading(false);
    }
  }, []);

  // Reconcile hash route once clients/documents are loaded or updated
  useEffect(() => {
    if (!currentUser || workspaceBootLoading) return;

    if (clients.length === 0) {
      if (location.pathname !== '/') {
        void navigate(buildRootPath(), { replace: true });
      }
      return;
    }

    const clientExists =
      selectedClientId !== null &&
      clients.some((client) => client.id === selectedClientId);

    if (!clientExists) {
      void navigate(buildClientPath(clients[0].id), { replace: true });
      return;
    }

    if (
      activeDocumentId &&
      !allDocuments.some(
        (doc) => doc.id === activeDocumentId && doc.clientId === selectedClientId,
      )
    ) {
      void navigate(buildClientPath(selectedClientId, 'documents'), {
        replace: true,
      });
    }
  }, [
    currentUser,
    workspaceBootLoading,
    clients,
    allDocuments,
    selectedClientId,
    activeDocumentId,
    location.pathname,
    navigate,
  ]);

  // 2. Load workspace data & subscribe to Supabase Realtime once authenticated
  useEffect(() => {
    if (!supabaseReady || !currentUser) return;

    dataService.setCurrentUser?.(currentUser);
    void loadWorkspaceData();

    const unsubscribe = dataService.subscribeToChanges?.({
      onClientChange: (eventType, client, clientNotesFromRow, deletedId) => {
        if (eventType === 'DELETE') {
          const targetId = deletedId ?? client?.id;
          if (!targetId) return;
          setClients((prev) =>
            mergeRealtimeRecord(prev, 'DELETE', null, targetId),
          );
          setAllNotes((prev) => prev.filter((n) => n.clientId !== targetId));
          setAllDocuments((prev) =>
            prev.filter((d) => d.clientId !== targetId),
          );
          return;
        }

        if (!client) return;
        setClients((prev) => mergeRealtimeRecord(prev, eventType, client));
        setAllNotes((prev) => {
          const others = prev.filter((n) => n.clientId !== client.id);
          return [...clientNotesFromRow, ...others].sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt),
          );
        });
      },
      onDocumentChange: (eventType, doc, deletedId) => {
        if (eventType === 'DELETE') {
          const targetId = deletedId ?? doc?.id;
          if (!targetId) return;
          setAllDocuments((prev) =>
            mergeRealtimeRecord(prev, 'DELETE', null, targetId),
          );
          return;
        }

        if (!doc) return;
        setAllDocuments((prev) => mergeRealtimeRecord(prev, eventType, doc));
      },
    });

    return () => {
      unsubscribe?.();
    };
  }, [supabaseReady, currentUser, loadWorkspaceData]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    if (!supabaseReady || !currentUser) return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [supabaseReady, currentUser]);

  // Gate 1: Clear Setup Instruction Screen if Supabase env vars are missing
  if (!supabaseReady) {
    return <SupabaseSetupScreen />;
  }

  // Gate 2: Checking active Supabase Auth session
  if (authChecking) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#FAF9F5] text-sm text-[#565E50]">
        Checking session...
      </div>
    );
  }

  // Gate 3: Blood Orange & Olive Login / Sign Up Screen
  if (!currentUser) {
    return (
      <AuthScreen
        onAuthenticated={(profile) => {
          setCurrentUser(profile);
          dataService.setCurrentUser?.(profile);
        }}
      />
    );
  }

  const handleSignOut = async () => {
    setAppError(null);
    try {
      await authService.signOut();
      setCurrentUser(null);
      dataService.setCurrentUser?.(null);
      void navigate(buildRootPath(), { replace: true });
    } catch (err) {
      setAppError(
        err instanceof Error ? err.message : 'Unable to log out right now.',
      );
    }
  };

  const handleSaveClient = async (input: ClientInput) => {
    if (clientModal.open && clientModal.mode === 'edit') {
      const updated = await dataService.updateClient(
        clientModal.client.id,
        input,
      );
      setClients((prev) => mergeRealtimeRecord(prev, 'UPDATE', updated));
      return;
    }

    const created = await dataService.createClient(input);
    setClients((prev) => mergeRealtimeRecord(prev, 'INSERT', created));
    void navigate(buildClientPath(created.id, 'documents'));
  };

  const handleDeleteClient = async (clientId: string) => {
    if (!canDeleteClient(currentUser.role)) {
      throw new Error('Only administrators can permanently delete clients.');
    }

    const docsToRemove = allDocuments.filter((d) => d.clientId === clientId);
    const assetIds = docsToRemove.flatMap((d) =>
      extractAssetIdsFromHtml(d.content),
    );

    await dataService.deleteClient(clientId);

    setAllDocuments((prev) => prev.filter((doc) => doc.clientId !== clientId));
    setAllNotes((prev) => prev.filter((note) => note.clientId !== clientId));

    const remaining = clients.filter((item) => item.id !== clientId);
    setClients(remaining);
    if (selectedClientId === clientId) {
      void navigate(
        remaining.length > 0
          ? buildClientPath(remaining[0].id, 'documents')
          : buildRootPath(),
        { replace: true },
      );
    }

    await Promise.all(
      assetIds.map((assetId) =>
        storageService.deleteImage(assetId).catch(() => undefined),
      ),
    );
  };

  const handleCreateNewDocument = async () => {
    if (!selectedClient) return;
    setAppError(null);
    try {
      const created = await dataService.createDocument(selectedClient.id, {
        title: 'Untitled Document',
        category: 'General',
        status: 'Draft',
        summary: '',
        tags: [],
        content: '',
      });
      setAllDocuments((prev) => mergeRealtimeRecord(prev, 'INSERT', created));
      void navigate(buildDocumentPath(selectedClient.id, created.id));
    } catch (err) {
      setAppError(
        err instanceof Error ? err.message : 'Unable to create document.',
      );
    }
  };

  const handlePersistDocument = async (
    documentId: string,
    input: ClientDocumentInput,
  ): Promise<ClientDocument> => {
    const updated = await dataService.updateDocument(documentId, input);
    setAllDocuments((prev) => mergeRealtimeRecord(prev, 'UPDATE', updated));
    return updated;
  };

  const handleDeleteDocument = async (documentId: string) => {
    const targetDoc = allDocuments.find((doc) => doc.id === documentId);
    const assetIds = targetDoc
      ? extractAssetIdsFromHtml(targetDoc.content)
      : [];

    await dataService.deleteDocument(documentId);
    setAllDocuments((prev) => prev.filter((doc) => doc.id !== documentId));
    if (activeDocumentId === documentId && selectedClientId) {
      void navigate(buildClientPath(selectedClientId, 'documents'), {
        replace: true,
      });
    }

    await Promise.all(
      assetIds.map((assetId) =>
        storageService.deleteImage(assetId).catch(() => undefined),
      ),
    );
  };

  const handleCreateNote = async (body: string) => {
    if (!selectedClient) return;
    const created = await dataService.createNote(selectedClient.id, body);
    setAllNotes((prev) => [created, ...prev]);
  };

  const handleUpdateNote = async (noteId: string, body: string) => {
    const updated = await dataService.updateNote(noteId, body);
    setAllNotes((prev) =>
      prev.map((note) => (note.id === updated.id ? updated : note)),
    );
  };

  const handleDeleteNote = async (noteId: string) => {
    await dataService.deleteNote(noteId);
    setAllNotes((prev) => prev.filter((note) => note.id !== noteId));
  };

  const handleJumpToClient = (clientId: string, openNotesTab = false) => {
    void navigate(buildClientPath(clientId, openNotesTab ? 'notes' : 'documents'));
  };

  const handleJumpToDocument = (clientId: string, documentId: string) => {
    void navigate(buildDocumentPath(clientId, documentId));
  };

  return (
    <div className="print-document-shell flex h-screen w-full flex-col overflow-hidden bg-[#FAF9F5] text-[#1F241D] md:flex-row">
      {/* Mobile Top Bar (48px) */}
      <div className="no-print flex h-12 shrink-0 items-center justify-between border-b border-[#262C20] bg-[#343C2C] px-3 text-[#FAF9F5] md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded text-[#E5E7DF] hover:bg-[#414B37] cursor-pointer"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="font-[var(--font-display)] text-sm font-semibold tracking-tight">
            Folio
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Open global search"
            className="flex h-8 w-8 items-center justify-center rounded border border-[#46503B] bg-[#2B3224] text-[#E5E7DF] hover:bg-[#414B37] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setClientModal({ open: true, mode: 'create' })}
            className="inline-flex items-center gap-1 rounded bg-[#C65C3B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#E88A5B] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Client</span>
          </button>
        </div>
      </div>

      {/* Collapsible Left Sidebar with Online/Offline Status, User & Logout */}
      <Sidebar
        clients={clients}
        selectedClientId={selectedClientId}
        searchQuery={searchQuery}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        isOnline={isOnline}
        currentUser={currentUser}
        onSearchChange={setSearchQuery}
        onSelectClient={(id) => {
          void navigate(buildClientPath(id, 'documents'));
        }}
        onAddClient={() => setClientModal({ open: true, mode: 'create' })}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSignOut={() => void handleSignOut()}
      />

      {/* Right Column: Minimal Top Bar + Scrollable Main Workspace */}
      <div className="print-document-column flex min-w-0 flex-1 flex-col overflow-hidden">
        <WorkspaceTopBar
          selectedClient={selectedClient}
          activeTab={activeTab}
          activeDocument={activeDocument}
          onOpenSearch={() => setCommandPaletteOpen(true)}
          onExitDocument={() => {
            if (selectedClientId) {
              void navigate(buildClientPath(selectedClientId, 'documents'));
            }
          }}
        />

        <main className="workspace-scroll print-document-main flex-1 overflow-y-auto bg-[#FAF9F5]">
          {appError && (
            <div
              role="alert"
              className="no-print border-b border-[#C65C3B]/40 bg-[#F5E9D5] px-6 py-2.5 text-xs text-[#8E3B21]"
            >
              {appError}
            </div>
          )}

          {workspaceBootLoading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#565E50]">
              Loading workspace...
            </div>
          ) : !selectedClient ? (
            <WorkspaceEmptyState
              hasClients={clients.length > 0}
              onAddClient={() => setClientModal({ open: true, mode: 'create' })}
            />
          ) : activeDocument ? (
            <DocumentEditor
              key={activeDocument.id}
              document={activeDocument}
              clientName={selectedClient.name}
              onBack={() =>
                void navigate(buildClientPath(selectedClient.id, 'documents'))
              }
              onPersistDocument={handlePersistDocument}
              onDeleteDocument={handleDeleteDocument}
            />
          ) : (
            <div className="min-h-full pb-12">
              <ClientHeader
                client={selectedClient}
                activeTab={activeTab}
                documentsCount={clientDocuments.length}
                notesCount={clientNotes.length}
                onTabChange={(nextTab) =>
                  void navigate(buildClientPath(selectedClient.id, nextTab))
                }
                onEditClient={() =>
                  setClientModal({
                    open: true,
                    mode: 'edit',
                    client: selectedClient,
                  })
                }
              />

              {activeTab === 'documents' ? (
                <DocumentsTab
                  clientName={selectedClient.name}
                  documents={clientDocuments}
                  loading={false}
                  onNewDocument={() => void handleCreateNewDocument()}
                  onOpenDocument={(docId) =>
                    void navigate(buildDocumentPath(selectedClient.id, docId))
                  }
                  onDeleteDocument={handleDeleteDocument}
                />
              ) : (
                <ClientNotesTab
                  clientName={selectedClient.name}
                  notes={clientNotes}
                  loading={false}
                  onCreateNote={handleCreateNote}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Client Create / Edit Modal (Delete Client restricted to admin role) */}
      {clientModal.open && (
        <ClientModal
          mode={clientModal.mode}
          initialClient={
            clientModal.mode === 'edit' ? clientModal.client : null
          }
          canDelete={canDeleteClient(currentUser.role)}
          onClose={() => setClientModal({ open: false })}
          onSave={handleSaveClient}
          onDelete={
            clientModal.mode === 'edit' ? handleDeleteClient : undefined
          }
        />
      )}

      {/* Global Ctrl+K Command Palette */}
      {commandPaletteOpen && (
        <CommandPalette
          clients={clients}
          documents={allDocuments}
          notes={allNotes}
          onClose={() => setCommandPaletteOpen(false)}
          onSelectClient={handleJumpToClient}
          onSelectDocument={handleJumpToDocument}
        />
      )}
    </div>
  );
}
