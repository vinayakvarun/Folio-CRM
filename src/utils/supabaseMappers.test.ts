import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSupabaseEnv } from '../services/supabaseClient';
import type { UserProfile } from '../types/crm';
import {
  canDeleteClient,
  formatAuditStamp,
  mapClientRow,
  mapDocumentRow,
  mapProfileRow,
  mergeRealtimeRecord,
  sanitizeImageSrc,
} from './supabaseMappers';

const profilesById = new Map<string, UserProfile>([
  [
    'u-admin',
    {
      id: 'u-admin',
      fullName: 'Elena Rostova',
      email: 'elena@studio.co',
      role: 'admin',
    },
  ],
  [
    'u-member',
    {
      id: 'u-member',
      fullName: 'Samira Patel',
      email: 'samira@studio.co',
      role: 'member',
    },
  ],
]);

test('parseSupabaseEnv validates real credentials, strips quotes, and detects swapped values', () => {
  assert.equal(parseSupabaseEnv(undefined, undefined).reason, 'missing');
  assert.equal(
    parseSupabaseEnv(
      'https://your-project-ref.supabase.co',
      'your-supabase-anon-public-key',
    ).reason,
    'placeholder',
  );
  assert.equal(
    parseSupabaseEnv('javascript:alert(1)', 'real-key-abc').reason,
    'invalid_url',
  );
  assert.equal(
    parseSupabaseEnv(
      'sb_publishable_example_key',
      'https://abcdefgh.supabase.co',
    ).reason,
    'swapped',
  );

  const quotedValid = parseSupabaseEnv(
    '"https://abcdefgh.supabase.co"',
    '"sb_publishable_example_key"',
  );
  assert.equal(quotedValid.configured, true);
  assert.equal(quotedValid.reason, 'ok');
  assert.equal(quotedValid.url, 'https://abcdefgh.supabase.co');
  assert.equal(quotedValid.anonKey, 'sb_publishable_example_key');
});

test('canDeleteClient strictly restricts client deletion to admin role', () => {
  assert.equal(canDeleteClient('admin'), true);
  assert.equal(canDeleteClient('member'), false);
  assert.equal(canDeleteClient(null), false);
  assert.equal(canDeleteClient(undefined), false);
});

test('mapProfileRow defaults unknown roles safely to member', () => {
  const member = mapProfileRow({
    id: '1',
    full_name: 'Alex Chen',
    email: 'alex@studio.co',
    role: 'superadmin',
  });
  assert.equal(member.role, 'member');

  const admin = mapProfileRow({
    id: '2',
    full_name: '',
    email: 'lead@studio.co',
    role: 'admin',
  });
  assert.equal(admin.role, 'admin');
  assert.equal(admin.fullName, 'lead');
});

test('mapClientRow and mapDocumentRow resolve audit author names and parse notes JSONB', () => {
  const mappedClient = mapClientRow(
    {
      id: 'c1',
      name: 'Northstar Architecture',
      status: 'Active',
      industry: 'Architecture',
      contact_name: 'Elena Rostova',
      contact_email: 'elena@northstar.studio',
      tags: ['Retainer'],
      notes: [
        {
          id: 'n1',
          body: 'Kickoff call summary',
          authorName: 'Samira Patel',
          createdAt: '2026-03-01T10:00:00.000Z',
          updatedAt: '2026-03-01T10:00:00.000Z',
        },
      ],
      created_by: 'u-admin',
      updated_by: 'u-member',
      created_at: '2026-03-01T09:00:00.000Z',
      updated_at: '2026-03-02T14:30:00.000Z',
    },
    profilesById,
  );

  assert.equal(mappedClient.client.updatedByName, 'Samira Patel');
  assert.equal(mappedClient.notes.length, 1);
  assert.equal(mappedClient.notes[0].clientId, 'c1');

  const mappedDoc = mapDocumentRow(
    {
      id: 'd1',
      client_id: 'c1',
      title: 'Wayfinding Spec',
      category: 'Proposal',
      status: 'In Review',
      summary: 'Lobby signage',
      content: '<p>Details</p>',
      tags: ['Signage'],
      created_by: 'u-admin',
      updated_by: 'u-admin',
      created_at: '2026-03-01T09:00:00.000Z',
      updated_at: '2026-03-02T15:00:00.000Z',
    },
    profilesById,
  );
  assert.equal(mappedDoc.updatedByName, 'Elena Rostova');

  const stamp = formatAuditStamp(mappedDoc.updatedByName, mappedDoc.updatedAt);
  assert.equal(stamp.startsWith('Last edited by Elena Rostova • '), true);
});

test('mergeRealtimeRecord handles INSERT, UPDATE, and DELETE idempotently', () => {
  const initial = [{ id: '1', name: 'Alpha' }];

  const inserted = mergeRealtimeRecord(initial, 'INSERT', {
    id: '2',
    name: 'Beta',
  });
  assert.equal(inserted.length, 2);

  // Duplicate INSERT for existing ID updates cleanly without duplicating
  const deduped = mergeRealtimeRecord(inserted, 'INSERT', {
    id: '2',
    name: 'Beta Revised',
  });
  assert.equal(deduped.length, 2);
  assert.equal(deduped.find((item) => item.id === '2')?.name, 'Beta Revised');

  const deleted = mergeRealtimeRecord(deduped, 'DELETE', null, '1');
  assert.deepEqual(deleted, [{ id: '2', name: 'Beta Revised' }]);
});

test('sanitizeImageSrc permits safe image URLs and rejects javascript/untrusted data URIs', () => {
  assert.equal(
    sanitizeImageSrc('https://abc.supabase.co/storage/v1/object/public/doc-images/a.png'),
    'https://abc.supabase.co/storage/v1/object/public/doc-images/a.png',
  );
  assert.equal(sanitizeImageSrc('javascript:alert(1)'), null);
  assert.equal(sanitizeImageSrc('data:text/html,<script>alert(1)</script>'), null);
});
