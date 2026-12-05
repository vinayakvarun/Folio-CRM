import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Client,
  ClientDocument,
  ClientDocumentInput,
  ClientInput,
  ClientNote,
  ClientReminder,
  ClientReminderInput,
  UserProfile,
  WorkspaceSettings,
} from '../types/crm';
import {
  normalizeTags,
  validateClientInput,
  validateDocumentInput,
  validateNoteBody,
} from '../utils/crmHelpers';
import {
  canDeleteClient,
  mapClientRow,
  mapDocumentRow,
  mapProfileRow,
  type RealtimeEventType,
  type SupabaseClientRow,
  type SupabaseDocumentRow,
  type SupabaseNoteEntry,
  type SupabaseProfileRow,
} from '../utils/supabaseMappers';
import { getSupabaseClient } from './supabaseClient';

/**
 * Storage contract mirroring Web Storage (localStorage) so unit tests
 * and non-browser environments can inject an in-memory adapter cleanly.
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface RealtimeSubscriptionHandlers {
  onClientChange: (
    eventType: RealtimeEventType,
    client: Client | null,
    notes: ClientNote[],
    deletedId?: string,
  ) => void;
  onDocumentChange: (
    eventType: RealtimeEventType,
    document: ClientDocument | null,
    deletedId?: string,
  ) => void;
  onWorkspaceSettingsChange?: (settings: WorkspaceSettings) => void;
  onAssignmentsChange?: () => void;
  onReminderChange?: (
    eventType: RealtimeEventType,
    reminder: ClientReminder | null,
    deletedId?: string,
  ) => void;
}

/**
 * Unified async repository interface implemented by both the Supabase
 * PostgreSQL adapter (Phase 3 production) and the local storage adapter
 * (unit tests / offline fallback).
 */
export interface DataService {
  setCurrentUser?(user: UserProfile | null): void;
  listClients(): Promise<Client[]>;
  getClient(id: string): Promise<Client | null>;
  createClient(input: ClientInput): Promise<Client>;
  updateClient(id: string, input: ClientInput): Promise<Client>;
  deleteClient(id: string): Promise<void>;

  listAllDocuments(): Promise<ClientDocument[]>;
  listDocuments(clientId: string): Promise<ClientDocument[]>;
  getDocument(id: string): Promise<ClientDocument | null>;
  createDocument(
    clientId: string,
    input: ClientDocumentInput,
  ): Promise<ClientDocument>;
  updateDocument(
    id: string,
    input: ClientDocumentInput,
  ): Promise<ClientDocument>;
  deleteDocument(id: string): Promise<void>;
  searchDocumentsFullText?(query: string): Promise<ClientDocument[]>;

  listAllNotes(): Promise<ClientNote[]>;
  listNotes(clientId: string): Promise<ClientNote[]>;
  createNote(clientId: string, body: string): Promise<ClientNote>;
  updateNote(id: string, body: string): Promise<ClientNote>;
  deleteNote(id: string): Promise<void>;

  getWorkspaceSettings(): Promise<WorkspaceSettings>;
  updateCompanyName(companyName: string): Promise<WorkspaceSettings>;

  listTeamProfiles(): Promise<UserProfile[]>;
  listAllClientAssignments(): Promise<Record<string, string[]>>;
  setClientAssignments(clientId: string, userIds: string[]): Promise<string[]>;

  listAllReminders(): Promise<ClientReminder[]>;
  createReminder(
    clientId: string,
    input: ClientReminderInput,
  ): Promise<ClientReminder>;
  updateReminder(
    id: string,
    patch: Partial<
      Pick<ClientReminder, 'title' | 'note' | 'remindAt' | 'completed'>
    >,
  ): Promise<ClientReminder>;
  deleteReminder(id: string): Promise<void>;

  subscribeToChanges?(handlers: RealtimeSubscriptionHandlers): () => void;
}

interface LocalStoreSchemaV1 {
  version: 1;
  clients: Client[];
  documents: ClientDocument[];
  notes: ClientNote[];
  companyName?: string;
  teamProfiles?: UserProfile[];
  assignments?: Record<string, string[]>;
  reminders?: ClientReminder[];
}

export const STORAGE_KEY = 'folio_crm_store_v1';

function createEmptyStore(): LocalStoreSchemaV1 {
  return {
    version: 1,
    clients: [],
    documents: [],
    notes: [],
    companyName: '',
    teamProfiles: [],
    assignments: {},
    reminders: [],
  };
}

function createId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function resolveDefaultStorage(): StorageLike {
  try {
    if (
      typeof globalThis.localStorage !== 'undefined' &&
      globalThis.localStorage !== null
    ) {
      const probeKey = '__folio_storage_probe__';
      globalThis.localStorage.setItem(probeKey, '1');
      globalThis.localStorage.removeItem(probeKey);
      return globalThis.localStorage;
    }
  } catch {
    // Fall back to in-memory storage if storage is blocked
  }
  return createMemoryStorage();
}

function normalizeStoredDocument(doc: ClientDocument): ClientDocument {
  return {
    ...doc,
    tags: Array.isArray(doc.tags) ? [...doc.tags] : [],
    content: typeof doc.content === 'string' ? doc.content : '',
    summary: typeof doc.summary === 'string' ? doc.summary : '',
  };
}

