/**
 * Exporter — collects settings, invokes the main-process export handlers,
 * and manages button loading state + toast notifications.
 */
class Exporter {
  constructor(fonts, getTemplateId) {
    this.fonts          = fonts;
    this.getTemplateId  = getTemplateId;
    this.$btn     = document.getElementById('generate-btn');
    this.$label   = this.$btn.querySelector('.btn-label');
    this.$spinner = this.$btn.querySelector('.btn-spinner');
  }

  /** Read current values from the controls bar. */
  getSettings(markdownText) {
    return {
      filename   : (document.getElementById('filename').value.trim() || 'document'),
      format     : document.querySelector('input[name="format"]:checked').value,
      pageSize   : document.querySelector('input[name="pagesize"]:checked').value,
      typography : this.fonts.getTypographyForExport(markdownText),
    };
  }

  /**
   * Run an export with the given markdown content.
   * Parses markdown → HTML, then calls the appropriate IPC handler.
   */
  async run(markdownText) {
    if (!markdownText.trim()) {
      showToast('Please add some content before generating.', 'error');
      return;
    }

    if (!window.api?.parseContent) {
      showToast('App failed to initialize. Quit and run npm start again.', 'error');
      return;
    }

    const templateId = this.getTemplateId();
    const { filename, format, pageSize, typography } = this.getSettings(markdownText);
    let html;
    try {
      html = await window.api.parseContent(markdownText, templateId);
    } catch (err) {
      showToast(`Could not parse content: ${err.message}`, 'error');
      return;
    }

    this._setLoading(true);

    try {
      const payload = { html, filename, pageSize, typography, templateId, rawText: markdownText };
      const result = format === 'pdf'
        ? await window.api.exportPDF(payload)
        : await window.api.exportDOCX(payload);

      if (result.success) {
        showToast(`${format.toUpperCase()} saved to Downloads.`);
      } else {
        showToast(`Export failed: ${result.error}`, 'error');
      }
    } catch (err) {
      showToast(`Unexpected error: ${err.message}`, 'error');
    } finally {
      this._setLoading(false);
    }
  }

  _setLoading(on) {
    this.$btn.disabled   = on;
    this.$label.hidden   = on;
    this.$spinner.hidden = !on;
  }
}

// ── Toast helper (module-level, shared across the app) ────────

let _toastTimer = null;

function showToast(message, type = 'success') {
  const $toast = document.getElementById('toast');
  const $msg   = document.getElementById('toast-message');

  $toast.className      = `toast${type === 'error' ? ' error' : ''}`;
  $msg.textContent      = message;
  $toast.hidden         = false;

  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { $toast.hidden = true; }, 3800);
}
