const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  /** Ask the main process to classify editor content as HTML or Markdown. */
  getContentType(text) {
    return ipcRenderer.invoke('get-content-type', text);
  },

  /** Parse editor content using the selected document template. */
  parseContent(text, templateId) {
    return ipcRenderer.invoke('parse-content', { text, templateId });
  },

  /** Subscribe renderer code to allow-listed native menu actions. */
  onMenuAction(callback) {
    const actions = ['menu-find', 'menu-replace', 'menu-find-next', 'menu-find-prev', 'menu-open', 'menu-save', 'menu-new'];
    const map = {
      'menu-find': 'find',
      'menu-replace': 'replace',
      'menu-find-next': 'find-next',
      'menu-find-prev': 'find-prev',
      'menu-open': 'open',
      'menu-save': 'save',
      'menu-new': 'new',
    };
    actions.forEach((channel) => {
      ipcRenderer.on(channel, () => callback(map[channel]));
    });
  },

  /** Compatibility wrapper for rendering Markdown without a template id. */
  parseMarkdown(text) {
    return ipcRenderer.invoke('parse-content', text);
  },

  /** Request local PDF generation with the supplied document and settings. */
  exportPDF(data) {
    return ipcRenderer.invoke('export-pdf', data);
  },

  /** Request local DOCX generation with the supplied document and settings. */
  exportDOCX(data) {
    return ipcRenderer.invoke('export-docx', data);
  },

  /** Show a file picker and return a validated Document Studio project. */
  openProject() {
    return ipcRenderer.invoke('open-project');
  },

  /** Save a Document Studio project through the main-process file handler. */
  saveProject(data) {
    return ipcRenderer.invoke('save-project', data);
  },

  /** List recent project path and display metadata from the main process. */
  listRecentProjects() {
    return ipcRenderer.invoke('list-recent-projects');
  },

  /** Open a project only when its path is already in the recent-project list. */
  openRecentProject(filePath) {
    return ipcRenderer.invoke('open-recent-project', filePath);
  },

  /** Persist and restore the latest autosave snapshot without a file dialog. */
  saveDraft(project) {
    return ipcRenderer.invoke('save-draft', project);
  },

  loadDraft() {
    return ipcRenderer.invoke('load-draft');
  },

  clearDraft() {
    return ipcRenderer.invoke('clear-draft');
  },

  /** Read multiple bounded Markdown, HTML, or text files for batch export. */
  chooseBatchFiles() {
    return ipcRenderer.invoke('choose-batch-files');
  },

  /** List local user templates and write or remove one template. */
  listCustomTemplates() {
    return ipcRenderer.invoke('list-custom-templates');
  },

  saveCustomTemplate(template) {
    return ipcRenderer.invoke('save-custom-template', template);
  },

  deleteCustomTemplate(id) {
    return ipcRenderer.invoke('delete-custom-template', id);
  },

  /** List local export presets and write or remove a preset. */
  listExportPresets() {
    return ipcRenderer.invoke('list-export-presets');
  },

  saveExportPreset(preset) {
    return ipcRenderer.invoke('save-export-preset', preset);
  },

  deleteExportPreset(id) {
    return ipcRenderer.invoke('delete-export-preset', id);
  },

  /** Show a file picker and return an embedded image or font data URL. */
  chooseAsset(type) {
    return ipcRenderer.invoke('choose-asset', type);
  },

  /** Load the user's saved reusable brand theme. */
  loadTheme() {
    return ipcRenderer.invoke('load-theme');
  },

  /** Persist the user's reusable brand theme. */
  saveTheme(theme) {
    return ipcRenderer.invoke('save-theme', theme);
  },
});
