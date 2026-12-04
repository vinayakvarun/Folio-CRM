import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDocumentMarkdown,
  htmlToMarkdown,
  sanitizeExportFilename,
} from './documentExport';

test('htmlToMarkdown converts headings, rich marks, lists, checklists, code blocks, and images', () => {
  const html = [
    '<h1>Quarterly Architecture</h1>',
    '<p>Summary with <strong>bold</strong>, <em>italic</em>, and <code>inline</code>.</p>',
    '<h2>Deliverables</h2>',
    '<ul><li><p>First item</p></li><li><p>Second item</p></li></ul>',
    '<ol><li><p>Step one</p></li><li><p>Step two</p></li></ol>',
    '<ul data-type="taskList"><li data-checked="true"><label><input type="checkbox" checked /></label><div><p>Sign NDA</p></div></li><li data-checked="false"><label><input type="checkbox" /></label><div><p>Review timeline</p></div></li></ul>',
    '<pre><code class="language-sql">select * from clients;</code></pre>',
    '<hr />',
    '<img src="https://example.supabase.co/storage/v1/object/public/doc-images/arch.png" alt="Architecture" />',
  ].join('');

  const md = htmlToMarkdown(html);

  assert.ok(md.includes('# Quarterly Architecture'));
  assert.ok(md.includes('Summary with **bold**, *italic*, and `inline`.'));
  assert.ok(md.includes('## Deliverables'));
  assert.ok(md.includes('- First item\n- Second item'));
  assert.ok(md.includes('1. Step one\n2. Step two'));
  assert.ok(md.includes('- [x] Sign NDA\n- [ ] Review timeline'));
  assert.ok(md.includes('```sql\nselect * from clients;\n```'));
  assert.ok(md.includes('---'));
  assert.ok(
    md.includes(
      '![Architecture](https://example.supabase.co/storage/v1/object/public/doc-images/arch.png)',
    ),
  );
});

test('htmlToMarkdown strips dangerous javascript links and untrusted image schemes', () => {
  const html =
    '<p><a href="javascript:alert(1)">Click</a> and <a href="https://example.com">Safe</a></p>' +
    '<img src="javascript:alert(2)" alt="Bad" />';

  const md = htmlToMarkdown(html);
  assert.equal(md, 'Click and [Safe](https://example.com)');
});

test('sanitizeExportFilename removes Windows-forbidden characters and normalizes slugs', () => {
  assert.equal(
    sanitizeExportFilename('Q4: Northstar / Onboarding? <Draft>*'),
    'q4-northstar-onboarding-draft.md',
  );
  assert.equal(sanitizeExportFilename('   '), 'untitled-document.md');
  assert.equal(sanitizeExportFilename('../secret\\path'), 'secretpath.md');
});

test('buildDocumentMarkdown includes document title, metadata header, tags, and body', () => {
  const md = buildDocumentMarkdown({
    title: 'Migration Runbook',
    clientName: 'Northstar Logistics',
    category: 'SOP',
    status: 'Final',
    tags: ['migration', 'postgres'],
    updatedByName: 'Elena Rostova',
    updatedAt: '2026-12-04T15:30:00.000Z',
    contentHtml: '<p>Verify backups before cutover.</p>',
  });

  assert.ok(md.startsWith('# Migration Runbook\n\n'));
  assert.ok(md.includes('**Client:** Northstar Logistics'));
  assert.ok(md.includes('**Category:** SOP'));
  assert.ok(md.includes('**Tags:** migration, postgres'));
  assert.ok(md.includes('Last edited by Elena Rostova'));
  assert.ok(md.includes('Verify backups before cutover.'));
});
