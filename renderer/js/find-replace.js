/**
 * FindReplace — find/replace bar for the editor textarea.
 */
class FindReplace {
  /** Bind the find/replace controls to the editor and attach keyboard handlers. */
  constructor(editor) {
    this.editor = editor;
    this.$bar = document.getElementById('find-replace-bar');
    this.$find = document.getElementById('fr-find');
    this.$replace = document.getElementById('fr-replace');
    this.$replaceRow = document.getElementById('fr-replace-row');
    this.$matchCount = document.getElementById('fr-match-count');
    this.$highlight = document.getElementById('find-highlight');
    this.$case = document.getElementById('fr-case');
    this.$wholeWord = document.getElementById('fr-whole');

    this._lastQuery = '';
    this._matchIndex = 0;
    this._matches = [];
    this._mode = 'find';
    this.matchCase = false;
    this.wholeWord = false;

    this._bindEvents();
  }

  /** Show search controls, optionally revealing the replacement row. */
  open(mode = 'find') {
    this._mode = mode;
    this.$bar.hidden = false;
    this.$replaceRow.hidden = mode !== 'replace';

    const selected = this._getSelectedText();
    if (selected && !selected.includes('\n')) {
      this.$find.value = selected;
    }

    this.$find.focus();
    this.$find.select();
    this._refreshMatches();
    if (this._matches.length) this._selectMatch(this._matchIndex);
  }

  /** Hide search controls and clear the active editor highlight. */
  close() {
    this.$bar.hidden = true;
    this.$highlight.classList.remove('active');
    this.editor.$el.classList.remove('find-highlight-active', 'fr-match-flash');
    this.editor.$el.focus();
  }

  /** Report whether the find/replace bar is visible. */
  isOpen() {
    return !this.$bar.hidden;
  }

  /** Select, highlight, and scroll to the next match, wrapping at the end. */
  findNext() {
    if (!this.isOpen()) {
      this.open('find');
      return;
    }

    this._refreshMatches();
    if (!this._matches.length) return;

    const { selectionStart, selectionEnd } = this.editor.$el;
    const currentIdx = this._matches.findIndex(
      m => m.start === selectionStart && m.end === selectionEnd
    );

    let idx;
    if (currentIdx !== -1) {
      idx = (currentIdx + 1) % this._matches.length;
    } else {
      idx = this._matches.findIndex(m => m.start >= selectionEnd);
      if (idx === -1) idx = 0;
    }

    this._selectMatch(idx);
  }

  /** Select, highlight, and scroll to the previous match, wrapping at the start. */
  findPrevious() {
    if (!this.isOpen()) {
      this.open('find');
      return;
    }

    this._refreshMatches();
    if (!this._matches.length) return;

    const { selectionStart, selectionEnd } = this.editor.$el;
    const currentIdx = this._matches.findIndex(
      m => m.start === selectionStart && m.end === selectionEnd
    );

    let idx;
    if (currentIdx !== -1) {
      idx = (currentIdx - 1 + this._matches.length) % this._matches.length;
    } else {
      idx = this._matches.findIndex(m => m.start >= selectionStart) - 1;
      if (idx < 0) idx = this._matches.length - 1;
    }

    this._selectMatch(idx);
  }

  /** Replace the selected match and move to the next remaining match. */
  replaceCurrent() {
    const query = this.$find.value;
    if (!query) return;

    const text = this.editor.getValue();
    const { selectionStart, selectionEnd } = this.editor.$el;
    const selected = text.slice(selectionStart, selectionEnd);

    const selectedMatches = this.matchCase ? selected === query : selected.toLowerCase() === query.toLowerCase();
    if (!selectedMatches) {
      this.findNext();
      return;
    }

    const replacement = this.$replace.value;
    const next = text.slice(0, selectionStart) + replacement + text.slice(selectionEnd);
    this.editor.setValue(next);

    const cursor = selectionStart + replacement.length;
    this.editor.$el.setSelectionRange(cursor, cursor);
    this._refreshMatches();

    const idx = this._matches.findIndex(m => m.start >= cursor);
    if (idx !== -1) this._selectMatch(idx);
  }

