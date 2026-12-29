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
    const actions = ['menu-find', 'menu-replace', 'menu-find-next', 'menu-find-prev', 'menu-open', 'menu-save'];
    const map = {
      'menu-find': 'find',
      'menu-replace': 'replace',
      'menu-find-next': 'find-next',
      'menu-find-prev': 'find-prev',
      'menu-open': 'open',
      'menu-save': 'save',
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