function readStore(storage: StorageLike): LocalStoreSchemaV1 {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) {
    return createEmptyStore();
  }

  try {
    const parsed = JSON.parse(raw) as Partial<LocalStoreSchemaV1>;
    if (
      parsed &&
      parsed.version === 1 &&
      Array.isArray(parsed.clients) &&
      Array.isArray(parsed.documents) &&
      Array.isArray(parsed.notes)
    ) {
      return {
        version: 1,
        clients: parsed.clients,
        documents: parsed.documents.map((doc) => normalizeStoredDocument(doc)),
        notes: parsed.notes,
        companyName:
          typeof parsed.companyName === 'string' ? parsed.companyName : '',
        teamProfiles: Array.isArray(parsed.teamProfiles)
          ? parsed.teamProfiles
          : [],
        assignments:
          parsed.assignments && typeof parsed.assignments === 'object'
            ? parsed.assignments
            : {},
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      };
    }
  } catch {
    // Corrupted payload falls back to a clean empty store without crashing
  }

  return createEmptyStore();
}

function writeStore(storage: StorageLike, store: LocalStoreSchemaV1): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(store));
}

export function createLocalStorageDataService(
  storage: StorageLike = resolveDefaultStorage(),
): DataService {
  let activeUser: UserProfile | null = null;

  return {
    setCurrentUser(user: UserProfile | null): void {
      activeUser = user;
    },

    async listClients(): Promise<Client[]> {
      const store = readStore(storage);
      return store.clients.map((client) => ({ ...client, tags: [...client.tags] }));
    },

    async getClient(id: string): Promise<Client | null> {
      const store = readStore(storage);
      const found = store.clients.find((client) => client.id === id);
      return found ? { ...found, tags: [...found.tags] } : null;
    },

    async createClient(input: ClientInput): Promise<Client> {
      const errors = validateClientInput(input);
      if (errors.name || errors.contactEmail) {
        throw new Error(errors.name ?? errors.contactEmail ?? 'Invalid client input.');
      }

      const now = new Date().toISOString();
      const client: Client = {
        id: createId(),
        name: input.name.trim(),
        status: input.status,
        industry: input.industry.trim(),
        primaryContactName: input.primaryContactName.trim(),
        contactEmail: input.contactEmail.trim(),
        tags: normalizeTags(input.tags),
        createdBy: activeUser?.id ?? null,
        updatedBy: activeUser?.id ?? null,
        updatedByName: activeUser?.fullName ?? null,
        createdAt: now,
        updatedAt: now,
      };

      const store = readStore(storage);
      store.clients.push(client);
      writeStore(storage, store);

      return { ...client, tags: [...client.tags] };
    },

    async updateClient(id: string, input: ClientInput): Promise<Client> {
      const errors = validateClientInput(input);
      if (errors.name || errors.contactEmail) {
        throw new Error(errors.name ?? errors.contactEmail ?? 'Invalid client input.');
      }

      const store = readStore(storage);
      const index = store.clients.findIndex((client) => client.id === id);
      if (index === -1) {
        throw new Error(`Client not found: ${id}`);
      }

      const existing = store.clients[index];
      const updated: Client = {
        ...existing,
        name: input.name.trim(),
        status: input.status,
        industry: input.industry.trim(),
        primaryContactName: input.primaryContactName.trim(),
        contactEmail: input.contactEmail.trim(),
        tags: normalizeTags(input.tags),
        updatedBy: activeUser?.id ?? existing.updatedBy ?? null,
        updatedByName: activeUser?.fullName ?? existing.updatedByName ?? null,
        updatedAt: new Date().toISOString(),
      };

      store.clients[index] = updated;
      writeStore(storage, store);

      return { ...updated, tags: [...updated.tags] };
    },

    async deleteClient(id: string): Promise<void> {
      const store = readStore(storage);
      store.clients = store.clients.filter((client) => client.id !== id);
      store.documents = store.documents.filter((doc) => doc.clientId !== id);
      store.notes = store.notes.filter((note) => note.clientId !== id);
      store.reminders = (store.reminders ?? []).filter(
        (rem) => rem.clientId !== id,
      );
      if (store.assignments && id in store.assignments) {
        const nextAssignments = { ...store.assignments };
        delete nextAssignments[id];
        store.assignments = nextAssignments;
      }
      writeStore(storage, store);
    },

    async listAllDocuments(): Promise<ClientDocument[]> {
      const store = readStore(storage);
      return store.documents
        .slice()
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((doc) => normalizeStoredDocument(doc));
    },

    async listDocuments(clientId: string): Promise<ClientDocument[]> {
      const store = readStore(storage);
      return store.documents
        .filter((doc) => doc.clientId === clientId)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((doc) => normalizeStoredDocument(doc));
    },

    async getDocument(id: string): Promise<ClientDocument | null> {
      const store = readStore(storage);
      const found = store.documents.find((doc) => doc.id === id);
      return found ? normalizeStoredDocument(found) : null;
    },

    async createDocument(
      clientId: string,
      input: ClientDocumentInput,
    ): Promise<ClientDocument> {
      const errors = validateDocumentInput(input);
      if (errors.title) {
        throw new Error(errors.title);
      }

      const store = readStore(storage);
      if (!store.clients.some((client) => client.id === clientId)) {
        throw new Error(`Cannot create document for unknown client: ${clientId}`);
      }

      const now = new Date().toISOString();
      const doc: ClientDocument = {
        id: createId(),
        clientId,
        title: input.title.trim(),
        category: input.category,
        status: input.status,
        summary: input.summary.trim(),
        tags: normalizeTags(input.tags ?? []),
        content: typeof input.content === 'string' ? input.content : '',
        createdBy: activeUser?.id ?? null,
        updatedBy: activeUser?.id ?? null,
        updatedByName: activeUser?.fullName ?? null,
        createdAt: now,
        updatedAt: now,
      };

      store.documents.push(doc);
      writeStore(storage, store);

      return normalizeStoredDocument(doc);
    },

    async updateDocument(
      id: string,
      input: ClientDocumentInput,
    ): Promise<ClientDocument> {
      const errors = validateDocumentInput(input);
      if (errors.title) {
        throw new Error(errors.title);
      }

      const store = readStore(storage);
      const index = store.documents.findIndex((doc) => doc.id === id);
      if (index === -1) {
        throw new Error(`Document not found: ${id}`);
      }

      const existing = store.documents[index];
      const updated: ClientDocument = {
        ...existing,
        title: input.title.trim(),
        category: input.category,
        status: input.status,
        summary: input.summary.trim(),
        tags: input.tags !== undefined ? normalizeTags(input.tags) : existing.tags,
        content:
          input.content !== undefined ? input.content : existing.content,
        updatedBy: activeUser?.id ?? existing.updatedBy ?? null,
        updatedByName: activeUser?.fullName ?? existing.updatedByName ?? null,
        updatedAt: new Date().toISOString(),
      };

      store.documents[index] = updated;
      writeStore(storage, store);

      return normalizeStoredDocument(updated);
    },

    async deleteDocument(id: string): Promise<void> {
      const store = readStore(storage);
      store.documents = store.documents.filter((doc) => doc.id !== id);
      writeStore(storage, store);
    },

    async listAllNotes(): Promise<ClientNote[]> {
      const store = readStore(storage);
      return store.notes
        .slice()
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((note) => ({ ...note }));
    },

    async listNotes(clientId: string): Promise<ClientNote[]> {
      const store = readStore(storage);
      return store.notes
        .filter((note) => note.clientId === clientId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((note) => ({ ...note }));
    },

    async createNote(clientId: string, body: string): Promise<ClientNote> {
      const error = validateNoteBody(body);
      if (error) {
        throw new Error(error);
      }

      const store = readStore(storage);
      if (!store.clients.some((client) => client.id === clientId)) {
        throw new Error(`Cannot create note for unknown client: ${clientId}`);
      }

      const now = new Date().toISOString();
      const note: ClientNote = {
        id: createId(),
        clientId,
        body: body.trim(),
        authorName: activeUser?.fullName ?? null,
        createdAt: now,
        updatedAt: now,
      };

      store.notes.push(note);
      writeStore(storage, store);

      return { ...note };
    },

    async updateNote(id: string, body: string): Promise<ClientNote> {
      const error = validateNoteBody(body);
      if (error) {
        throw new Error(error);
      }

      const store = readStore(storage);
      const index = store.notes.findIndex((note) => note.id === id);
      if (index === -1) {
        throw new Error(`Note not found: ${id}`);
      }

      const existing = store.notes[index];
      const updated: ClientNote = {
        ...existing,
        body: body.trim(),
        updatedAt: new Date().toISOString(),
      };

      store.notes[index] = updated;
      writeStore(storage, store);

      return { ...updated };
    },

    async deleteNote(id: string): Promise<void> {
      const store = readStore(storage);
      store.notes = store.notes.filter((note) => note.id !== id);
      writeStore(storage, store);
    },

    async getWorkspaceSettings(): Promise<WorkspaceSettings> {
      const store = readStore(storage);
      return { companyName: (store.companyName ?? '').trim() };
    },

    async updateCompanyName(companyName: string): Promise<WorkspaceSettings> {
      const store = readStore(storage);
      const clean = companyName.trim().slice(0, 80);
      store.companyName = clean;
      writeStore(storage, store);
      return { companyName: clean };
    },

    async listTeamProfiles(): Promise<UserProfile[]> {
      const store = readStore(storage);
      const profiles = [...(store.teamProfiles ?? [])];
      if (activeUser && !profiles.some((p) => p.id === activeUser?.id)) {
        profiles.unshift(activeUser);
      }
      return profiles.sort((a, b) => a.fullName.localeCompare(b.fullName));
    },

    async listAllClientAssignments(): Promise<Record<string, string[]>> {
      const store = readStore(storage);
      const result: Record<string, string[]> = {};
      for (const [clientId, ids] of Object.entries(store.assignments ?? {})) {
        result[clientId] = Array.isArray(ids) ? [...ids] : [];
      }
      return result;
    },

    async setClientAssignments(
      clientId: string,
      userIds: string[],
    ): Promise<string[]> {
      if (activeUser && activeUser.role !== 'admin') {
        throw new Error('Only administrators can assign team members to clients.');
      }
      const store = readStore(storage);
      const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
      store.assignments = {
        ...(store.assignments ?? {}),
        [clientId]: uniqueIds,
      };
      writeStore(storage, store);
      return uniqueIds;
    },

    async listAllReminders(): Promise<ClientReminder[]> {
      const store = readStore(storage);
      return [...(store.reminders ?? [])].sort((a, b) =>
        a.remindAt.localeCompare(b.remindAt),
      );
    },

    async createReminder(
      clientId: string,
      input: ClientReminderInput,
    ): Promise<ClientReminder> {
      const title = input.title.trim();
      if (!title) {
        throw new Error('Reminder title is required.');
      }
      if (!input.remindAt || Number.isNaN(Date.parse(input.remindAt))) {
        throw new Error('A valid reminder date and time are required.');
      }

      const store = readStore(storage);
      const now = new Date().toISOString();
      const created: ClientReminder = {
        id: createId(),
        clientId,
        title,
        note: input.note.trim(),
        remindAt: new Date(input.remindAt).toISOString(),
        completed: false,
        createdBy: activeUser?.id ?? null,
        createdByName: activeUser?.fullName ?? null,
        createdAt: now,
        updatedAt: now,
      };
      store.reminders = [...(store.reminders ?? []), created];
      writeStore(storage, store);
      return { ...created };
    },

    async updateReminder(
      id: string,
      patch: Partial<
        Pick<ClientReminder, 'title' | 'note' | 'remindAt' | 'completed'>
      >,
    ): Promise<ClientReminder> {
      const store = readStore(storage);
      const reminders = [...(store.reminders ?? [])];
      const idx = reminders.findIndex((r) => r.id === id);
      if (idx === -1) {
        throw new Error(`Reminder not found: ${id}`);
      }
      const existing = reminders[idx];
      const updated: ClientReminder = {
        ...existing,
        title:
          patch.title !== undefined
            ? patch.title.trim() || existing.title
            : existing.title,
        note: patch.note !== undefined ? patch.note.trim() : existing.note,
        remindAt:
          patch.remindAt !== undefined
            ? new Date(patch.remindAt).toISOString()
            : existing.remindAt,
        completed:
          patch.completed !== undefined ? patch.completed : existing.completed,
        updatedAt: new Date().toISOString(),
      };
      reminders[idx] = updated;
      store.reminders = reminders;
      writeStore(storage, store);
      return { ...updated };
    },

    async deleteReminder(id: string): Promise<void> {
      const store = readStore(storage);
      store.reminders = (store.reminders ?? []).filter((r) => r.id !== id);
      writeStore(storage, store);
    },
  };
}

/**
 * Production Phase 3 Supabase PostgreSQL + Realtime DataService.
 */
export function createSupabaseDataService(
  supabase: SupabaseClient,
): DataService {
  let activeUser: UserProfile | null = null;
  const profilesCache = new Map<string, UserProfile>();

  const refreshProfiles = async (): Promise<void> => {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, email, role');
    if (!data) return;
    for (const row of data as SupabaseProfileRow[]) {
      const profile = mapProfileRow(row);
      profilesCache.set(profile.id, profile);
    }
  };

  const ensureProfileLoaded = async (
    userId: string | null | undefined,
  ): Promise<void> => {
    if (!userId || profilesCache.has(userId)) return;
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .eq('id', userId)
      .maybeSingle();
    if (data) {
      const profile = mapProfileRow(data as SupabaseProfileRow);
      profilesCache.set(profile.id, profile);
    }
  };

  const getActiveUserId = async (): Promise<string | null> => {
    if (activeUser?.id) return activeUser.id;
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  };

  const readClientRow = async (
    clientId: string,
  ): Promise<SupabaseClientRow | null> => {
    const { data, error } = await supabase
      .from('clients')
      .select(
        'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
      )
      .eq('id', clientId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    return (data as SupabaseClientRow | null) ?? null;
  };

  return {
    setCurrentUser(user: UserProfile | null): void {
      activeUser = user;
      if (user) {
        profilesCache.set(user.id, user);
      }
    },

    async listClients(): Promise<Client[]> {
      await refreshProfiles();
      const { data, error } = await supabase
        .from('clients')
        .select(
          'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
        )
        .order('name', { ascending: true });

      if (error) {
        throw new Error(error.message);
      }

      return ((data ?? []) as SupabaseClientRow[]).map(
        (row) => mapClientRow(row, profilesCache).client,
      );
    },

    async getClient(id: string): Promise<Client | null> {
      const row = await readClientRow(id);
      if (!row) return null;
      await ensureProfileLoaded(row.updated_by ?? row.created_by);
      return mapClientRow(row, profilesCache).client;
    },

    async createClient(input: ClientInput): Promise<Client> {
      const errors = validateClientInput(input);
      if (errors.name || errors.contactEmail) {
        throw new Error(errors.name ?? errors.contactEmail ?? 'Invalid client input.');
      }

      const userId = await getActiveUserId();
      const { data, error } = await supabase
        .from('clients')
        .insert({
          name: input.name.trim(),
          status: input.status,
          industry: input.industry.trim(),
          contact_name: input.primaryContactName.trim(),
          contact_email: input.contactEmail.trim(),
          tags: normalizeTags(input.tags),
          notes: [],
          created_by: userId,
          updated_by: userId,
        })
        .select(
          'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'Unable to create client.');
      }

      await ensureProfileLoaded(userId);
      return mapClientRow(data as SupabaseClientRow, profilesCache).client;
    },

    async updateClient(id: string, input: ClientInput): Promise<Client> {
      const errors = validateClientInput(input);
      if (errors.name || errors.contactEmail) {
        throw new Error(errors.name ?? errors.contactEmail ?? 'Invalid client input.');
      }

      const userId = await getActiveUserId();
      const { data, error } = await supabase
        .from('clients')
        .update({
          name: input.name.trim(),
          status: input.status,
          industry: input.industry.trim(),
          contact_name: input.primaryContactName.trim(),
          contact_email: input.contactEmail.trim(),
          tags: normalizeTags(input.tags),
          updated_by: userId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select(
          'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'Unable to update client.');
      }

      await ensureProfileLoaded(userId);
      return mapClientRow(data as SupabaseClientRow, profilesCache).client;
    },

    async deleteClient(id: string): Promise<void> {
      if (activeUser && !canDeleteClient(activeUser.role)) {
        throw new Error('Only administrators can permanently delete clients.');
      }

      const { error } = await supabase.from('clients').delete().eq('id', id);
      if (error) {
        throw new Error(error.message);
      }
    },

    async listAllDocuments(): Promise<ClientDocument[]> {
      await refreshProfiles();
      const { data, error } = await supabase
        .from('documents')
        .select(
          'id, client_id, title, category, status, summary, content, tags, created_by, updated_by, created_at, updated_at',
        )
        .order('updated_at', { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      return ((data ?? []) as SupabaseDocumentRow[]).map((row) =>
        mapDocumentRow(row, profilesCache),
      );
    },

    async listDocuments(clientId: string): Promise<ClientDocument[]> {
      await refreshProfiles();
      const { data, error } = await supabase
        .from('documents')
        .select(
          'id, client_id, title, category, status, summary, content, tags, created_by, updated_by, created_at, updated_at',
        )
        .eq('client_id', clientId)
        .order('updated_at', { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      return ((data ?? []) as SupabaseDocumentRow[]).map((row) =>
        mapDocumentRow(row, profilesCache),
      );
    },

    async getDocument(id: string): Promise<ClientDocument | null> {
      const { data, error } = await supabase
        .from('documents')
        .select(
          'id, client_id, title, category, status, summary, content, tags, created_by, updated_by, created_at, updated_at',
        )
        .eq('id', id)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }
      if (!data) return null;

      const row = data as SupabaseDocumentRow;
      await ensureProfileLoaded(row.updated_by ?? row.created_by);
      return mapDocumentRow(row, profilesCache);
    },

    async createDocument(
      clientId: string,
      input: ClientDocumentInput,
    ): Promise<ClientDocument> {
      const errors = validateDocumentInput(input);
      if (errors.title) {
        throw new Error(errors.title);
      }

      const userId = await getActiveUserId();
      const { data, error } = await supabase
        .from('documents')
        .insert({
          client_id: clientId,
          title: input.title.trim(),
          category: input.category,
          status: input.status,
          summary: input.summary.trim(),
          content: typeof input.content === 'string' ? input.content : '',
          tags: normalizeTags(input.tags ?? []),
          created_by: userId,
          updated_by: userId,
        })
        .select(
          'id, client_id, title, category, status, summary, content, tags, created_by, updated_by, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'Unable to create document.');
      }

      await ensureProfileLoaded(userId);
      return mapDocumentRow(data as SupabaseDocumentRow, profilesCache);
    },

    async updateDocument(
      id: string,
      input: ClientDocumentInput,
    ): Promise<ClientDocument> {
      const errors = validateDocumentInput(input);
      if (errors.title) {
        throw new Error(errors.title);
      }

      const userId = await getActiveUserId();
      const updatePayload: Record<string, unknown> = {
        title: input.title.trim(),
        category: input.category,
        status: input.status,
        summary: input.summary.trim(),
        updated_by: userId,
        updated_at: new Date().toISOString(),
      };

      if (input.tags !== undefined) {
        updatePayload.tags = normalizeTags(input.tags);
      }
      if (input.content !== undefined) {
        updatePayload.content = input.content;
      }

      const { data, error } = await supabase
        .from('documents')
        .update(updatePayload)
        .eq('id', id)
        .select(
          'id, client_id, title, category, status, summary, content, tags, created_by, updated_by, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        throw new Error(error?.message ?? 'Unable to update document.');
      }

      await ensureProfileLoaded(userId);
      return mapDocumentRow(data as SupabaseDocumentRow, profilesCache);
    },

    async deleteDocument(id: string): Promise<void> {
      const { error } = await supabase.from('documents').delete().eq('id', id);
      if (error) {
        throw new Error(error.message);
      }
    },

    async searchDocumentsFullText(query: string): Promise<ClientDocument[]> {
      const trimmed = query.trim();
      if (!trimmed) return [];

      const { data, error } = await supabase
        .from('documents')
        .select(
          'id, client_id, title, category, status, summary, content, tags, created_by, updated_by, created_at, updated_at',
        )
        .textSearch('search_vector', trimmed, {
          type: 'websearch',
          config: 'english',
        })
        .order('updated_at', { ascending: false })
        .limit(40);

      if (error || !data) {
        return [];
      }

      return (data as SupabaseDocumentRow[]).map((row) =>
        mapDocumentRow(row, profilesCache),
      );
    },

    async listAllNotes(): Promise<ClientNote[]> {
      const { data, error } = await supabase
        .from('clients')
        .select(
          'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
        );

      if (error) {
        throw new Error(error.message);
      }

      const allNotes: ClientNote[] = [];
      for (const row of (data ?? []) as SupabaseClientRow[]) {
        const mapped = mapClientRow(row, profilesCache);
        allNotes.push(...mapped.notes);
      }

      return allNotes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async listNotes(clientId: string): Promise<ClientNote[]> {
      const row = await readClientRow(clientId);
      if (!row) return [];
      return mapClientRow(row, profilesCache).notes;
    },

    async createNote(clientId: string, body: string): Promise<ClientNote> {
      const validationError = validateNoteBody(body);
      if (validationError) {
        throw new Error(validationError);
      }

      const row = await readClientRow(clientId);
      if (!row) {
        throw new Error(`Client not found: ${clientId}`);
      }

      const existingNotes = mapClientRow(row, profilesCache).notes;
      const now = new Date().toISOString();
      const newNote: ClientNote = {
        id: createId(),
        clientId,
        body: body.trim(),
        authorName: activeUser?.fullName ?? null,
        createdAt: now,
        updatedAt: now,
      };

      const serializedNotes: SupabaseNoteEntry[] = [
        {
          id: newNote.id,
          body: newNote.body,
          authorName: newNote.authorName,
          createdAt: newNote.createdAt,
          updatedAt: newNote.updatedAt,
        },
        ...existingNotes.map((n) => ({
          id: n.id,
          body: n.body,
          authorName: n.authorName,
          createdAt: n.createdAt,
          updatedAt: n.updatedAt,
        })),
      ];

      const userId = await getActiveUserId();
      const { error } = await supabase
        .from('clients')
        .update({
          notes: serializedNotes,
          updated_by: userId,
          updated_at: now,
        })
        .eq('id', clientId);

      if (error) {
        throw new Error(error.message);
      }

      return newNote;
    },

    async updateNote(id: string, body: string): Promise<ClientNote> {
      const validationError = validateNoteBody(body);
      if (validationError) {
        throw new Error(validationError);
      }

      const { data, error: listError } = await supabase
        .from('clients')
        .select(
          'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
        );

      if (listError) {
        throw new Error(listError.message);
      }

      for (const row of (data ?? []) as SupabaseClientRow[]) {
        const notes = mapClientRow(row, profilesCache).notes;
        const target = notes.find((n) => n.id === id);
        if (!target) continue;

        const now = new Date().toISOString();
        const updatedNote: ClientNote = {
          ...target,
          body: body.trim(),
          updatedAt: now,
        };

        const serializedNotes: SupabaseNoteEntry[] = notes.map((n) =>
          n.id === id
            ? {
                id: updatedNote.id,
                body: updatedNote.body,
                authorName: updatedNote.authorName,
                createdAt: updatedNote.createdAt,
                updatedAt: updatedNote.updatedAt,
              }
            : {
                id: n.id,
                body: n.body,
                authorName: n.authorName,
                createdAt: n.createdAt,
                updatedAt: n.updatedAt,
              },
        );

        const userId = await getActiveUserId();
        const { error: updateError } = await supabase
          .from('clients')
          .update({
            notes: serializedNotes,
            updated_by: userId,
            updated_at: now,
          })
          .eq('id', row.id);

        if (updateError) {
          throw new Error(updateError.message);
        }

        return updatedNote;
      }

      throw new Error(`Note not found: ${id}`);
    },

    async deleteNote(id: string): Promise<void> {
      const { data, error: listError } = await supabase
        .from('clients')
        .select(
          'id, name, status, industry, contact_name, contact_email, tags, notes, created_by, updated_by, created_at, updated_at',
        );

      if (listError) {
        throw new Error(listError.message);
      }

      for (const row of (data ?? []) as SupabaseClientRow[]) {
        const notes = mapClientRow(row, profilesCache).notes;
        if (!notes.some((n) => n.id === id)) continue;

        const remaining: SupabaseNoteEntry[] = notes
          .filter((n) => n.id !== id)
          .map((n) => ({
            id: n.id,
            body: n.body,
            authorName: n.authorName,
            createdAt: n.createdAt,
            updatedAt: n.updatedAt,
          }));

        const userId = await getActiveUserId();
        const { error: updateError } = await supabase
          .from('clients')
          .update({
            notes: remaining,
            updated_by: userId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', row.id);

        if (updateError) {
          throw new Error(updateError.message);
        }
        return;
      }
    },

    async getWorkspaceSettings(): Promise<WorkspaceSettings> {
      const localFallback = createLocalStorageDataService();
      const { data, error } = await supabase
        .from('workspace_settings')
        .select('company_name')
        .eq('id', 'default')
        .maybeSingle();

      if (error) {
        return localFallback.getWorkspaceSettings();
      }
      const name =
        typeof (data as { company_name?: string } | null)?.company_name ===
        'string'
          ? (data as { company_name: string }).company_name.trim()
          : '';
      await localFallback.updateCompanyName(name);
      return { companyName: name };
    },

    async updateCompanyName(companyName: string): Promise<WorkspaceSettings> {
      const clean = companyName.trim().slice(0, 80);
      const localFallback = createLocalStorageDataService();
      await localFallback.updateCompanyName(clean);

      const userId = await getActiveUserId();
      const { error } = await supabase.from('workspace_settings').upsert(
        {
          id: 'default',
          company_name: clean,
          updated_by: userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

      if (error) {
        const msg = error.message.toLowerCase();
        if (
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          msg.includes('workspace_settings')
        ) {
          return { companyName: clean };
        }
        throw new Error(error.message);
      }

      return { companyName: clean };
    },

    async listTeamProfiles(): Promise<UserProfile[]> {
      await refreshProfiles();
      return Array.from(profilesCache.values()).sort((a, b) =>
        a.fullName.localeCompare(b.fullName),
      );
    },

    async listAllClientAssignments(): Promise<Record<string, string[]>> {
      const localFallback = createLocalStorageDataService();
      const { data, error } = await supabase
        .from('client_assignments')
        .select('client_id, user_id');

      if (error) {
        return localFallback.listAllClientAssignments();
      }

      const grouped: Record<string, string[]> = {};
      for (const row of (data ?? []) as Array<{
        client_id: string;
        user_id: string;
      }>) {
        if (!grouped[row.client_id]) {
          grouped[row.client_id] = [];
        }
        if (!grouped[row.client_id].includes(row.user_id)) {
          grouped[row.client_id].push(row.user_id);
        }
      }
      return grouped;
    },

    async setClientAssignments(
      clientId: string,
      userIds: string[],
    ): Promise<string[]> {
      if (activeUser && activeUser.role !== 'admin') {
        throw new Error('Only administrators can assign team members to clients.');
      }

      const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
      const localFallback = createLocalStorageDataService();
      localFallback.setCurrentUser?.(activeUser);

      const { error: deleteErr } = await supabase
        .from('client_assignments')
        .delete()
        .eq('client_id', clientId);

      if (deleteErr) {
        const msg = deleteErr.message.toLowerCase();
        if (
          deleteErr.code === '42P01' ||
          deleteErr.code === 'PGRST205' ||
          msg.includes('client_assignments')
        ) {
          return localFallback.setClientAssignments(clientId, uniqueIds);
        }
        throw new Error(deleteErr.message);
      }

      if (uniqueIds.length > 0) {
        const userId = await getActiveUserId();
        const { error: insertErr } = await supabase
          .from('client_assignments')
          .insert(
            uniqueIds.map((uid) => ({
              client_id: clientId,
              user_id: uid,
              assigned_by: userId,
            })),
          );
        if (insertErr) {
          throw new Error(insertErr.message);
        }
      }

      await localFallback.setClientAssignments(clientId, uniqueIds);
      return uniqueIds;
    },

    async listAllReminders(): Promise<ClientReminder[]> {
      const localFallback = createLocalStorageDataService();
      const { data, error } = await supabase
        .from('reminders')
        .select(
          'id, client_id, title, note, remind_at, completed, created_by, created_by_name, created_at, updated_at',
        )
        .order('remind_at', { ascending: true });

      if (error) {
        return localFallback.listAllReminders();
      }

      return ((data ?? []) as Array<{
        id: string;
        client_id: string;
        title: string;
        note: string | null;
        remind_at: string;
        completed: boolean;
        created_by: string | null;
        created_by_name: string | null;
        created_at: string;
        updated_at: string;
      }>).map((row) => ({
        id: row.id,
        clientId: row.client_id,
        title: row.title,
        note: row.note ?? '',
        remindAt: row.remind_at,
        completed: Boolean(row.completed),
        createdBy: row.created_by,
        createdByName: row.created_by_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    },

    async createReminder(
      clientId: string,
      input: ClientReminderInput,
    ): Promise<ClientReminder> {
      const title = input.title.trim();
      if (!title) {
        throw new Error('Reminder title is required.');
      }
      if (!input.remindAt || Number.isNaN(Date.parse(input.remindAt))) {
        throw new Error('A valid reminder date and time are required.');
      }

      const localFallback = createLocalStorageDataService();
      localFallback.setCurrentUser?.(activeUser);

      const userId = await getActiveUserId();
      const { data, error } = await supabase
        .from('reminders')
        .insert({
          client_id: clientId,
          title,
          note: input.note.trim(),
          remind_at: new Date(input.remindAt).toISOString(),
          completed: false,
          created_by: userId,
          created_by_name: activeUser?.fullName ?? null,
        })
        .select(
          'id, client_id, title, note, remind_at, completed, created_by, created_by_name, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        const msg = (error?.message ?? '').toLowerCase();
        if (
          error?.code === '42P01' ||
          error?.code === 'PGRST205' ||
          msg.includes('reminders')
        ) {
          return localFallback.createReminder(clientId, input);
        }
        throw new Error(error?.message ?? 'Unable to create reminder.');
      }

      const row = data as {
        id: string;
        client_id: string;
        title: string;
        note: string | null;
        remind_at: string;
        completed: boolean;
        created_by: string | null;
        created_by_name: string | null;
        created_at: string;
        updated_at: string;
      };

      return {
        id: row.id,
        clientId: row.client_id,
        title: row.title,
        note: row.note ?? '',
        remindAt: row.remind_at,
        completed: Boolean(row.completed),
        createdBy: row.created_by,
        createdByName: row.created_by_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    },

    async updateReminder(
      id: string,
      patch: Partial<
        Pick<ClientReminder, 'title' | 'note' | 'remindAt' | 'completed'>
      >,
    ): Promise<ClientReminder> {
      const localFallback = createLocalStorageDataService();
      const updatePayload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (patch.title !== undefined) updatePayload.title = patch.title.trim();
      if (patch.note !== undefined) updatePayload.note = patch.note.trim();
      if (patch.remindAt !== undefined) {
        updatePayload.remind_at = new Date(patch.remindAt).toISOString();
      }
      if (patch.completed !== undefined) {
        updatePayload.completed = patch.completed;
      }

      const { data, error } = await supabase
        .from('reminders')
        .update(updatePayload)
        .eq('id', id)
        .select(
          'id, client_id, title, note, remind_at, completed, created_by, created_by_name, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        const msg = (error?.message ?? '').toLowerCase();
        if (
          error?.code === '42P01' ||
          error?.code === 'PGRST205' ||
          msg.includes('reminders')
        ) {
          return localFallback.updateReminder(id, patch);
        }
        throw new Error(error?.message ?? 'Unable to update reminder.');
      }

      const row = data as {
        id: string;
        client_id: string;
        title: string;
        note: string | null;
        remind_at: string;
        completed: boolean;
        created_by: string | null;
        created_by_name: string | null;
        created_at: string;
        updated_at: string;
      };

      return {
        id: row.id,
        clientId: row.client_id,
        title: row.title,
        note: row.note ?? '',
        remindAt: row.remind_at,
        completed: Boolean(row.completed),
        createdBy: row.created_by,
        createdByName: row.created_by_name,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    },

    async deleteReminder(id: string): Promise<void> {
      const localFallback = createLocalStorageDataService();
      const { error } = await supabase.from('reminders').delete().eq('id', id);
      if (error) {
        const msg = error.message.toLowerCase();
        if (
          error.code === '42P01' ||
          error.code === 'PGRST205' ||
          msg.includes('reminders')
        ) {
          await localFallback.deleteReminder(id);
          return;
        }
        throw new Error(error.message);
      }
    },

    subscribeToChanges(handlers: RealtimeSubscriptionHandlers): () => void {
      const channel = supabase
        .channel('folio-workspace-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'clients' },
          (payload) => {
            const eventType = payload.eventType as RealtimeEventType;
            if (eventType === 'DELETE') {
              const deletedId = (payload.old as { id?: string } | null)?.id;
              handlers.onClientChange('DELETE', null, [], deletedId);
              return;
            }

            const row = payload.new as SupabaseClientRow | null;
            if (!row?.id) return;
            void ensureProfileLoaded(row.updated_by ?? row.created_by).then(
              () => {
                const mapped = mapClientRow(row, profilesCache);
                handlers.onClientChange(
                  eventType,
                  mapped.client,
                  mapped.notes,
                );
              },
            );
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'documents' },
          (payload) => {
            const eventType = payload.eventType as RealtimeEventType;
            if (eventType === 'DELETE') {
              const deletedId = (payload.old as { id?: string } | null)?.id;
              handlers.onDocumentChange('DELETE', null, deletedId);
              return;
            }

            const row = payload.new as SupabaseDocumentRow | null;
            if (!row?.id) return;
            void ensureProfileLoaded(row.updated_by ?? row.created_by).then(
              () => {
                const doc = mapDocumentRow(row, profilesCache);
                handlers.onDocumentChange(eventType, doc);
              },
            );
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'workspace_settings' },
          (payload) => {
            const row = payload.new as { company_name?: string } | null;
            if (row && typeof row.company_name === 'string') {
              handlers.onWorkspaceSettingsChange?.({
                companyName: row.company_name.trim(),
              });
            }
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'client_assignments' },
          () => {
            handlers.onAssignmentsChange?.();
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'reminders' },
          (payload) => {
            const eventType = payload.eventType as RealtimeEventType;
            if (eventType === 'DELETE') {
              const deletedId = (payload.old as { id?: string } | null)?.id;
              handlers.onReminderChange?.('DELETE', null, deletedId);
              return;
            }
            const row = payload.new as {
              id?: string;
              client_id?: string;
              title?: string;
              note?: string | null;
              remind_at?: string;
              completed?: boolean;
              created_by?: string | null;
              created_by_name?: string | null;
              created_at?: string;
              updated_at?: string;
            } | null;
            if (!row?.id || !row.client_id || !row.title || !row.remind_at) {
              return;
            }
            handlers.onReminderChange?.(eventType, {
              id: row.id,
              clientId: row.client_id,
              title: row.title,
              note: row.note ?? '',
              remindAt: row.remind_at,
              completed: Boolean(row.completed),
              createdBy: row.created_by ?? null,
              createdByName: row.created_by_name ?? null,
              createdAt: row.created_at ?? new Date().toISOString(),
              updatedAt: row.updated_at ?? new Date().toISOString(),
            });
          },
        )
        .subscribe();

      return () => {
        void supabase.removeChannel(channel);
      };
    },
  };
}

function createActiveDataService(): DataService {
  const supabase = getSupabaseClient();
  if (supabase) {
    return createSupabaseDataService(supabase);
  }
  return createLocalStorageDataService();
}

export const dataService: DataService = createActiveDataService();
