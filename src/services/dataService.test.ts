import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLocalStorageDataService,
  createMemoryStorage,
} from './dataService';

test('dataService starts completely empty with zero dummy data', async () => {
  const service = createLocalStorageDataService(createMemoryStorage());
  const clients = await service.listClients();
  assert.deepEqual(clients, []);
});

test('client CRUD persists across fresh service instances sharing storage', async () => {
  const storage = createMemoryStorage();
  const serviceA = createLocalStorageDataService(storage);

  const created = await serviceA.createClient({
    name: '  Northstar Architecture  ',
    status: 'Onboarding',
    industry: 'Architecture',
    primaryContactName: 'Elena Rostova',
    contactEmail: 'elena@northstar.studio',
    tags: ['Retainer', 'retainer', 'Q2'],
  });

  assert.equal(created.name, 'Northstar Architecture');
  assert.deepEqual(created.tags, ['Retainer', 'Q2']);

  // Simulate reload with a fresh service instance over the same storage
  const serviceB = createLocalStorageDataService(storage);
  const loaded = await serviceB.listClients();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].id, created.id);

  const updated = await serviceB.updateClient(created.id, {
    name: 'Northstar Studio',
    status: 'Active',
    industry: 'Architecture & Urban Design',
    primaryContactName: 'Elena Rostova',
    contactEmail: 'elena@northstar.studio',
    tags: ['Retainer', 'Priority'],
  });
  assert.equal(updated.status, 'Active');
  assert.equal(updated.name, 'Northstar Studio');
});

test('deleting a client cascades to its documents and notes', async () => {
  const storage = createMemoryStorage();
  const service = createLocalStorageDataService(storage);

  const client = await service.createClient({
    name: 'Cascade Target',
    status: 'Active',
    industry: '',
    primaryContactName: '',
    contactEmail: '',
    tags: [],
  });

  const doc = await service.createDocument(client.id, {
    title: 'Phase 1 Proposal',
    category: 'Proposal',
    status: 'Draft',
    summary: 'Initial scope',
  });
  const note = await service.createNote(client.id, 'Met with founder on Friday.');

  assert.equal((await service.listDocuments(client.id)).length, 1);
  assert.equal((await service.listNotes(client.id)).length, 1);

  const updatedDoc = await service.updateDocument(doc.id, {
    title: 'Phase 1 Proposal (v2)',
    category: 'Proposal',
    status: 'In Review',
    summary: 'Revised scope',
  });
  assert.equal(updatedDoc.status, 'In Review');

  const updatedNote = await service.updateNote(note.id, 'Updated meeting takeaway.');
  assert.equal(updatedNote.body, 'Updated meeting takeaway.');

  await service.deleteClient(client.id);

  assert.deepEqual(await service.listClients(), []);
  assert.deepEqual(await service.listDocuments(client.id), []);
  assert.deepEqual(await service.listNotes(client.id), []);
});

test('validation rejects invalid client, document, and note payloads', async () => {
  const service = createLocalStorageDataService(createMemoryStorage());

  await assert.rejects(() =>
    service.createClient({
      name: '',
      status: 'Active',
      industry: '',
      primaryContactName: '',
      contactEmail: '',
      tags: [],
    }),
  );

  const client = await service.createClient({
    name: 'Valid Co',
    status: 'Active',
    industry: '',
    primaryContactName: '',
    contactEmail: '',
    tags: [],
  });

  await assert.rejects(() =>
    service.createDocument(client.id, {
      title: '   ',
      category: 'General',
      status: 'Draft',
      summary: '',
    }),
  );

  await assert.rejects(() => service.createNote(client.id, '   '));
});

test('document tags, rich HTML content, and global listing persist cleanly', async () => {
  const storage = createMemoryStorage();
  const service = createLocalStorageDataService(storage);

  const clientA = await service.createClient({
    name: 'Studio A',
    status: 'Active',
    industry: 'Architecture',
    primaryContactName: '',
    contactEmail: '',
    tags: [],
  });

  const doc = await service.createDocument(clientA.id, {
    title: 'Design System Spec',
    category: 'Brief',
    status: 'Draft',
    summary: 'Initial brief',
    tags: ['Typography', 'typography', 'Brand'],
    content: '<h1>Heading</h1><p>Rich content body</p>',
  });

  assert.deepEqual(doc.tags, ['Typography', 'Brand']);
  assert.equal(doc.content, '<h1>Heading</h1><p>Rich content body</p>');

  await service.createNote(clientA.id, 'Shared PDF draft');

  const allDocs = await service.listAllDocuments();
  const allNotes = await service.listAllNotes();
  assert.equal(allDocs.length, 1);
  assert.equal(allDocs[0].id, doc.id);
  assert.equal(allNotes.length, 1);
});
