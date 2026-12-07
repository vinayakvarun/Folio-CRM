import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, Plus, RefreshCw, Search } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { AuthScreen } from './components/AuthScreen';
import { ClientHeader } from './components/ClientHeader';
import { ClientModal } from './components/ClientModal';
import { ClientNotesTab } from './components/ClientNotesTab';
import { ClientRemindersTab } from './components/ClientRemindersTab';
import { ClientTeamModal } from './components/ClientTeamModal';
import { CommandPalette } from './components/CommandPalette';
import { DocumentEditor } from './components/DocumentEditor';
import { DocumentsTab } from './components/DocumentsTab';
import { FolioLogo } from './components/FolioLogo';
import { ReminderAlertPopup } from './components/ReminderAlertPopup';
import { Sidebar } from './components/Sidebar';
import { SupabaseSetupScreen } from './components/SupabaseSetupScreen';
import { WorldClockSpace } from './components/WorldClockSpace';
import { WorkspaceEmptyState } from './components/WorkspaceEmptyState';
import { WorkspaceTopBar } from './components/WorkspaceTopBar';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { authService } from './services/authService';
import { dataService, STORAGE_KEY } from './services/dataService';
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
  ClientReminder,
  ClientReminderInput,
  DocumentCategory,
  UserProfile,
  WorkspaceTab,
} from './types/crm';
import {
  getDefaultDocumentPrefs,
  loadMemberDocumentPrefs,
  removeDocumentFromPrefs,
  sanitizeDocumentPrefs,
  saveMemberDocumentPrefs,
  toggleFavoriteDocument,
  togglePinnedDocument,
  type DocumentOrganizationPrefs,
} from './utils/documentOrganization';
import {
  buildClientPath,
  buildDocumentPath,
  buildRootPath,
  parseWorkspaceRoute,
  resolveEscapeBackAction,
  shouldHandleEscapeBack,
} from './utils/hashRoutes';
import {
  primeJingleAudio,
  startReminderJingleLoop,
  stopReminderJingleLoop,
} from './utils/jinglePlayer';
import {
  computeSnoozeIso,
  findDueRemindersForUser,
} from './utils/reminderHelpers';
import {
  canDeleteClient,
  mergeRealtimeRecord,
} from './utils/supabaseMappers';
import {
  addClockToSpace,
  getDefaultClockSpace,
  loadMemberClockSpace,
  removeClockFromSpace,
  sanitizeClockSpace,
  saveMemberClockSpace,
  type WorldClockCity,
} from './utils/worldClockHelpers';

type ClientModalState =
  | { open: false }
  | { open: true; mode: 'create' }
  | { open: true; mode: 'edit'; client: Client };

function isLocalPreviewAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

function seedLocalPreviewWorkspaceIfEmpty(): UserProfile {
  const adminUser: UserProfile = {
    id: 'preview-admin-1',
    fullName: 'Vinayak Varun',
    email: 'vinayakvarun.online@gmail.com',
    role: 'admin',
  };
  const memberUser: UserProfile = {
    id: 'preview-member-2',
    fullName: 'Elena Rostova',
    email: 'elena@studio.example',
    role: 'member',
  };

  try {
    const existingRaw = window.localStorage.getItem(STORAGE_KEY);
    if (!existingRaw) {
      const now = new Date().toISOString();
      const clientId = 'preview-client-1';
      const initialStore = {
        version: 1,
        companyName: '',
        teamProfiles: [adminUser, memberUser],
        assignments: {
          [clientId]: [adminUser.id],
        },
        clients: [
          {
            id: clientId,
            name: 'Northstar Architecture',
            status: 'Active',
            industry: 'Industrial Design',
            primaryContactName: 'Clara Vance',
            contactEmail: 'clara@northstar.example',
            tags: ['Retainer', 'Q4'],
            createdBy: adminUser.id,
            updatedBy: adminUser.id,
            updatedByName: adminUser.fullName,
            createdAt: now,
            updatedAt: now,
          },
        ],
        documents: [
          {
            id: 'preview-doc-1',
            clientId,
            title: 'Q4 Brand Strategy Brief',
            category: 'Brief',
            status: 'In Review',
            summary:
              'Scope, milestones, and creative direction for the Q4 architecture rollout.',
            tags: ['Strategy', 'Q4'],
            content:
              '<p>Scope, milestones, and creative direction for the Q4 architecture rollout.</p>',
            createdBy: adminUser.id,
            updatedBy: adminUser.id,
            updatedByName: adminUser.fullName,
            createdAt: now,
            updatedAt: now,
          },
        ],
        notes: [
          {
            id: 'preview-note-1',
            clientId,
            body: 'Kickoff call completed. Client approved Blood Orange palette direction.',
            authorName: adminUser.fullName,
            createdAt: now,
            updatedAt: now,
          },
        ],
        reminders: [],
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initialStore));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }

  return adminUser;
}

