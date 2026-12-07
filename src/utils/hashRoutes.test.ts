import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientPath,
  buildDocumentPath,
  buildRootPath,
  parseWorkspaceRoute,
  resolveEscapeBackAction,
  shouldHandleEscapeBack,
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

test('shouldHandleEscapeBack only allows unmodified Escape when no overlay is open', () => {
  assert.equal(
    shouldHandleEscapeBack({
      key: 'Escape',
      defaultPrevented: false,
      isComposing: false,
      hasModifierKey: false,
      hasOpenOverlay: false,
    }),
    true,
  );

  assert.equal(
    shouldHandleEscapeBack({
      key: 'Escape',
      defaultPrevented: false,
      isComposing: false,
      hasModifierKey: false,
      hasOpenOverlay: true,
    }),
    false,
  );

  assert.equal(
    shouldHandleEscapeBack({
      key: 'Escape',
      defaultPrevented: true,
      isComposing: false,
      hasModifierKey: false,
      hasOpenOverlay: false,
    }),
    false,
  );

  assert.equal(
    shouldHandleEscapeBack({
      key: 'Escape',
      defaultPrevented: false,
      isComposing: true,
      hasModifierKey: false,
      hasOpenOverlay: false,
    }),
    false,
  );

  assert.equal(
    shouldHandleEscapeBack({
      key: 'Escape',
      defaultPrevented: false,
      isComposing: false,
      hasModifierKey: true,
      hasOpenOverlay: false,
    }),
    false,
  );

  assert.equal(
    shouldHandleEscapeBack({
      key: 'Enter',
      defaultPrevented: false,
      isComposing: false,
      hasModifierKey: false,
      hasOpenOverlay: false,
    }),
    false,
  );
});

test('resolveEscapeBackAction steps back through history, handles deep links, and stays in-app at index 0', () => {
  assert.deepEqual(
    resolveEscapeBackAction(
      { clientId: 'c1', tab: 'documents', documentId: 'd1' },
      2,
    ),
    { type: 'history-back' },
  );

  assert.deepEqual(
    resolveEscapeBackAction(
      { clientId: 'c1', tab: 'documents', documentId: null },
      1,
    ),
    { type: 'history-back' },
  );

  // Direct deep link into a document (historyIndex 0) goes back to that client's Documents page
  assert.deepEqual(
    resolveEscapeBackAction(
      { clientId: 'c1', tab: 'documents', documentId: 'd1' },
      0,
    ),
    { type: 'navigate', path: '/clients/c1' },
  );

  // Direct deep link into Notes tab (historyIndex 0) goes back to that client's Documents page
  assert.deepEqual(
    resolveEscapeBackAction(
      { clientId: 'c1', tab: 'notes', documentId: null },
      0,
    ),
    { type: 'navigate', path: '/clients/c1' },
  );

  // Already on initial client Documents landing page (historyIndex 0): do not exit the app
  assert.deepEqual(
    resolveEscapeBackAction(
      { clientId: 'c1', tab: 'documents', documentId: null },
      0,
    ),
    { type: 'none' },
  );

  assert.deepEqual(
    resolveEscapeBackAction(
      { clientId: null, tab: 'documents', documentId: null },
      0,
    ),
    { type: 'none' },
  );
});
