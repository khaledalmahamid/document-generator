/**
 * Exporter — collects settings, invokes the main-process export handlers,
 * and manages button loading state + toast notifications.
 */
class Exporter {
  /** Connect the font manager and template getter to export UI controls. */
  constructor(fonts, getTemplateId) {
    this.fonts          = fonts;
    this.getTemplateId  = getTemplateId;
    this.$btn     = document.getElementById('generate-btn');
    this.$label   = this.$btn.querySelector('.btn-label');
    this.$spinner = this.$btn.querySelector('.btn-spinner');
  }

  /** Read current values from the controls bar. */
  getSettings(markdownText, overrides = {}) {
    return {
      filename   : (overrides.filename || document.getElementById('filename').value.trim() || 'document'),
      format     : document.querySelector('input[name="format"]:checked').value,
      pageSize   : document.querySelector('input[name="pagesize"]:checked').value,
      pageMargins: readPageMargins(),
      headerText : document.getElementById('page-header').value,
      footerText : document.getElementById('page-footer').value,
      pageNumbers: document.getElementById('page-numbers').checked,
      theme      : window.documentStudioTheme || {},
      typography : this.fonts.getTypographyForExport(markdownText),
    };
  }

  /**
   * Run an export with the given markdown content.
   * Parses markdown → HTML, then calls the appropriate IPC handler.
   */
  async run(markdownText, { filename, quiet = false, templateId: templateOverride } = {}) {
    if (!markdownText.trim()) {
      if (!quiet) showToast('Please add some content before generating.', 'error');
      return { success: false, error: 'Document is empty.' };
    }

    if (!window.api?.parseContent) {
      if (!quiet) showToast('App failed to initialize. Quit and run npm start again.', 'error');
      return { success: false, error: 'App failed to initialize.' };
    }

    const templateId = templateOverride || this.getTemplateId();
    const settings = this.getSettings(markdownText, { filename });
    const { filename: outputName, format, pageSize, typography, pageMargins, headerText, footerText, pageNumbers, theme } = settings;
    let html;
    let contentType;
    try {
      [html, contentType] = await Promise.all([
        window.api.parseContent(markdownText, templateId),
        window.api.getContentType(markdownText),
      ]);
    } catch (err) {
      if (!quiet) showToast(`Could not parse content: ${err.message}`, 'error');
      return { success: false, error: err.message };
    }

    const hasHtmlStyles = contentType === 'html' && /<style\b|\sstyle\s*=|<link\b[^>]*stylesheet/i.test(markdownText);
    if (format === 'docx' && hasHtmlStyles && !quiet) {
      showToast('DOCX supports a limited CSS subset. Check the exported document.', 'error');
    }

    this._setLoading(true);

    try {
      const payload = {
        html, contentType, filename: outputName, pageSize, typography, templateId, rawText: markdownText,
        pageMargins, headerText, footerText, pageNumbers, theme,
      };
      const result = format === 'pdf'
        ? await window.api.exportPDF(payload)
        : await window.api.exportDOCX(payload);

      if (result.success) {
        if (!quiet) showToast(`${format.toUpperCase()} saved to Downloads.`);
        return result;
      } else {
        if (!quiet) showToast(`Export failed: ${result.error}`, 'error');
        return result;
      }
    } catch (err) {
      if (!quiet) showToast(`Unexpected error: ${err.message}`, 'error');
      return { success: false, error: err.message };
    } finally {
      this._setLoading(false);
    }
  }

  /** Disable the export button and swap its label for the progress spinner. */
  _setLoading(on) {
    this.$btn.disabled   = on;
    this.$label.hidden   = on;
    this.$spinner.hidden = !on;
  }
}

/** Convert the selected margin preset into inch values used by both exporters. */
function readPageMargins() {
  const presets = {
    narrow: { top: 0.5, right: 0.5, bottom: 0.5, left: 0.5 },
    normal: { top: 1, right: 1, bottom: 1, left: 1 },
    wide: { top: 1.25, right: 1.25, bottom: 1.25, left: 1.25 },
  };
  return presets[document.getElementById('page-margins').value] || presets.normal;
}

// ── Toast helper (module-level, shared across the app) ────────

let _toastTimer = null;

/** Show a transient success or error message in the shared app toast. */
function showToast(message, type = 'success') {
  const $toast = document.getElementById('toast');
  const $msg   = document.getElementById('toast-message');

  $toast.className      = `toast${type === 'error' ? ' error' : ''}`;
  $msg.textContent      = message;
  $toast.hidden         = false;

  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { $toast.hidden = true; }, 3800);
}
