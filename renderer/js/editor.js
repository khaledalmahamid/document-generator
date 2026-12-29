/**
 * Editor — manages the markdown textarea, word/char counts, and change events.
 */
class Editor {
  /** Connect textarea input, counters, format label, and change listeners. */
  constructor() {
    this.$el    = document.getElementById('editor');
    this.$words = document.getElementById('word-count');
    this.$chars = document.getElementById('char-count');
    this.$type  = document.getElementById('content-type');
    this._handlers = {};

    this.$el.addEventListener('input', () => {
      this._updateCounts();
      this._emit('change', this.$el.value);
    });
  }

  /** Return the current editor text. */
  getValue() {
    return this.$el.value;
  }

  /** Replace editor text, update counts, and notify change listeners. */
  setValue(text) {
    this.$el.value = text;
    this._updateCounts();
    this._emit('change', text);
  }

  /** Register a listener for 'change' events. */
  on(event, fn) {
    if (!this._handlers[event]) this._handlers[event] = [];
    this._handlers[event].push(fn);
  }

  /** Notify a snapshot of listeners registered for the supplied editor event. */
  _emit(event, data) {
    (this._handlers[event] || []).forEach(fn => fn(data));
  }

  /** Refresh word/character totals and asynchronously detect the content mode. */
  _updateCounts() {
    const text  = this.$el.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    this.$words.textContent = `Words: ${words.toLocaleString()}`;
    this.$chars.textContent = `Chars: ${text.length.toLocaleString()}`;

    if (this.$type && window.api?.getContentType) {
      const label = !text.trim() ? 'Markdown' : null;
      if (label) {
        this.$type.textContent = `Format: ${label}`;
        this.$type.dataset.type = 'markdown';
        return;
      }
      window.api.getContentType(text).then((type) => {
        this.$type.textContent = `Format: ${type === 'html' ? 'HTML' : 'Markdown'}`;
        this.$type.dataset.type = type;
      }).catch(() => {
        this.$type.textContent = 'Format: Markdown';
        this.$type.dataset.type = 'markdown';
      });
    }
  }
}
