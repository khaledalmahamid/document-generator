const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getContentType(text) {
    return ipcRenderer.invoke('get-content-type', text);
  },

  parseContent(text, templateId) {
    return ipcRenderer.invoke('parse-content', { text, templateId });
  },

  onMenuAction(callback) {
    const actions = ['menu-find', 'menu-replace', 'menu-find-next', 'menu-find-prev'];
    const map = {
      'menu-find': 'find',
      'menu-replace': 'replace',
      'menu-find-next': 'find-next',
      'menu-find-prev': 'find-prev',
    };
    actions.forEach((channel) => {
      ipcRenderer.on(channel, () => callback(map[channel]));
    });
  },

  parseMarkdown(text) {
    return ipcRenderer.invoke('parse-content', text);
  },

  exportPDF(data) {
    return ipcRenderer.invoke('export-pdf', data);
  },

  exportDOCX(data) {
    return ipcRenderer.invoke('export-docx', data);
  },
});
