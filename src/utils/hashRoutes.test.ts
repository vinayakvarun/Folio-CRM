import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientPath,
  buildDocumentPath,
  buildRootPath,
  parseWorkspaceRoute,
} from './hashRoutes';

test('hash route builders and parsers round-trip client, notes, and document routes cleanly', () => {
  assert.equal(buildRootPath(), '/');
  assert.deepEqual(parseWorkspaceRoute('/'), {
    clientId: null,
    tab: 'documents',
    documentId: null,
  });

  const clientUrl = buildClientPath('client-42', 'documents');
  assert.equal(clientUrl, '/clients/client-42');
  assert.deepEqual(parseWorkspaceRoute(clientUrl), {
    clientId: 'client-42',
    tab: 'documents',
    documentId: null,
  });

  const notesUrl = buildClientPath('client-42', 'notes');
  assert.equal(notesUrl, '/clients/client-42/notes');
  assert.deepEqual(parseWorkspaceRoute(notesUrl), {
    clientId: 'client-42',
    tab: 'notes',
    documentId: null,
  });

  const docUrl = buildDocumentPath('client/special', 'doc 99');
  assert.deepEqual(parseWorkspaceRoute(docUrl), {
    clientId: 'client/special',
    tab: 'documents',
    documentId: 'doc 99',
  });
});

test('parseWorkspaceRoute gracefully handles unknown paths', () => {
  assert.deepEqual(parseWorkspaceRoute('/unknown/segment'), {
    clientId: null,
    tab: 'documents',
    documentId: null,
  });
});