export default function App() {
  const supabaseReady = isSupabaseConfigured();
  const previewAutostart = !supabaseReady && isLocalPreviewAutostart();
  const workspaceReady = supabaseReady || previewAutostart;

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
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    previewAutostart ? seedLocalPreviewWorkspaceIfEmpty() : null,
  );

  const [companyName, setCompanyName] = useState('');
  const [teamProfiles, setTeamProfiles] = useState<UserProfile[]>([]);
  const [assignmentsByClient, setAssignmentsByClient] = useState<
    Record<string, string[]>
  >({});

  const [clients, setClients] = useState<Client[]>([]);
  const [allDocuments, setAllDocuments] = useState<ClientDocument[]>([]);
  const [allNotes, setAllNotes] = useState<ClientNote[]>([]);
  const [allReminders, setAllReminders] = useState<ClientReminder[]>([]);
  const [workspaceBootLoading, setWorkspaceBootLoading] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [assignTeamModalOpen, setAssignTeamModalOpen] = useState(false);
  const [refreshingApp, setRefreshingApp] = useState(false);

  const [clientModal, setClientModal] = useState<ClientModalState>({
    open: false,
  });

  // Personal per-member Clock Space (up to 3 live world clocks, defaults to India IST)
  const [memberClocks, setMemberClocks] = useState<WorldClockCity[]>(() =>
    getDefaultClockSpace(),
  );

  // Per-member document organization preferences (pinned & favorite documents)
  const [documentPrefs, setDocumentPrefs] =
    useState<DocumentOrganizationPrefs>(() => getDefaultDocumentPrefs());

  // Reminder clock & per-session acknowledgement tracking
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [acknowledgedReminderIds, setAcknowledgedReminderIds] = useState<
    Set<string>
  >(() => new Set());

  // Load each member's personal Clock Space & document prefs whenever the signed-in user changes
  useEffect(() => {
    if (!currentUser) {
      setMemberClocks(getDefaultClockSpace());
      setDocumentPrefs(getDefaultDocumentPrefs());
      return;
    }

    const localClocks = loadMemberClockSpace(currentUser.id);
    setMemberClocks(localClocks);

    const localDocPrefs = loadMemberDocumentPrefs(currentUser.id);
    setDocumentPrefs(localDocPrefs);

    if (!supabaseReady) return;
    let active = true;
    void authService.getUserClockSpace().then((remoteRaw) => {
      if (!active || !remoteRaw) return;
      const synced = saveMemberClockSpace(
        currentUser.id,
        sanitizeClockSpace(remoteRaw),
      );
      setMemberClocks(synced);
    });
    void authService.getUserDocumentPrefs().then((remoteRaw) => {
      if (!active || !remoteRaw) return;
      const synced = saveMemberDocumentPrefs(
        currentUser.id,
        sanitizeDocumentPrefs(remoteRaw),
      );
      setDocumentPrefs(synced);
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, supabaseReady]);

  // Prime Web Audio context on first user gesture so reminder jingle plays reliably
  useEffect(() => {
    const unlock = () => primeJingleAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Tick every 1 second while signed in so reminders trigger promptly at their scheduled time
  useEffect(() => {
    if (!currentUser) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentUser]);

  // Sync window title with custom company name
  useEffect(() => {
    document.title = companyName
      ? `${companyName} · Folio — Client CRM & Knowledgebase`
      : 'Folio — Client CRM & Knowledgebase';
  }, [companyName]);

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
        setAllReminders([]);
        setAssignmentsByClient({});
        setTeamProfiles([]);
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

  const clientReminders = useMemo(
    () =>
      selectedClientId
        ? allReminders
            .filter((rem) => rem.clientId === selectedClientId)
            .sort((a, b) => a.remindAt.localeCompare(b.remindAt))
        : [],
    [allReminders, selectedClientId],
  );

  const activeClientRemindersCount = useMemo(
    () => clientReminders.filter((rem) => !rem.completed).length,
    [clientReminders],
  );

  const selectedClientAssignedIds = useMemo(
    () => (selectedClientId ? assignmentsByClient[selectedClientId] ?? [] : []),
    [assignmentsByClient, selectedClientId],
  );

  const selectedClientAssignedMembers = useMemo(() => {
    const idSet = new Set(selectedClientAssignedIds);
    return teamProfiles.filter((member) => idSet.has(member.id));
  }, [teamProfiles, selectedClientAssignedIds]);

  const activeDocument = useMemo(
    () =>
      activeDocumentId
        ? allDocuments.find((doc) => doc.id === activeDocumentId) ?? null
        : null,
    [allDocuments, activeDocumentId],
  );

  // Due reminders strictly filtered to clients assigned to the currently signed-in user
  const dueAlerts = useMemo(
    () =>
      findDueRemindersForUser({
        userId: currentUser?.id,
        clients,
        reminders: allReminders,
        assignmentsByClient,
        nowMs,
        acknowledgedIds: acknowledgedReminderIds,
      }),
    [
      currentUser?.id,
      clients,
      allReminders,
      assignmentsByClient,
      nowMs,
      acknowledgedReminderIds,
    ],
  );

  // Play the jingle continuously on loop while any assigned due reminder awaits acknowledgement
  const hasDueAlerts = dueAlerts.length > 0;
  useEffect(() => {
    if (hasDueAlerts) {
      startReminderJingleLoop();
    } else {
      stopReminderJingleLoop();
    }
    return () => {
      stopReminderJingleLoop();
    };
  }, [hasDueAlerts]);

  const loadWorkspaceData = useCallback(async () => {
    setWorkspaceBootLoading(true);
    setAppError(null);
    try {
      const [
        clientList,
        docsList,
        notesList,
        settings,
        profiles,
        assignments,
        remindersList,
      ] = await Promise.all([
        dataService.listClients(),
        dataService.listAllDocuments(),
        dataService.listAllNotes(),
        dataService.getWorkspaceSettings(),
        dataService.listTeamProfiles(),
        dataService.listAllClientAssignments(),
        dataService.listAllReminders(),
      ]);
      setClients(clientList);
      setAllDocuments(docsList);
      setAllNotes(notesList);
      setCompanyName(settings.companyName);
      setTeamProfiles(profiles);
      setAssignmentsByClient(assignments);
      setAllReminders(remindersList);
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
    if (!workspaceReady || !currentUser) return;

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
          setAllReminders((prev) =>
            prev.filter((r) => r.clientId !== targetId),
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
      onWorkspaceSettingsChange: (settings) => {
        setCompanyName(settings.companyName);
      },
      onAssignmentsChange: () => {
        void dataService
          .listAllClientAssignments()
          .then((next) => setAssignmentsByClient(next))
          .catch(() => undefined);
      },
      onReminderChange: (eventType, reminder, deletedId) => {
        if (eventType === 'DELETE') {
          const targetId = deletedId ?? reminder?.id;
          if (!targetId) return;
          setAllReminders((prev) =>
            mergeRealtimeRecord(prev, 'DELETE', null, targetId),
          );
          return;
        }
        if (!reminder) return;
        setAllReminders((prev) =>
          mergeRealtimeRecord(prev, eventType, reminder),
        );
      },
    });

    return () => {
      unsubscribe?.();
    };
  }, [workspaceReady, currentUser, loadWorkspaceData]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette
  useEffect(() => {
    if (!workspaceReady || !currentUser) return;
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [workspaceReady, currentUser]);

  // Global Esc shortcut: close mobile drawer if open, otherwise go one page back
  // when no modal, popover, reminder alert, or dropdown menu is active
  useEffect(() => {
    if (!workspaceReady || !currentUser) return;

    const handleEscapeBack = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;

      if (mobileMenuOpen) {
        event.preventDefault();
        setMobileMenuOpen(false);
        return;
      }

      const hasDomOverlay = Boolean(
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"]',
        ),
      );
      const hasOpenOverlay =
        commandPaletteOpen ||
        clientModal.open ||
        assignTeamModalOpen ||
        hasDueAlerts ||
        hasDomOverlay;

      const targetEl = event.target as HTMLElement | null;
      const isInsideRichEditor = Boolean(targetEl?.closest('.folio-editor'));

      if (
        !shouldHandleEscapeBack({
          key: event.key,
          defaultPrevented: isInsideRichEditor ? false : event.defaultPrevented,
          isComposing: event.isComposing,
          hasModifierKey:
            event.altKey || event.ctrlKey || event.metaKey || event.shiftKey,
          hasOpenOverlay,
        })
      ) {
        return;
      }

      const historyState = window.history.state as { idx?: unknown } | null;
      const historyIndex =
        typeof historyState?.idx === 'number' ? historyState.idx : 0;
      const action = resolveEscapeBackAction(route, historyIndex);

      if (action.type === 'history-back') {
        event.preventDefault();
        void navigate(-1);
      } else if (action.type === 'navigate') {
        event.preventDefault();
        void navigate(action.path);
      }
    };

    window.addEventListener('keydown', handleEscapeBack);
    return () => window.removeEventListener('keydown', handleEscapeBack);
  }, [
    workspaceReady,
    currentUser,
    mobileMenuOpen,
    commandPaletteOpen,
    clientModal.open,
    assignTeamModalOpen,
    hasDueAlerts,
    route,
    navigate,
  ]);

  // Gate 1: Clear Setup Instruction Screen if Supabase env vars are missing
  if (!workspaceReady) {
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

  const isAdmin = currentUser.role === 'admin';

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

  const handleUpdateCompanyName = async (nextName: string) => {
    setAppError(null);
    try {
      const updated = await dataService.updateCompanyName(nextName);
      setCompanyName(updated.companyName);
    } catch (err) {
      setAppError(
        err instanceof Error ? err.message : 'Unable to save company name.',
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
    setAllReminders((prev) => prev.filter((rem) => rem.clientId !== clientId));
    setAssignmentsByClient((prev) => {
      const next = { ...prev };
      delete next[clientId];
      return next;
    });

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

  const handleSaveTeamAssignments = async (
    clientId: string,
    userIds: string[],
  ) => {
    const saved = await dataService.setClientAssignments(clientId, userIds);
    setAssignmentsByClient((prev) => ({
      ...prev,
      [clientId]: saved,
    }));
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
    persistDocumentPrefs(removeDocumentFromPrefs(documentPrefs, documentId));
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

  const handleCreateReminder = async (input: ClientReminderInput) => {
    if (!selectedClient) return;
    const created = await dataService.createReminder(selectedClient.id, input);
    setAllReminders((prev) => mergeRealtimeRecord(prev, 'INSERT', created));
    setNowMs(Date.now());
  };

  const handleToggleReminderComplete = async (
    reminderId: string,
    completed: boolean,
  ) => {
    if (completed && dueAlerts.length <= 1) {
      stopReminderJingleLoop();
    }
    const updated = await dataService.updateReminder(reminderId, { completed });
    setAllReminders((prev) => mergeRealtimeRecord(prev, 'UPDATE', updated));
    if (!completed) {
      setAcknowledgedReminderIds((prev) => {
        const next = new Set(prev);
        next.delete(reminderId);
        return next;
      });
    }
  };

  const handleSnoozeReminder = async (reminderId: string, minutes: number) => {
    if (dueAlerts.length <= 1) {
      stopReminderJingleLoop();
    }
    const nextIso = computeSnoozeIso(Date.now(), minutes);
    const updated = await dataService.updateReminder(reminderId, {
      remindAt: nextIso,
      completed: false,
    });
    setAllReminders((prev) => mergeRealtimeRecord(prev, 'UPDATE', updated));
    setAcknowledgedReminderIds((prev) => {
      const next = new Set(prev);
      next.delete(reminderId);
      return next;
    });
  };

  const handleDeleteReminder = async (reminderId: string) => {
    await dataService.deleteReminder(reminderId);
    setAllReminders((prev) => prev.filter((rem) => rem.id !== reminderId));
  };

  const handleDismissReminderPopup = (reminderId: string) => {
    if (dueAlerts.length <= 1) {
      stopReminderJingleLoop();
    }
    setAcknowledgedReminderIds((prev) => {
      const next = new Set(prev);
      next.add(reminderId);
      return next;
    });
  };

  const persistMemberClocks = (nextClocks: WorldClockCity[]) => {
    const saved = saveMemberClockSpace(currentUser.id, nextClocks);
    setMemberClocks(saved);
    if (supabaseReady) {
      void authService.saveUserClockSpace(saved);
    }
  };

  const handleAddWorldClock = (city: WorldClockCity) => {
    persistMemberClocks(addClockToSpace(memberClocks, city));
  };

  const handleRemoveWorldClock = (timeZone: string) => {
    persistMemberClocks(removeClockFromSpace(memberClocks, timeZone));
  };

  const persistDocumentPrefs = (nextPrefs: DocumentOrganizationPrefs) => {
    const saved = saveMemberDocumentPrefs(currentUser.id, nextPrefs);
    setDocumentPrefs(saved);
    if (supabaseReady) {
      void authService.saveUserDocumentPrefs(saved);
    }
  };

  const handleTogglePinDocument = (documentId: string) => {
    persistDocumentPrefs(togglePinnedDocument(documentPrefs, documentId));
  };

  const handleToggleFavoriteDocument = (documentId: string) => {
    persistDocumentPrefs(toggleFavoriteDocument(documentPrefs, documentId));
  };

  const handleChangeDocumentCategory = async (
    doc: ClientDocument,
    nextCategory: DocumentCategory,
  ) => {
    setAppError(null);
    try {
      await handlePersistDocument(doc.id, {
        title: doc.title,
        category: nextCategory,
        status: doc.status,
        summary: doc.summary,
        tags: doc.tags,
        content: doc.content,
      });
    } catch (err) {
      setAppError(
        err instanceof Error
          ? err.message
          : 'Unable to update document category.',
      );
    }
  };

  const handleResetWorldClocks = () => {
    persistMemberClocks(getDefaultClockSpace());
  };

  const handleJumpToClient = (clientId: string, openNotesTab = false) => {
    void navigate(
      buildClientPath(clientId, openNotesTab ? 'notes' : 'documents'),
    );
  };

  const handleJumpToDocument = (clientId: string, documentId: string) => {
    void navigate(buildDocumentPath(clientId, documentId));
  };

  const handleRefreshForUpdates = () => {
    if (refreshingApp) return;
    setRefreshingApp(true);

    // Revalidate the root HTML document against the server cache so freshly
    // deployed GitHub/Vercel updates load immediately without restarting the app.
    const revalidate = fetch(window.location.pathname || '/', {
      cache: 'reload',
    }).catch(() => undefined);

    void revalidate.finally(() => {
      window.location.reload();
    });
  };

  return (
    <div className="print-document-shell flex h-screen w-full flex-col overflow-hidden bg-[#FAF9F5] text-[#1F241D] md:flex-row">
      {/* Mobile Top Bar (48px) */}
      <div className="no-print flex h-12 shrink-0 items-center justify-between border-b border-[#262C20] bg-[#343C2C] px-3 text-[#FAF9F5] md:hidden">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#E5E7DF] hover:bg-[#414B37] cursor-pointer"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <FolioLogo size={22} className="shrink-0" />
          <span className="truncate font-[var(--font-display)] text-sm font-bold tracking-tight">
            {companyName || 'Folio'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <WorldClockSpace
            clocks={memberClocks}
            nowMs={nowMs}
            memberName={currentUser.fullName}
            variant="mobile"
            onAddClock={handleAddWorldClock}
            onRemoveClock={handleRemoveWorldClock}
            onResetDefault={handleResetWorldClocks}
          />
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
            onClick={handleRefreshForUpdates}
            disabled={refreshingApp}
            aria-label="Check for updates and refresh"
            title="Check for updates & refresh page"
            className="flex h-8 w-8 items-center justify-center rounded border border-[#46503B] bg-[#2B3224] text-[#E5E7DF] hover:bg-[#414B37] disabled:opacity-70 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshingApp ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => setClientModal({ open: true, mode: 'create' })}
            className="inline-flex items-center gap-1 rounded bg-[#C65C3B] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#E88A5B] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Collapsible Left Sidebar with Bold Company Name, Isometric Orange Logo, Status & Logout */}
      <Sidebar
        clients={clients}
        selectedClientId={selectedClientId}
        searchQuery={searchQuery}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        isOnline={isOnline}
        currentUser={currentUser}
        companyName={companyName}
        onUpdateCompanyName={handleUpdateCompanyName}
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
          nowMs={nowMs}
          memberName={currentUser.fullName}
          clocks={memberClocks}
          isRefreshing={refreshingApp}
          onAddClock={handleAddWorldClock}
          onRemoveClock={handleRemoveWorldClock}
          onResetClocks={handleResetWorldClocks}
          onOpenSearch={() => setCommandPaletteOpen(true)}
          onRefreshApp={handleRefreshForUpdates}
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
                remindersCount={activeClientRemindersCount}
                assignedMembers={selectedClientAssignedMembers}
                isAdmin={isAdmin}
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
                onAssignTeam={() => setAssignTeamModalOpen(true)}
              />

              {activeTab === 'documents' ? (
                <DocumentsTab
                  clientName={selectedClient.name}
                  documents={clientDocuments}
                  loading={false}
                  pinnedIds={documentPrefs.pinnedIds}
                  favoriteIds={documentPrefs.favoriteIds}
                  onNewDocument={() => void handleCreateNewDocument()}
                  onOpenDocument={(docId) =>
                    void navigate(buildDocumentPath(selectedClient.id, docId))
                  }
                  onChangeDocumentCategory={handleChangeDocumentCategory}
                  onTogglePinDocument={handleTogglePinDocument}
                  onToggleFavoriteDocument={handleToggleFavoriteDocument}
                  onDeleteDocument={handleDeleteDocument}
                />
              ) : activeTab === 'notes' ? (
                <ClientNotesTab
                  clientName={selectedClient.name}
                  notes={clientNotes}
                  loading={false}
                  onCreateNote={handleCreateNote}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                />
              ) : (
                <ClientRemindersTab
                  clientName={selectedClient.name}
                  reminders={clientReminders}
                  assignedMembers={selectedClientAssignedMembers}
                  isAdmin={isAdmin}
                  nowMs={nowMs}
                  onCreateReminder={handleCreateReminder}
                  onToggleComplete={handleToggleReminderComplete}
                  onDeleteReminder={handleDeleteReminder}
                  onOpenAssignTeam={() => setAssignTeamModalOpen(true)}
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

      {/* Admin Client-Team Assignment Modal */}
      {assignTeamModalOpen && selectedClient && isAdmin && (
        <ClientTeamModal
          client={selectedClient}
          teamProfiles={teamProfiles}
          initialAssignedIds={selectedClientAssignedIds}
          onClose={() => setAssignTeamModalOpen(false)}
          onSave={handleSaveTeamAssignments}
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

      {/* In-Screen Reminder Jingle Alert Popup (Strictly only for assigned team members) */}
      <ReminderAlertPopup
        dueAlerts={dueAlerts}
        onComplete={(id) => handleToggleReminderComplete(id, true)}
        onSnooze={handleSnoozeReminder}
        onDismiss={handleDismissReminderPopup}
        onOpenClient={(clientId) =>
          void navigate(buildClientPath(clientId, 'reminders'))
        }
      />
    </div>
  );
}
