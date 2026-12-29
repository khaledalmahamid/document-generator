/**
 * Preview — renders Markdown or HTML into the live preview panel.
 */
class Preview {
  /** Cache preview elements and initialize the default document theme. */
  constructor() {
    this.$el = document.getElementById('preview');
    this.templateId = 'technical';
    this._renderVersion = 0;
    this.theme = { name: 'My Brand', brandName: '', accentColor: '#8a7136', logoData: '' };
  }

  /** Set the template identifier used by the parser for the next render. */
  setTemplateId(id) {
    this.templateId = id;
  }

  /** Apply the reusable brand theme to Markdown preview presentation. */
  setTheme(theme = {}) {
    this.theme = { ...this.theme, ...theme };
    this.$el.style.setProperty('--brand-accent', this.theme.accentColor || '#8a7136');
  }

  /** Parse and render text, ignoring stale responses from earlier edits. */
  async update(text) {
    const renderVersion = ++this._renderVersion;
    if (!text.trim()) {
      this.$el.className = 'preview-content markdown-document';
      this.$el.innerHTML =
        '<p class="preview-empty">Preview will appear here…</p>';
      return;
    }
    if (!window.api?.parseContent) {
      this.$el.innerHTML =
        '<p class="preview-error">Preview unavailable. Restart the app.</p>';
      return;
    }
    try {
      const [html, contentType] = await Promise.all([
        window.api.parseContent(text, this.templateId),
        window.api.getContentType(text),
      ]);
      if (renderVersion !== this._renderVersion) return;
      const documentClass = this.templateId === 'vendor-cr'
        ? 'vendor-document'
        : contentType === 'html' ? 'html-document' : 'markdown-document';
      this.$el.className = `preview-content ${documentClass}`;
      const brand = documentClass === 'markdown-document' ? this._brandHeader() : '';
      this.$el.innerHTML = `${brand}${html}`;
    } catch (err) {
      if (renderVersion !== this._renderVersion) return;
      this.$el.innerHTML =
        `<p class="preview-error">Preview error: ${err.message}</p>`;
    }
  }

  /** Returns the current rendered HTML (used for export). */
  getHTML() {
    return this.$el.innerHTML;
  }

  /** Build the optional name and logo header for Markdown documents. */
  _brandHeader() {
    const name = String(this.theme.brandName || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
    if (!name && !this.theme.logoData) return '';
    const logo = this.theme.logoData ? `<img alt="" src="${this.theme.logoData}">` : '';
    return `<div class="doc-brand-header">${logo}<span>${name}</span></div>`;
  }
}