  /** Replace every match and show the number of replacements made. */
  replaceAll() {
    const query = this.$find.value;
    if (!query) return;

    const replacement = this.$replace.value;
    const text = this.editor.getValue();
    const re = this._makeRegex(query);
    const count = (text.match(re) || []).length;

    if (!count) {
      this._refreshMatches();
      return;
    }

    this.editor.setValue(text.replace(re, replacement));
    this._refreshMatches();
    this.editor.$el.focus();
    showToast(`${count} replacement${count === 1 ? '' : 's'} made.`);
  }

  /** Attach control, editor, menu, and keyboard event handlers. */
  _bindEvents() {
    this.$find.addEventListener('input', () => {
      this._refreshMatches();
      if (this._matches.length) this._selectMatch(this._matchIndex);
    });

    document.getElementById('fr-next').addEventListener('click', () => this.findNext());
    document.getElementById('fr-prev').addEventListener('click', () => this.findPrevious());
    document.getElementById('fr-close').addEventListener('click', () => this.close());
    document.getElementById('fr-replace-btn').addEventListener('click', () => this.replaceCurrent());
    document.getElementById('fr-replace-all-btn').addEventListener('click', () => this.replaceAll());
    this.$case.addEventListener('click', () => {
      this.matchCase = !this.matchCase;
      this.$case.setAttribute('aria-pressed', String(this.matchCase));
      this._refreshMatches();
      if (this._matches.length) this._selectMatch(this._matchIndex);
    });
    this.$wholeWord.addEventListener('click', () => {
      this.wholeWord = !this.wholeWord;
      this.$wholeWord.setAttribute('aria-pressed', String(this.wholeWord));
      this._refreshMatches();
      if (this._matches.length) this._selectMatch(this._matchIndex);
    });
    document.getElementById('editor-find-open').addEventListener('click', () => this.open('find'));
    document.getElementById('editor-replace-open').addEventListener('click', () => this.open('replace'));
    this.editor.$el.addEventListener('scroll', () => {
      this.$highlight.scrollTop = this.editor.$el.scrollTop;
      this.$highlight.scrollLeft = this.editor.$el.scrollLeft;
    });

    this.$find.addEventListener('keydown', (e) => this._onFindKeydown(e));
    this.$replace.addEventListener('keydown', (e) => this._onReplaceKeydown(e));

    document.addEventListener('keydown', (e) => this._onGlobalKeydown(e));

    if (window.api?.onMenuAction) {
      window.api.onMenuAction((action) => {
        if (action === 'find') this.open('find');
        if (action === 'replace') this.open('replace');
        if (action === 'find-next') this.findNext();
        if (action === 'find-prev') this.findPrevious();
      });
    }
  }

  /** Handle app-level shortcuts for opening and navigating search. */
  _onGlobalKeydown(e) {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) {
      if (e.key === 'Escape' && this.isOpen()) {
        e.preventDefault();
        this.close();
      }
      return;
    }

    const key = e.key.toLowerCase();

    if (key === 'f' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      this.open(e.altKey ? 'replace' : 'find');
      return;
    }

    if ((key === 'r' || (key === 'f' && e.altKey)) && !e.shiftKey) {
      e.preventDefault();
      this.open('replace');
      return;
    }

