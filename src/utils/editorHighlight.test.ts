import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HIGHLIGHT_PALETTE,
  getHighlightPreset,
  getNextHighlightColor,
  isValidHighlightColor,
  resolveHighlightColorFromElement,
  shouldOpenDocumentFromRowClick,
} from './editorHighlight';
import { htmlToMarkdown } from './documentExport';

test('HIGHLIGHT_PALETTE defines exactly three distinct pastel colors', () => {
  assert.equal(HIGHLIGHT_PALETTE.length, 3);
  assert.deepEqual(
    HIGHLIGHT_PALETTE.map((item) => item.id),
    ['yellow', 'orange', 'blue'],
  );
  const backgrounds = new Set(HIGHLIGHT_PALETTE.map((item) => item.background));
  assert.equal(backgrounds.size, 3);
});

test('getHighlightPreset returns matching preset and rejects arbitrary values', () => {
  assert.equal(isValidHighlightColor('yellow'), true);
  assert.equal(isValidHighlightColor('orange'), true);
  assert.equal(isValidHighlightColor('blue'), true);
  assert.equal(isValidHighlightColor('red; background:url(x)'), false);

  assert.equal(getHighlightPreset('yellow')?.background, '#FEF08A');
  assert.equal(getHighlightPreset('orange')?.background, '#FED7AA');
  assert.equal(getHighlightPreset('blue')?.background, '#DBEAFE');
  assert.equal(getHighlightPreset('purple'), null);
  assert.equal(getHighlightPreset(null), null);
});

test('resolveHighlightColorFromElement parses data-highlight and hex/rgb styles safely', () => {
  assert.equal(resolveHighlightColorFromElement('yellow', null), 'yellow');
  assert.equal(resolveHighlightColorFromElement(' ORANGE ', null), 'orange');
  assert.equal(resolveHighlightColorFromElement(null, '#dbeafe'), 'blue');
  assert.equal(
    resolveHighlightColorFromElement(null, 'rgb(254, 240, 138)'),
    'yellow',
  );
  assert.equal(
    resolveHighlightColorFromElement(null, 'rgb(254, 215, 170)'),
    'orange',
  );
  assert.equal(
    resolveHighlightColorFromElement(null, 'rgb(219, 234, 254)'),
    'blue',
  );
  assert.equal(
    resolveHighlightColorFromElement('malicious', 'url(javascript:alert(1))'),
    null,
  );
});

test('getNextHighlightColor toggles off active swatch and switches between colors', () => {
  assert.equal(getNextHighlightColor(null, 'yellow'), 'yellow');
  assert.equal(getNextHighlightColor('yellow', 'yellow'), null);
  assert.equal(getNextHighlightColor('yellow', 'orange'), 'orange');
  assert.equal(getNextHighlightColor('orange', 'blue'), 'blue');
  assert.equal(getNextHighlightColor('blue', 'blue'), null);
});

test('htmlToMarkdown preserves highlighted text cleanly without broken tags', () => {
  const html =
    '<p>Check <mark data-highlight="yellow" style="background-color: #FEF08A">132939 A1 Fries</mark> and <mark data-highlight="blue" style="background-color: #DBEAFE">Cold Brew Base</mark>.</p>';
  assert.equal(
    htmlToMarkdown(html),
    'Check 132939 A1 Fries and Cold Brew Base.',
  );
});

test('shouldOpenDocumentFromRowClick opens on row box click and ignores interactive controls or text selection', () => {
  assert.equal(
    shouldOpenDocumentFromRowClick({
      clickedInteractiveChild: false,
      selectedText: '',
    }),
    true,
  );
  assert.equal(
    shouldOpenDocumentFromRowClick({
      clickedInteractiveChild: true,
      selectedText: '',
    }),
    false,
  );
  assert.equal(
    shouldOpenDocumentFromRowClick({
      clickedInteractiveChild: false,
      selectedText: 'LTO checklist',
    }),
    false,
  );
});
