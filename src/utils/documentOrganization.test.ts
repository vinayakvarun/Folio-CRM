import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClientDocument } from '../types/crm';
import {
  countPinnedAndFavoritesForClient,
  getDefaultDocumentPrefs,
  groupDocumentsIntoSections,
  removeDocumentFromPrefs,
  sanitizeDocumentPrefs,
  toggleFavoriteDocument,
  togglePinnedDocument,
} from './documentOrganization';

function makeDoc(
  id: string,
  title: string,
  category: ClientDocument['category'],
): ClientDocument {
  const now = '2026-12-07T10:00:00.000Z';
  return {
    id,
    clientId: 'client-1',
    title,
    category,
    status: 'Draft',
    summary: '',
    tags: [],
    content: '',
    createdAt: now,
    updatedAt: now,
  };
}

test('togglePinnedDocument, toggleFavoriteDocument, and removeDocumentFromPrefs update IDs cleanly', () => {
  let prefs = getDefaultDocumentPrefs();
  prefs = togglePinnedDocument(prefs, 'doc-1');
  assert.deepEqual(prefs.pinnedIds, ['doc-1']);

  prefs = toggleFavoriteDocument(prefs, 'doc-1');
  prefs = toggleFavoriteDocument(prefs, 'doc-2');
  assert.deepEqual(prefs.favoriteIds, ['doc-2', 'doc-1']);

  prefs = togglePinnedDocument(prefs, 'doc-1');
  assert.deepEqual(prefs.pinnedIds, []);
  assert.deepEqual(prefs.favoriteIds, ['doc-2', 'doc-1']);

  prefs = removeDocumentFromPrefs(prefs, 'doc-2');
  assert.deepEqual(prefs.favoriteIds, ['doc-1']);
});

test('sanitizeDocumentPrefs deduplicates and strips invalid entries', () => {
  const cleaned = sanitizeDocumentPrefs({
    pinnedIds: ['doc-a', ' doc-a ', '', 42, 'doc-b'],
    favoriteIds: ['doc-c', null, 'doc-c'],
  });
  assert.deepEqual(cleaned, {
    pinnedIds: ['doc-a', 'doc-b'],
    favoriteIds: ['doc-c'],
  });
});

test('groupDocumentsIntoSections separates Pinned, Favorites, and assigned categories into distinct fields', () => {
  const docs = [
    makeDoc('d1', 'Q4 Proposal', 'Proposal'),
    makeDoc('d2', 'Onboarding SOP', 'SOP'),
    makeDoc('d3', 'Weekly Sync', 'Meeting Notes'),
    makeDoc('d4', 'Master Contract', 'Contract'),
    makeDoc('d5', 'Quick Scratchpad', 'General'),
  ];

  const prefs = {
    pinnedIds: ['d2'],
    favoriteIds: ['d2', 'd4'],
  };

  const allSections = groupDocumentsIntoSections(docs, prefs, 'all');
  assert.deepEqual(
    allSections.map((s) => ({
      kind: s.kind,
      title: s.title,
      ids: s.documents.map((d) => d.id),
    })),
    [
      { kind: 'pinned', title: 'Pinned', ids: ['d2'] },
      { kind: 'favorites', title: 'Favorites', ids: ['d4'] },
      { kind: 'category', title: 'Proposal', ids: ['d1'] },
      { kind: 'category', title: 'Meeting Notes', ids: ['d3'] },
      { kind: 'category', title: 'General', ids: ['d5'] },
    ],
  );

  // Favorites filter includes documents that are both pinned and favorited
  const favSections = groupDocumentsIntoSections(docs, prefs, 'favorites');
  assert.equal(favSections.length, 1);
  assert.deepEqual(
    favSections[0].documents.map((d) => d.id),
    ['d2', 'd4'],
  );

  const pinnedSections = groupDocumentsIntoSections(docs, prefs, 'pinned');
  assert.equal(pinnedSections.length, 1);
  assert.deepEqual(
    pinnedSections[0].documents.map((d) => d.id),
    ['d2'],
  );
});

test('countPinnedAndFavoritesForClient counts only documents belonging to the active client', () => {
  const docs = [
    makeDoc('d1', 'Brief', 'Brief'),
    makeDoc('d2', 'Contract', 'Contract'),
  ];
  const counts = countPinnedAndFavoritesForClient(docs, {
    pinnedIds: ['d1', 'other-client-doc'],
    favoriteIds: ['d1', 'd2', 'other-client-doc'],
  });
  assert.deepEqual(counts, { pinnedCount: 1, favoriteCount: 2 });
});
