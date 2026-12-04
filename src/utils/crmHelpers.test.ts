import assert from 'node:assert/strict';
import test from 'node:test';
import type { Client } from '../types/crm';
import {
  filterClients,
  groupClientsByStatus,
  normalizeTags,
  validateClientInput,
  validateDocumentInput,
  validateNoteBody,
} from './crmHelpers';

const sampleClient = (overrides: Partial<Client>): Client => ({
  id: 'c1',
  name: 'Alpha Studio',
  status: 'Active',
  industry: 'Industrial Design',
  primaryContactName: 'Morgan Reid',
  contactEmail: 'morgan@alpha.example',
  tags: ['Retainer', 'Europe'],
  createdAt: '2026-01-10T10:00:00.000Z',
  updatedAt: '2026-01-10T10:00:00.000Z',
  ...overrides,
});

test('normalizeTags splits commas, trims whitespace, and deduplicates case-insensitively', () => {
  const result = normalizeTags([' Retainer, q2 ', 'retainer', 'Q2', '  ', 'Hardware']);
  assert.deepEqual(result, ['Retainer', 'q2', 'Hardware']);
});

test('validateClientInput requires client name and validates optional email', () => {
  const emptyErrors = validateClientInput({
    name: '   ',
    status: 'Active',
    industry: '',
    primaryContactName: '',
    contactEmail: '',
    tags: [],
  });
  assert.equal(emptyErrors.name, 'Client name is required.');
  assert.equal(emptyErrors.contactEmail, undefined);

  const badEmailErrors = validateClientInput({
    name: 'Valid Name',
    status: 'Onboarding',
    industry: '',
    primaryContactName: '',
    contactEmail: 'not-an-email',
    tags: [],
  });
  assert.equal(badEmailErrors.name, undefined);
  assert.equal(badEmailErrors.contactEmail, 'Enter a valid email address.');

  const validErrors = validateClientInput({
    name: 'Valid Name',
    status: 'Archived',
    industry: 'Architecture',
    primaryContactName: 'Elena',
    contactEmail: 'elena@firm.studio',
    tags: ['Q1'],
  });
  assert.deepEqual(validErrors, {});
});

test('validateDocumentInput and validateNoteBody reject blank inputs', () => {
  assert.equal(
    validateDocumentInput({
      title: '   ',
      category: 'Proposal',
      status: 'Draft',
      summary: '',
    }).title,
    'Document title is required.',
  );
  assert.deepEqual(
    validateDocumentInput({
      title: 'Scope Draft',
      category: 'Proposal',
      status: 'Draft',
      summary: '',
    }),
    {},
  );
  assert.equal(validateNoteBody('   '), 'Note content cannot be empty.');
  assert.equal(validateNoteBody('Kickoff call complete.'), null);
});

test('filterClients matches across name, industry, contact, and tags', () => {
  const list = [
    sampleClient({ id: '1', name: 'Northstar', industry: 'Architecture', tags: ['Retainer'] }),
    sampleClient({
      id: '2',
      name: 'Bramble Coffee',
      industry: 'Hospitality',
      primaryContactName: 'Samira Patel',
      tags: ['Packaging'],
    }),
  ];

  assert.deepEqual(
    filterClients(list, 'packaging').map((c) => c.id),
    ['2'],
  );
  assert.deepEqual(
    filterClients(list, 'samira').map((c) => c.id),
    ['2'],
  );
  assert.deepEqual(
    filterClients(list, 'arch').map((c) => c.id),
    ['1'],
  );
  assert.equal(filterClients(list, '').length, 2);
});

test('groupClientsByStatus groups by status and sorts alphabetically inside each group', () => {
  const list = [
    sampleClient({ id: '1', name: 'Zeta Works', status: 'Active' }),
    sampleClient({ id: '2', name: 'Acorn Labs', status: 'Active' }),
    sampleClient({ id: '3', name: 'Harbor Co', status: 'Onboarding' }),
    sampleClient({ id: '4', name: 'Old Foundry', status: 'Archived' }),
  ];

  const grouped = groupClientsByStatus(list);
  assert.deepEqual(
    grouped.Active.map((c) => c.name),
    ['Acorn Labs', 'Zeta Works'],
  );
  assert.deepEqual(
    grouped.Onboarding.map((c) => c.name),
    ['Harbor Co'],
  );
  assert.deepEqual(
    grouped.Archived.map((c) => c.name),
    ['Old Foundry'],
  );
});
