/**
 * app.js — bootstraps the application, wires components together,
 * and sets up the resizable divider.
 */

document.addEventListener('DOMContentLoaded', async () => {
  const editor       = new Editor();
  const findReplace  = new FindReplace(editor);
  const fonts        = new FontManager();
  const preview      = new Preview();
  const exporter     = new Exporter(fonts, () => $template.value);

  const $template = document.getElementById('template');
  const $filename = document.getElementById('filename');
  const $pageDialog = document.getElementById('page-settings-dialog');
  const $themeDialog = document.getElementById('theme-dialog');
  let currentProjectPath = '';
  let currentTheme = { name: 'My Brand', brandName: '', accentColor: '#8a7136', logoData: '' };

  /** Apply font and brand settings before refreshing the document preview. */
  function refreshPreview(text) {
    fonts.applyForText(text);
    preview.setTemplateId($template.value);
    preview.setTheme(currentTheme);
    preview.update(text);
  }

  /** Read all user-facing export controls into a project-settings object. */
  function readSettings() {
    return {
      templateId: $template.value,
      format: document.querySelector('input[name="format"]:checked').value,
      pageSize: document.querySelector('input[name="pagesize"]:checked').value,
      margins: document.getElementById('page-margins').value,
      headerText: document.getElementById('page-header').value,
      footerText: document.getElementById('page-footer').value,
      pageNumbers: document.getElementById('page-numbers').checked,
      fontKey: fonts.getSelectedKey(),
      localFont: fonts.localFont,
      theme: currentTheme,
    };
  }

  /** Restore saved export and brand settings into their corresponding controls. */
  function applySettings(settings = {}) {
    if (settings.templateId && [...$template.options].some(option => option.value === settings.templateId)) $template.value = settings.templateId;
    if (settings.format) {
      const format = document.querySelector(`input[name="format"][value="${settings.format}"]`);
      if (format) format.checked = true;
    }
    if (settings.pageSize) {
      const size = document.querySelector(`input[name="pagesize"][value="${settings.pageSize}"]`);
      if (size) size.checked = true;
    }
    document.getElementById('page-margins').value = settings.margins || 'normal';
    document.getElementById('page-header').value = settings.headerText || '';
    document.getElementById('page-footer').value = settings.footerText || '';
    document.getElementById('page-numbers').checked = Boolean(settings.pageNumbers);
    if (settings.localFont?.dataUrl) fonts.setLocalFont(settings.localFont);
    if (settings.fontKey && (settings.fontKey !== 'local-file' || settings.localFont?.dataUrl)) fonts.$select.value = settings.fontKey;
    currentTheme = { ...currentTheme, ...(settings.theme || {}) };
    window.documentStudioTheme = currentTheme;
    fillThemeDialog();
    preview.setTheme(currentTheme);
  }

  /** Save editor content and current settings to a .dstudio project file. */
  async function saveProject() {
    const project = {
      format: 'document-studio',
      version: 1,
      savedAt: new Date().toISOString(),
      filename: $filename.value.trim() || 'document',
      content: editor.getValue(),
      settings: readSettings(),
    };
    const result = await window.api.saveProject({ path: currentProjectPath, project });
    if (result?.success) {
      currentProjectPath = result.path;
      showToast('Project saved.');
    } else if (!result?.canceled) showToast(`Could not save project: ${result?.error || 'Unknown error'}`, 'error');
  }

  /** Open a .dstudio project and restore its editor text and saved settings. */
  async function openProject() {
    const result = await window.api.openProject();
    if (result?.canceled) return;
    if (result?.error) {
      showToast(`Could not open project: ${result.error}`, 'error');
      return;
    }
    currentProjectPath = result.path;
    $filename.value = result.project.filename || '';
    applySettings(result.project.settings);
    editor.setValue(result.project.content);
    refreshPreview(editor.getValue());
    showToast('Project opened.');
  }

  /** Populate the reusable theme dialog from the current saved theme state. */
  function fillThemeDialog() {
    document.getElementById('theme-name').value = currentTheme.name || 'My Brand';
    document.getElementById('brand-name').value = currentTheme.brandName || '';
    document.getElementById('brand-color').value = currentTheme.accentColor || '#8a7136';
    document.getElementById('brand-logo-name').textContent = currentTheme.logoName || (currentTheme.logoData ? 'Logo selected' : 'No logo selected');
  }

  /** Ask the main process to select a local asset and report any file errors. */
  async function chooseAsset(type) {
    const result = await window.api.chooseAsset(type);
    if (result?.canceled) return null;
    if (result?.error) {
      showToast(result.error, 'error');
      return null;
    }
    return result;
  }

  /** Insert text at the editor selection and dispatch the normal input event. */
  function insertAtCursor(value) {
    const textarea = editor.$el;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    textarea.setRangeText(value, start, end, 'end');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    textarea.focus();
  }

  /** Insert a block with blank-line boundaries so Markdown stays parseable. */
  function insertBlockAtCursor(value) {
    const textarea = editor.$el;
    const text = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const prefix = start > 0 && text[start - 1] !== '\n' ? '\n\n' : '';
    const suffix = end < text.length && text[end] !== '\n' ? '\n\n' : '';
    insertAtCursor(`${prefix}${value}${suffix}`);
  }

  // ── Live preview ──────────────────────────────────────────────

  // Debounce preview updates so fast typing doesn't choke the parser
  let previewTimer = null;
  editor.on('change', (text) => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => refreshPreview(text), 80);
  });

  fonts.on('change', () => refreshPreview(editor.getValue()));

  // ── Template switching ────────────────────────────────────────

  /** Replace the editor content with a named built-in template. */
  function loadTemplate(name) {
    const content = TEMPLATES[name];
    if (content) editor.setValue(content);
    if (name === 'vendor-cr') {
      $filename.value = 'vendor-cr';
    }
  }

  $template.addEventListener('change', (e) => loadTemplate(e.target.value));

  document.getElementById('open-project-btn').addEventListener('click', openProject);
  document.getElementById('save-project-btn').addEventListener('click', saveProject);
  document.getElementById('insert-image-btn').addEventListener('click', async () => {
    const asset = await chooseAsset('image');
    if (asset) insertBlockAtCursor(`<img src="${asset.dataUrl}" alt="${asset.name.replace(/[&<>"']/g, '')}" style="max-width:100%;height:auto">`);
  });
  document.getElementById('local-font-btn').addEventListener('click', async () => {
    const asset = await chooseAsset('font');
    if (asset) {
      fonts.setLocalFont(asset);
      showToast(`Using local font: ${asset.name}`);
    }
  });

  document.getElementById('page-settings-btn').addEventListener('click', () => $pageDialog.showModal());
  document.getElementById('insert-page-break-btn').addEventListener('click', () => {
    $pageDialog.close();
    insertAtCursor('\n<div class="page-break"></div>\n');
    showToast('Page break inserted.');
  });

  document.getElementById('theme-settings-btn').addEventListener('click', () => {
    fillThemeDialog();
    $themeDialog.showModal();
  });
  document.getElementById('choose-brand-logo').addEventListener('click', async () => {
    const asset = await chooseAsset('image');
    if (!asset) return;
    currentTheme.logoData = asset.dataUrl;
    currentTheme.logoName = asset.name;
    fillThemeDialog();
  });
  document.getElementById('clear-brand-logo').addEventListener('click', () => {
    currentTheme.logoData = '';
    currentTheme.logoName = '';
    fillThemeDialog();
  });
  document.getElementById('save-theme-btn').addEventListener('click', async () => {
    currentTheme = {
      name: document.getElementById('theme-name').value.trim() || 'My Brand',
      brandName: document.getElementById('brand-name').value.trim(),
      accentColor: document.getElementById('brand-color').value,
      logoData: currentTheme.logoData || '',
      logoName: currentTheme.logoName || '',
    };
    window.documentStudioTheme = currentTheme;
    const result = await window.api.saveTheme(currentTheme);
    preview.setTheme(currentTheme);
    refreshPreview(editor.getValue());
    if (result.success) showToast('Brand theme saved for reuse.');
    else showToast(`Could not save theme: ${result.error || 'Unknown error'}`, 'error');
  });

  window.api.onMenuAction((action) => {
    if (action === 'open') openProject();
    if (action === 'save') saveProject();
  });

  // ── Generate button ───────────────────────────────────────────

  document.getElementById('generate-btn').addEventListener('click', () => {
    exporter.run(editor.getValue());
  });

  // ── Resizable divider ─────────────────────────────────────────

  initDivider();

  // ── Boot ──────────────────────────────────────────────────────

  loadTemplate($template.value);
  currentTheme = { ...currentTheme, ...(await window.api.loadTheme() || {}) };
  window.documentStudioTheme = currentTheme;
  fillThemeDialog();
  preview.setTheme(currentTheme);
  refreshPreview(editor.getValue());
});

/**
 * Makes the centre divider draggable so users can resize the editor/preview split.
 */
function initDivider() {
  const $divider = document.getElementById('divider');
  const $left    = document.getElementById('editor-panel');
  const $right   = document.getElementById('preview-panel');
  const $ws      = document.getElementById('workspace');

  let dragging = false;
  let startX   = 0;
  let startW   = 0;

  $divider.addEventListener('mousedown', (e) => {
    dragging = true;
    startX   = e.clientX;
    startW   = $left.getBoundingClientRect().width;
    $divider.classList.add('dragging');
    document.body.style.cursor      = 'col-resize';
    document.body.style.userSelect  = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const totalW  = $ws.getBoundingClientRect().width - 1; // subtract divider
    const newW    = Math.max(240, Math.min(startW + (e.clientX - startX), totalW - 240));
    const pct     = (newW / totalW) * 100;
    $left.style.flex  = `0 0 ${pct}%`;
    $right.style.flex = `0 0 ${100 - pct}%`;
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    $divider.classList.remove('dragging');
    document.body.style.cursor     = '';
    document.body.style.userSelect = '';
  });
}
