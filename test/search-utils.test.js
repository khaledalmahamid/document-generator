const test = require('node:test');
const assert = require('node:assert/strict');
const SearchUtils = require('../renderer/js/search-utils');

test('finds escaped literal queries case-insensitively by default', () => {
  const matches = SearchUtils.findMatches('Raven raven R. Rx', SearchUtils.makeRegex('r.'));
  assert.deepEqual(matches.map((match) => match.value), ['R.']);
  assert.deepEqual(SearchUtils.findMatches('Raven raven', SearchUtils.makeRegex('raven')).map(x => x.value), ['Raven', 'raven']);
});

test('case-sensitive and whole-word matching work for Arabic and Latin words', () => {
  const text = 'Cat catalog قط قطط';
  assert.deepEqual(SearchUtils.findMatches(text, SearchUtils.makeRegex('cat', { matchCase: true })).map(x => x.value), ['cat']);
  assert.deepEqual(SearchUtils.findMatches(text, SearchUtils.makeRegex('قط', { wholeWord: true })).map(x => x.value), ['قط']);
});

test('Replace All reports count and applies the same match options', () => {
  assert.deepEqual(SearchUtils.replaceAll('One one stone', 'one', 'two', { wholeWord: true }), {
    text: 'two two stone', count: 2,
  });
  assert.deepEqual(SearchUtils.replaceAll('unchanged', '', 'x'), { text: 'unchanged', count: 0 });
});