    if (key === 'g' && !e.altKey) {
      e.preventDefault();
      if (e.shiftKey) this.findPrevious();
      else this.findNext();
    }
  }

  /** Map Enter and Escape from the search field to navigation and closing. */
  _onFindKeydown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) this.findPrevious();
      else this.findNext();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }

  /** Map Enter and Escape from the replacement field to replace actions. */
  _onReplaceKeydown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) this.replaceAll();
      else this.replaceCurrent();
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
    }
  }

  /** Return the text currently selected in the editor textarea. */
  _getSelectedText() {
    const { selectionStart, selectionEnd } = this.editor.$el;
    return this.editor.getValue().slice(selectionStart, selectionEnd);
  }

  /** Rebuild current match offsets and refresh the visible result counter. */
  _refreshMatches() {
    const query = this.$find.value;
    const text = this.editor.getValue();

    this._matches = [];
    this._lastQuery = query;

    if (!query) {
      this.$matchCount.textContent = '';
      this._clearHighlight();
      return;
    }

    const re = this._makeRegex(query);
    let match;
    while ((match = re.exec(text)) !== null) {
      this._matches.push({ start: match.index, end: match.index + match[0].length });
      if (match[0].length === 0) {
        re.lastIndex += 1;
      }
    }

    if (!this._matches.length) {
      this.$matchCount.textContent = 'No matches';
      this._clearHighlight();
      return;
    }

    const pos = this.editor.$el.selectionStart;
    this._matchIndex = this._matches.findIndex(m => m.start <= pos && m.end >= pos);
    if (this._matchIndex === -1) {
      this._matchIndex = this._matches.findIndex(m => m.start >= pos);
      if (this._matchIndex === -1) this._matchIndex = 0;
    }

    this.$matchCount.textContent = `${this._matchIndex + 1} of ${this._matches.length}`;
  }

  /** Select, highlight, scroll to, and announce one indexed match. */
  _selectMatch(index) {
    const match = this._matches[index];
    if (!match) return;

    this._matchIndex = index;
    const el = this.editor.$el;
    // Focusing the editor lets the browser bring its selected text into view.
    // Return focus to Find right after so repeated Enter presses keep working.
    el.focus({ preventScroll: true });
    el.setSelectionRange(match.start, match.end);
    this._renderHighlight(match.start, match.end);
    this._scrollToMatch(match.start, match.end);
    this.$find.focus({ preventScroll: true });
    el.classList.remove('fr-match-flash');
    void el.offsetWidth;
    el.classList.add('fr-match-flash');
    this.$matchCount.textContent = `${index + 1} of ${this._matches.length}`;
  }

  /** Mirror editor text into the highlight layer with the active match marked. */
  _renderHighlight(start, end) {
    const text = this.editor.getValue();
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, end);
    this.$highlight.replaceChildren(
      document.createTextNode(text.slice(0, start)),
      mark,
      document.createTextNode(text.slice(end))
    );
    this.$highlight.classList.add('active');
    this.editor.$el.classList.add('find-highlight-active');
    this.$highlight.scrollTop = this.editor.$el.scrollTop;
    this.$highlight.scrollLeft = this.editor.$el.scrollLeft;
  }

  /** Remove the active overlay and restore the editor's normal appearance. */
  _clearHighlight() {
    this.$highlight.classList.remove('active');
    this.editor.$el.classList.remove('find-highlight-active');
  }

  /** Scroll the editor so the selected match is visible. */
  _scrollToMatch(start, end) {
    const el = this.editor.$el;
    const text = el.value;
    const cs = window.getComputedStyle(el);

    const mirror = document.createElement('div');
    mirror.style.position = 'absolute';
    mirror.style.visibility = 'hidden';
    mirror.style.left = '-9999px';
    mirror.style.top = '0';
    mirror.style.overflow = 'hidden';
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.wordWrap = 'break-word';
    mirror.style.width = `${el.clientWidth}px`;
    mirror.style.font = cs.font;
    mirror.style.lineHeight = cs.lineHeight;
    mirror.style.padding = cs.padding;
    mirror.style.border = cs.border;
    mirror.style.boxSizing = cs.boxSizing;
    mirror.style.letterSpacing = cs.letterSpacing;

    const before = document.createTextNode(text.slice(0, start));
    const marker = document.createElement('span');
    marker.textContent = text.slice(start, end) || '\u200b';

    mirror.appendChild(before);
    mirror.appendChild(marker);
    document.body.appendChild(mirror);

    const matchTop = marker.offsetTop;
    const matchBottom = matchTop + marker.offsetHeight;
    document.body.removeChild(mirror);

    const margin = 48;
    const viewTop = el.scrollTop;
    const viewBottom = viewTop + el.clientHeight;

    if (matchTop < viewTop + margin) {
      el.scrollTop = Math.max(0, matchTop - margin);
    } else if (matchBottom > viewBottom - margin) {
      el.scrollTop = matchBottom - el.clientHeight + margin;
    }
  }

  /** Escape a user query so it is treated as literal text in a regular expression. */
  _escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** Build a Unicode-aware matcher using the current case and whole-word options. */
  _makeRegex(query) {
    const escaped = this._escapeRegex(query);
    const pattern = this.wholeWord
      ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`
      : escaped;
    return new RegExp(pattern, this.matchCase ? 'gu' : 'giu');
  }
}
