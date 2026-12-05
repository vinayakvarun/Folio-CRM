export type ClientStatus = 'Active' | 'Onboarding' | 'Archived';

export type DocumentCategory =
  | 'Proposal'
  | 'Brief'
  | 'Contract'
  | 'SOP'
  | 'Meeting Notes'
  | 'General';

export type DocumentStatus = 'Draft' | 'In Review' | 'Final';

export type WorkspaceTab = 'documents' | 'notes' | 'reminders';

export type UserRole = 'member' | 'admin';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface WorkspaceSettings {
  companyName: string;
}

export interface ClientReminder {
  id: string;
  clientId: string;
  title: string;
  note: string;
  remindAt: string;
  completed: boolean;
  createdBy?: string | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientReminderInput {
  title: string;
  note: string;
  remindAt: string;
}

export interface Client {
  id: string;
  name: string;
  status: ClientStatus;
  industry: string;
  primaryContactName: string;
  contactEmail: string;
  tags: string[];
  createdBy?: string | null;
  updatedBy?: string | null;
  updatedByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientInput {
  name: string;
  status: ClientStatus;
  industry: string;
  primaryContactName: string;
  contactEmail: string;
  tags: string[];
}

export interface ClientDocument {
  id: string;
  clientId: string;
  title: string;
  category: DocumentCategory;
  status: DocumentStatus;
  summary: string;
  tags: string[];
  /** TipTap HTML document body */
  content: string;
  createdBy?: string | null;
  updatedBy?: string | null;
  updatedByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientDocumentInput {
  title: string;
  category: DocumentCategory;
  status: DocumentStatus;
  summary: string;
  tags?: string[];
  content?: string;
}

export interface ClientNote {
  id: string;
  clientId: string;
  body: string;
  authorName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientValidationErrors {
  name?: string;
  contactEmail?: string;
}

export interface DocumentValidationErrors {
  title?: string;
}

export interface StoredImageAsset {
  assetId: string;
  url: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export interface ClientSearchMatch {
  id: string;
  kind: 'client' | 'client-note';
  clientId: string;
  clientName: string;
  clientStatus: ClientStatus;
  noteId?: string;
  matchField: string;
  snippet: string;
}

export interface DocumentSearchMatch {
  id: string;
  documentId: string;
  clientId: string;
  clientName: string;
  title: string;
  category: DocumentCategory;
  status: DocumentStatus;
  matchField: string;
  snippet: string;
  updatedAt: string;
}

export interface GlobalSearchResults {
  clients: ClientSearchMatch[];
  documents: DocumentSearchMatch[];
  totalCount: number;
}
