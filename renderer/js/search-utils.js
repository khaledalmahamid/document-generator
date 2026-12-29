/** Pure Unicode-aware search helpers shared by the UI and automated tests. */
const SearchUtils = (() => {
  function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function makeRegex(query, { matchCase = false, wholeWord = false } = {}) {
    if (!query) return null;
    const escaped = escapeRegex(query);
    const pattern = wholeWord
      ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`
      : escaped;
    return new RegExp(pattern, matchCase ? 'gu' : 'giu');
  }

  function findMatches(text, regex) {
    if (!regex) return [];
    const matches = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
      matches.push({ start: match.index, end: match.index + match[0].length, value: match[0] });
      if (match[0].length === 0) regex.lastIndex += 1;
    }
    return matches;
  }

  function replaceAll(text, query, replacement, options = {}) {
    const regex = makeRegex(query, options);
    if (!regex) return { text, count: 0 };
    const count = findMatches(text, makeRegex(query, options)).length;
    return { text: text.replace(regex, replacement), count };
  }

  return { escapeRegex, makeRegex, findMatches, replaceAll };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SearchUtils;
if (typeof window !== 'undefined') window.SearchUtils = SearchUtils;
