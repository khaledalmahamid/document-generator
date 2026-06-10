/**
 * Editor — manages the markdown textarea, word/char counts, and change events.
 */
class Editor {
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

  getValue() {
    return this.$el.value;
  }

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

  _emit(event, data) {
    (this._handlers[event] || []).forEach(fn => fn(data));
  }

  _updateCounts() {
    const text  = this.$el.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    this.$words.textContent = `Words: ${words.toLocaleString()}`;
    this.$chars.textContent = `Chars: ${text.length.toLocaleString()}`;

    if (this.$type && window.api?.getContentType) {
      const type = text.trim() ? window.api.getContentType(text) : 'markdown';
      const label = type === 'html' ? 'HTML' : 'Markdown';
      this.$type.textContent = `Format: ${label}`;
      this.$type.dataset.type = type;
    }
  }
}
