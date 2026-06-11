/**
 * FindReplace — find/replace bar for the editor textarea.
 */
class FindReplace {
  constructor(editor) {
    this.editor = editor;
    this.$bar = document.getElementById('find-replace-bar');
    this.$find = document.getElementById('fr-find');
    this.$replace = document.getElementById('fr-replace');
    this.$replaceRow = document.getElementById('fr-replace-row');
    this.$matchCount = document.getElementById('fr-match-count');

    this._lastQuery = '';
    this._matchIndex = 0;
    this._matches = [];
    this._mode = 'find';

    this._bindEvents();
  }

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
  }

  close() {
    this.$bar.hidden = true;
    this.editor.$el.focus();
  }

  isOpen() {
    return !this.$bar.hidden;
  }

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

  replaceCurrent() {
    const query = this.$find.value;
    if (!query) return;

    const text = this.editor.getValue();
    const { selectionStart, selectionEnd } = this.editor.$el;
    const selected = text.slice(selectionStart, selectionEnd);

    if (selected.toLowerCase() !== query.toLowerCase()) {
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

  replaceAll() {
    const query = this.$find.value;
    if (!query) return;

    const replacement = this.$replace.value;
    const text = this.editor.getValue();
    const re = new RegExp(this._escapeRegex(query), 'gi');
    const count = (text.match(re) || []).length;

    if (!count) {
      this._refreshMatches();
      return;
    }

    this.editor.setValue(text.replace(re, replacement));
    this._refreshMatches();
    this.editor.$el.focus();
  }

  _bindEvents() {
    this.$find.addEventListener('input', () => this._refreshMatches());

    document.getElementById('fr-next').addEventListener('click', () => this.findNext());
    document.getElementById('fr-prev').addEventListener('click', () => this.findPrevious());
    document.getElementById('fr-close').addEventListener('click', () => this.close());
    document.getElementById('fr-replace-btn').addEventListener('click', () => this.replaceCurrent());
    document.getElementById('fr-replace-all-btn').addEventListener('click', () => this.replaceAll());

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

  _getSelectedText() {
    const { selectionStart, selectionEnd } = this.editor.$el;
    return this.editor.getValue().slice(selectionStart, selectionEnd);
  }

  _refreshMatches() {
    const query = this.$find.value;
    const text = this.editor.getValue();

    this._matches = [];
    this._lastQuery = query;

    if (!query) {
      this.$matchCount.textContent = '';
      return;
    }

    const re = new RegExp(this._escapeRegex(query), 'gi');
    let match;
    while ((match = re.exec(text)) !== null) {
      this._matches.push({ start: match.index, end: match.index + match[0].length });
      if (match[0].length === 0) {
        re.lastIndex += 1;
      }
    }

    if (!this._matches.length) {
      this.$matchCount.textContent = 'No matches';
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

  _selectMatch(index) {
    const match = this._matches[index];
    if (!match) return;

    this._matchIndex = index;
    const el = this.editor.$el;
    el.focus();
    el.setSelectionRange(match.start, match.end);
    this._scrollToMatch(match.start, match.end);
    this.$matchCount.textContent = `${index + 1} of ${this._matches.length}`;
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

  _escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
