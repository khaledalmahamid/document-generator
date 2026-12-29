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
  const $recentDialog = document.getElementById('recent-projects-dialog');
  const $templatesDialog = document.getElementById('templates-dialog');
  const $presetsDialog = document.getElementById('presets-dialog');
  let currentProjectPath = '';
  let currentTheme = { name: 'My Brand', brandName: '', accentColor: '#8a7136', logoData: '' };
  let customTemplates = [];
  let exportPresets = [];
  let autosaveTimer = null;
  let htmlWarningTimer = null;
  let isHydrating = true;
  let contentTypeRequest = 0;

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

  /** Create a serializable project snapshot for autosave or a project file. */
  function createProjectSnapshot() {
    return {
      format: 'document-studio',
      version: 1,
      savedAt: new Date().toISOString(),
      filename: $filename.value.trim() || 'document',
      content: editor.getValue(),
      settings: readSettings(),
      projectPath: currentProjectPath,
    };
  }

  /** Debounce private autosave writes and report their status accessibly. */
  function queueAutosave() {
    if (isHydrating) return;
    clearTimeout(autosaveTimer);
    const status = document.getElementById('autosave-status');
    status.textContent = 'Saving draft…';
    autosaveTimer = setTimeout(async () => {
      const result = await window.api.saveDraft(createProjectSnapshot());
      status.textContent = result?.success ? `Saved locally · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Autosave unavailable';
    }, 700);
  }

  /** Refresh the warning when HTML is selected for DOCX conversion. */
  async function refreshHtmlWarning() {
    const requestId = ++contentTypeRequest;
    const isDocx = document.querySelector('input[name="format"]:checked').value === 'docx';
    const text = editor.getValue();
    const type = await window.api.getContentType(text);
    if (requestId !== contentTypeRequest) return;
    const hasStyles = /<style\b|\sstyle\s*=|<link\b[^>]*stylesheet|@import\b/i.test(text);
    document.getElementById('html-docx-warning').hidden = !(isDocx && type === 'html' && hasStyles);
  }

  /** Debounce content-mode checks while the user is typing. */
  function scheduleHtmlWarning() {
    clearTimeout(htmlWarningTimer);
    htmlWarningTimer = setTimeout(refreshHtmlWarning, 100);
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
    const project = createProjectSnapshot();
    const result = await window.api.saveProject({ path: currentProjectPath, project });
    if (result?.success) {
      currentProjectPath = result.path;
      queueAutosave();
      showToast('Project saved.');
    } else if (!result?.canceled) showToast(`Could not save project: ${result?.error || 'Unknown error'}`, 'error');
  }

  /** Open a .dstudio project and restore its editor text and saved settings. */
  async function openProject() {
    const result = await window.api.openProject();
    await openProjectResult(result);
  }

  /** Start a new document after clearing the recoverable local draft. */
  async function newDocument() {
    if (editor.getValue().trim() && !window.confirm('Start a new document? The current autosaved draft will be cleared.')) return;
    clearTimeout(autosaveTimer);
    await window.api.clearDraft();
    currentProjectPath = '';
    loadTemplate($template.value);
    refreshPreview(editor.getValue());
    document.getElementById('autosave-status').textContent = 'New draft';
  }

  /** Open a selected recent project and restore the editor and project settings. */
  async function openProjectResult(result) {
    if (!result || result.canceled) return;
    if (result.error) {
      showToast(`Could not open project: ${result.error}`, 'error');
      return;
    }
    currentProjectPath = result.path;
    $filename.value = result.project.filename || '';
    applySettings(result.project.settings);
    editor.setValue(result.project.content);
    refreshPreview(editor.getValue());
    $recentDialog.close();
    queueAutosave();
    showToast('Project opened.');
  }

  /** Populate and show recent project buttons from the main process. */
  async function showRecentProjects() {
    const list = document.getElementById('recent-project-list');
    const projects = await window.api.listRecentProjects();
    list.replaceChildren();
    if (!projects.length) {
      const empty = document.createElement('p');
      empty.className = 'saved-item-empty';
      empty.textContent = 'No recent projects yet.';
      list.appendChild(empty);
    }
    for (const project of projects) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'saved-item';
      button.textContent = project.name;
      const pathLabel = document.createElement('small');
      pathLabel.textContent = project.path;
      button.appendChild(pathLabel);
      button.addEventListener('click', () => window.api.openRecentProject(project.path).then(openProjectResult));
      list.appendChild(button);
    }
    $recentDialog.showModal();
  }

  /** Rebuild the custom-template list and renderer select from local storage. */
  async function refreshCustomTemplates(selectedId = '') {
    customTemplates = await window.api.listCustomTemplates();
    const select = document.getElementById('custom-template-list');
    select.replaceChildren(new Option('Choose a saved template…', ''));
    for (const template of customTemplates) select.add(new Option(template.name, template.id));
    let group = $template.querySelector('optgroup[data-custom-templates]');
    if (!group) {
      group = document.createElement('optgroup');
      group.label = 'My templates';
      group.dataset.customTemplates = 'true';
      $template.appendChild(group);
    }
    group.replaceChildren(...customTemplates.map(template => new Option(template.name, `custom:${template.id}`)));
    if (selectedId) select.value = selectedId;
  }

  /** Save current editor contents as a named local reusable template. */
  async function saveCustomTemplate() {
    const id = document.getElementById('custom-template-list').value || undefined;
    const name = document.getElementById('custom-template-name').value.trim();
    if (!name) {
      showToast('Enter a name for this template.', 'error');
      return;
    }
    const result = await window.api.saveCustomTemplate({ id, name, content: editor.getValue() });
    if (!result?.success) {
      showToast(result?.error || 'Could not save the template.', 'error');
      return;
    }
    await refreshCustomTemplates(result.template.id);
    $template.value = `custom:${result.template.id}`;
    showToast('Template saved on this Mac.');
    queueAutosave();
  }

  /** Load the selected user template into the editor and preview. */
  function loadCustomTemplate() {
    const template = customTemplates.find(item => item.id === document.getElementById('custom-template-list').value);
    if (!template) return;
    $template.value = `custom:${template.id}`;
    editor.setValue(template.content);
    $filename.value = sanitizeUiFilename(template.name);
    refreshPreview(editor.getValue());
    $templatesDialog.close();
    queueAutosave();
  }

  /** Delete the selected user template and return selection to the built-in one. */
  async function deleteCustomTemplate() {
    const id = document.getElementById('custom-template-list').value;
    if (!id) return;
    const result = await window.api.deleteCustomTemplate(id);
    if (result?.success) {
      await refreshCustomTemplates();
      $template.value = 'technical';
      showToast('Template deleted.');
    }
  }

  /** Load the user's saved export presets into the preset dialog. */
  async function refreshExportPresets(selectedId = '') {
    exportPresets = await window.api.listExportPresets();
    const select = document.getElementById('export-preset-list');
    select.replaceChildren(new Option('Choose a saved preset…', ''));
    for (const preset of exportPresets) select.add(new Option(preset.name, preset.id));
    if (selectedId) select.value = selectedId;
  }

  /** Save current format, page, font, and brand settings as a local preset. */
  async function saveExportPreset() {
    const id = document.getElementById('export-preset-list').value || undefined;
    const name = document.getElementById('export-preset-name').value.trim();
    if (!name) {
      showToast('Enter a name for this preset.', 'error');
      return;
    }
    const result = await window.api.saveExportPreset({ id, name, settings: readSettings() });
    if (!result?.success) {
      showToast(result?.error || 'Could not save the preset.', 'error');
      return;
    }
    await refreshExportPresets(result.preset.id);
    showToast('Export preset saved.');
  }

  /** Apply the chosen export settings without changing document text. */
  function applyExportPreset() {
    const preset = exportPresets.find(item => item.id === document.getElementById('export-preset-list').value);
    if (!preset) return;
    applySettings(preset.settings);
    $presetsDialog.close();
    refreshPreview(editor.getValue());
    scheduleHtmlWarning();
    queueAutosave();
    showToast(`Applied preset: ${preset.name}`);
  }

  /** Remove the currently selected export preset from local storage. */
  async function deleteExportPreset() {
    const id = document.getElementById('export-preset-list').value;
    if (!id) return;
    const result = await window.api.deleteExportPreset(id);
    if (result?.success) {
      await refreshExportPresets();
      showToast('Export preset deleted.');
    }
  }

  /** Convert a template label into a readable default output name. */
  function sanitizeUiFilename(value) {
    return value.trim().replace(/[<>:"/\\|?*]/g, '_').replace(/\s+/g, '_').slice(0, 100) || 'document';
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
    queueAutosave();
    scheduleHtmlWarning();
  });

  fonts.on('change', () => refreshPreview(editor.getValue()));

  // ── Template switching ────────────────────────────────────────

  /** Replace the editor content with a named built-in template. */
  function loadTemplate(name) {
    const customId = name.startsWith('custom:') ? name.slice('custom:'.length) : '';
    const content = customId
      ? customTemplates.find(template => template.id === customId)?.content
      : TEMPLATES[name];
    if (content) editor.setValue(content);
    if (name === 'vendor-cr') {
      $filename.value = 'vendor-cr';
    }
  }

  $template.addEventListener('change', (e) => loadTemplate(e.target.value));

  document.querySelectorAll('#controls input, #controls select, #page-settings-dialog input, #page-settings-dialog select').forEach((control) => {
    control.addEventListener('change', queueAutosave);
    control.addEventListener('input', queueAutosave);
  });
  document.querySelectorAll('input[name="format"]').forEach((radio) => radio.addEventListener('change', refreshHtmlWarning));

  document.getElementById('new-document-btn').addEventListener('click', newDocument);
  document.getElementById('recent-projects-btn').addEventListener('click', showRecentProjects);
  document.getElementById('custom-templates-btn').addEventListener('click', async () => {
    const selectedId = $template.value.startsWith('custom:') ? $template.value.slice('custom:'.length) : '';
    await refreshCustomTemplates(selectedId);
    const selected = customTemplates.find(item => item.id === selectedId);
    document.getElementById('custom-template-name').value = selected?.name || '';
    $templatesDialog.showModal();
  });
  document.getElementById('custom-template-list').addEventListener('change', (event) => {
    const selected = customTemplates.find(item => item.id === event.target.value);
    document.getElementById('custom-template-name').value = selected?.name || '';
  });
  document.getElementById('save-custom-template-btn').addEventListener('click', saveCustomTemplate);
  document.getElementById('load-custom-template-btn').addEventListener('click', loadCustomTemplate);
  document.getElementById('delete-custom-template-btn').addEventListener('click', deleteCustomTemplate);

  document.getElementById('export-presets-btn').addEventListener('click', async () => {
    await refreshExportPresets();
    document.getElementById('export-preset-name').value = '';
    $presetsDialog.showModal();
  });
  document.getElementById('export-preset-list').addEventListener('change', (event) => {
    const selected = exportPresets.find(item => item.id === event.target.value);
    document.getElementById('export-preset-name').value = selected?.name || '';
  });
  document.getElementById('save-export-preset-btn').addEventListener('click', saveExportPreset);
  document.getElementById('apply-export-preset-btn').addEventListener('click', applyExportPreset);
  document.getElementById('delete-export-preset-btn').addEventListener('click', deleteExportPreset);

  document.getElementById('batch-export-btn').addEventListener('click', async () => {
    const button = document.getElementById('batch-export-btn');
    button.disabled = true;
    button.textContent = 'Exporting…';
    try {
      const selection = await window.api.chooseBatchFiles();
      if (selection?.canceled) return;
      if (selection?.error) {
        showToast(selection.error, 'error');
        return;
      }
      let completed = 0;
      let failed = 0;
      let styledHtmlCount = 0;
      const docxSelected = document.querySelector('input[name="format"]:checked').value === 'docx';
      for (const file of selection.files) {
        const isVendorCr = /^---\r?\ntemplate:\s*vendor-cr\b/m.test(file.content);
        if (docxSelected && /<style\b|\sstyle\s*=|<link\b[^>]*stylesheet|@import\b/i.test(file.content)) styledHtmlCount += 1;
        const result = await exporter.run(file.content, {
          filename: sanitizeUiFilename(file.filename),
          quiet: true,
          templateId: isVendorCr ? 'vendor-cr' : 'generic',
        });
        if (result?.success) completed += 1;
        else failed += 1;
      }
      if (selection.files.length) {
        const resultText = failed ? `Batch finished: ${completed} exported, ${failed} failed.` : `Batch finished: ${completed} documents exported.`;
        showToast(styledHtmlCount ? `${resultText} Review CSS in ${styledHtmlCount} DOCX file(s).` : resultText, failed || styledHtmlCount ? 'error' : 'success');
      }
    } finally {
      button.disabled = false;
      button.textContent = 'Batch export';
    }
  });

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
      queueAutosave();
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
    queueAutosave();
  });

  window.api.onMenuAction((action) => {
    if (action === 'open') openProject();
    if (action === 'save') saveProject();
    if (action === 'new') newDocument();
  });

  // ── Generate button ───────────────────────────────────────────

  document.getElementById('generate-btn').addEventListener('click', () => {
    exporter.run(editor.getValue());
  });

  // ── Resizable divider ─────────────────────────────────────────

  initDivider();

  // ── Boot ──────────────────────────────────────────────────────

  await refreshCustomTemplates();
  await refreshExportPresets();
  currentTheme = { ...currentTheme, ...(await window.api.loadTheme() || {}) };
  window.documentStudioTheme = currentTheme;
  fillThemeDialog();
  preview.setTheme(currentTheme);

  const draft = await window.api.loadDraft();
  if (draft?.project?.content) {
    currentProjectPath = draft.project.projectPath || '';
    $filename.value = draft.project.filename || 'document';
    applySettings(draft.project.settings);
    editor.setValue(draft.project.content);
    document.getElementById('autosave-status').textContent = `Recovered draft · ${new Date(draft.savedAt).toLocaleString()}`;
  } else {
    loadTemplate($template.value);
    document.getElementById('autosave-status').textContent = 'Drafts save locally as you work';
  }
  isHydrating = false;
  refreshPreview(editor.getValue());
  refreshHtmlWarning();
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
