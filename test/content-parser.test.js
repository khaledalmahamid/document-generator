const test = require('node:test');
const assert = require('node:assert/strict');
const { isHTML, getContentType, parseContent } = require('../content-parser');

test('detects complete HTML and common HTML fragments', () => {
  assert.equal(isHTML('<!doctype html><html></html>'), true);
  assert.equal(isHTML('<p>Hello</p>'), true);
  assert.equal(isHTML('# A Markdown heading'), false);
  assert.equal(getContentType('<style>p{color:red}</style><p>Hi</p>'), 'html');
});

test('keeps head styles and body markup when parsing a full HTML document', () => {
  const html = '<!doctype html><html><head><style>h1 { color: navy }</style></head><body><h1>Styled</h1></body></html>';
  const parsed = parseContent(html);
  assert.match(parsed, /<style>h1 \{ color: navy \}<\/style>/);
  assert.match(parsed, /<h1>Styled<\/h1>/);
  assert.doesNotMatch(parsed, /<html/i);
});

test('renders Markdown and routes Vendor CR content to its form renderer', () => {
  assert.match(parseContent('# Hello'), /<h1>Hello<\/h1>/);
  assert.match(parseContent('---\ntemplate: vendor-cr\nprojectName: Example\n---'), /CHANGE REQUEST FORM/);
});
