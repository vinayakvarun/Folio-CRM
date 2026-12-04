import assert from 'node:assert/strict';
import test from 'node:test';
import type { Client, ClientDocument, ClientNote } from '../types/crm';
import {
  buildHighlightSegments,
  extractMatchSnippet,
  searchWorkspace,
  stripHtmlToText,
} from './globalSearch';

const clients: Client[] = [
  {
    id: 'c1',
    name: 'Northstar Architecture',
    status: 'Active',
    industry: 'Architecture & Urban Design',
    primaryContactName: 'Elena Rostova',
    contactEmail: 'elena@northstar.studio',
    tags: ['Retainer', 'Civic'],
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
  },
  {
    id: 'c2',
    name: 'Bramble Coffee Roasters',
    status: 'Onboarding',
    industry: 'Hospitality',
    primaryContactName: 'Samira Patel',
    contactEmail: 'samira@bramble.co',
    tags: ['Packaging'],
    createdAt: '2026-01-12T10:00:00.000Z',
    updatedAt: '2026-01-12T10:00:00.000Z',
  },
];

const documents: ClientDocument[] = [
  {
    id: 'd1',
    clientId: 'c1',
    title: 'Wayfinding Signage Specification',
    category: 'Proposal',
    status: 'In Review',
    summary: 'Exterior bronze plaques and lobby directory.',
    tags: ['Signage', 'Q2'],
    content:
      '<h1>Phase 2 Scope</h1><p>Install anodized <strong>olive bronze</strong> directional panels throughout the atrium.</p>',
    createdAt: '2026-02-01T10:00:00.000Z',
    updatedAt: '2026-02-05T10:00:00.000Z',
  },
  {
    id: 'd2',
    clientId: 'c2',
    title: 'Roastery Packaging SOP',
    category: 'SOP',
    status: 'Final',
    summary: 'Compostable pouch printing tolerances.',
    tags: ['Print'],
    content: '<p>Verify blood orange ink calibration before press run.</p>',
    createdAt: '2026-02-02T10:00:00.000Z',
    updatedAt: '2026-02-06T10:00:00.000Z',
  },
];

const notes: ClientNote[] = [
  {
    id: 'n1',
    clientId: 'c1',
    body: 'Elena requested a skylight acoustic review before final bronze signoff.',
    createdAt: '2026-02-07T09:00:00.000Z',
    updatedAt: '2026-02-07T09:00:00.000Z',
  },
];

test('stripHtmlToText converts rich TipTap markup into clean plain text', () => {
  const plain = stripHtmlToText(
    '<h2>Overview</h2><p>Budget &amp; timeline for <em>Phase 2</em>.</p><ul><li>First</li><li>Second</li></ul>',
  );
  assert.equal(plain, 'Overview Budget & timeline for Phase 2 . First Second');
});

test('buildHighlightSegments splits matched keyword cleanly across multiple occurrences', () => {
  const segments = buildHighlightSegments(
    'Bronze plaques and bronze hardware',
    'bronze',
  );
  assert.deepEqual(segments, [
    { text: 'Bronze', match: true },
    { text: ' plaques and ', match: false },
    { text: 'bronze', match: true },
    { text: ' hardware', match: false },
  ]);
});

test('extractMatchSnippet centers around matched text with ellipses when truncated', () => {
  const longText = `${'alpha '.repeat(20)}targetKeyword ${'omega '.repeat(20)}`;
  const snippet = extractMatchSnippet(longText, 'targetKeyword', 60);
  assert.equal(snippet.includes('targetKeyword'), true);
  assert.equal(snippet.startsWith('…'), true);
  assert.equal(snippet.endsWith('…'), true);
});

test('searchWorkspace finds matches across client notes, document body HTML, titles, and tags', () => {
  const bronzeResults = searchWorkspace({
    query: 'bronze',
    clients,
    documents,
    notes,
  });

  // Matches note n1 under Clients and document d1 under Documents
  assert.equal(bronzeResults.clients.length, 1);
  assert.equal(bronzeResults.clients[0].kind, 'client-note');
  assert.equal(bronzeResults.clients[0].clientName, 'Northstar Architecture');
  assert.equal(bronzeResults.clients[0].noteId, 'n1');

  assert.equal(bronzeResults.documents.length, 1);
  assert.equal(bronzeResults.documents[0].documentId, 'd1');
  assert.equal(bronzeResults.documents[0].clientName, 'Northstar Architecture');
  assert.equal(bronzeResults.documents[0].matchField, 'Body');
  assert.equal(bronzeResults.totalCount, 2);

  // Matches client tag and document tag
  const tagResults = searchWorkspace({
    query: 'signage',
    clients,
    documents,
    notes,
  });
  assert.equal(tagResults.documents.length, 1);
  assert.equal(tagResults.documents[0].documentId, 'd1');

  // Empty query returns empty results
  const emptyResults = searchWorkspace({
    query: '   ',
    clients,
    documents,
    notes,
  });
  assert.equal(emptyResults.totalCount, 0);
});
