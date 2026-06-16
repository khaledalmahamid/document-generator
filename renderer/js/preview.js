/**
 * Preview — renders Markdown or HTML into the live preview panel.
 */
class Preview {
  constructor() {
    this.$el = document.getElementById('preview');
    this.templateId = 'technical';
  }

  setTemplateId(id) {
    this.templateId = id;
  }

  async update(text) {
    if (!text.trim()) {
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
      const html = await window.api.parseContent(text, this.templateId);
      this.$el.innerHTML = html;
    } catch (err) {
      this.$el.innerHTML =
        `<p class="preview-error">Preview error: ${err.message}</p>`;
    }
  }

  /** Returns the current rendered HTML (used for export). */
  getHTML() {
    return this.$el.innerHTML;
  }
}
