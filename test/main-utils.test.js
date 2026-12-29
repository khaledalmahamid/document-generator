const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeFilename, normalizePageMargins, escapeHtml, normalizeTheme } = require('../main-utils');

test('sanitizes filenames without losing readable Unicode', () => {
  assert.equal(sanitizeFilename('  تقرير / Q4?.'), '_تقرير___Q4_');
  assert.equal(sanitizeFilename('..'), 'document');
  assert.equal(sanitizeFilename(''), 'document');
});

test('clamps invalid page margins to the supported range', () => {
  assert.deepEqual(normalizePageMargins({ top: -1, right: 1.5, bottom: 4, left: 'bad' }), {
    top: 0.25, right: 1.5, bottom: 2, left: 1,
  });
});

test('escapes markup characters before rendering user text', () => {
  assert.equal(escapeHtml(`<tag attr="x">'`), '&lt;tag attr=&quot;x&quot;&gt;&#39;');
});

test('normalizes brand colors and rejects non-embedded logo URLs', () => {
  const theme = normalizeTheme({ accentColor: 'red', logoData: 'https://example.com/logo.svg', brandName: 'Studio' });
  assert.equal(theme.accentColor, '#8a7136');
  assert.equal(theme.logoData, '');
  assert.equal(theme.brandName, 'Studio');
});
