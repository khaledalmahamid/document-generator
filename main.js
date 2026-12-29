const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { getContentType, parseContent } = require('./content-parser');
const { fillVendorCrDocx } = require('./vendor-cr-filler');
const { sanitizeFilename, normalizePageMargins, escapeHtml, normalizeTheme } = require('./main-utils');

let mainWindow;

/** Create the main application window with a restricted renderer context. */
function createWindow() {
  const isMac = process.platform === 'darwin';
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    ...(isMac ? { trafficLightPosition: { x: 16, y: 13 } } : {}),
    backgroundColor: '#1a1a1a',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  const appPageUrl = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url === appPageUrl) return;
    event.preventDefault();
    openExternalUrl(url);
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  setupMenu(mainWindow);
}

/** Build the native application menu and route shortcuts to the renderer. */
function setupMenu(win) {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    }] : []),
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        { type: 'separator' },
        {
          label: 'Find',
          accelerator: 'CmdOrCtrl+F',
          click: () => win.webContents.send('menu-find'),
        },
        {
          label: 'Find Next',
          accelerator: 'CmdOrCtrl+G',
          click: () => win.webContents.send('menu-find-next'),
        },
        {
          label: 'Find Previous',
          accelerator: 'CmdOrCtrl+Shift+G',
          click: () => win.webContents.send('menu-find-prev'),
        },
        {
          label: 'Replace',
          accelerator: 'CmdOrCtrl+R',
          click: () => win.webContents.send('menu-replace'),
        },
      ],
    },
    {
      label: 'File',
      submenu: [
        { label: 'New Document', accelerator: 'CmdOrCtrl+N', click: () => win.webContents.send('menu-new') },
        { type: 'separator' },
        { label: 'Open Document…', accelerator: 'CmdOrCtrl+O', click: () => win.webContents.send('menu-open') },
        { label: 'Save Document', accelerator: 'CmdOrCtrl+S', click: () => win.webContents.send('menu-save') },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Project handlers keep project-file dialogs and persistence in the main process.
ipcMain.handle('open-project', async (event) => {
  if (!isTrustedMainFrame(event)) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Document Studio Project',
    properties: ['openFile'],
    filters: [{ name: 'Document Studio', extensions: ['dstudio'] }, { name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  try {
    const project = readProjectFile(result.filePaths[0]);
    rememberRecentProject(result.filePaths[0]);
    return { canceled: false, path: result.filePaths[0], project };
  } catch (error) {
    return { canceled: false, error: error.message };
  }
});

/** Validate and persist a renderer-supplied Document Studio project. */
ipcMain.handle('save-project', async (event, payload = {}) => {
  if (!isTrustedMainFrame(event)) return { success: false, error: 'Request not allowed.' };
  const project = payload?.project;
  if (!project || project.format !== 'document-studio' || typeof project.content !== 'string') {
    return { success: false, error: 'Project data is invalid.' };
  }
  let filePath = typeof payload.path === 'string' ? payload.path : '';
  if (!filePath) {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Document Studio Project',
      defaultPath: `${sanitizeFilename(project.filename || 'document')}.dstudio`,
      filters: [{ name: 'Document Studio', extensions: ['dstudio'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    filePath = result.filePath;
  }
  if (path.extname(filePath).toLowerCase() !== '.dstudio') filePath += '.dstudio';
  try {
    fs.writeFileSync(filePath, JSON.stringify(project, null, 2), { mode: 0o600 });
    rememberRecentProject(filePath);
    return { success: true, path: filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

/** Return metadata for recently opened projects that still exist on disk. */
ipcMain.handle('list-recent-projects', (event) => {
  if (!isTrustedMainFrame(event)) return [];
  const saved = readJsonFile(userDataFile('recent-projects.json'), []);
  const projects = Array.isArray(saved) ? saved : [];
  const valid = projects.filter(item => typeof item?.path === 'string' && fs.existsSync(item.path)).slice(0, 12);
  writeJsonFile(userDataFile('recent-projects.json'), valid);
  return valid.map(item => ({ path: item.path, name: item.name || path.basename(item.path, '.dstudio'), modifiedAt: item.modifiedAt || '' }));
});

/** Open a recent project after revalidating its path and project contents. */
ipcMain.handle('open-recent-project', (event, filePath) => {
  if (!isTrustedMainFrame(event) || typeof filePath !== 'string') return { canceled: true };
  try {
    const stored = readJsonFile(userDataFile('recent-projects.json'), []);
    const recent = Array.isArray(stored) ? stored : [];
    if (!recent.some(item => item.path === filePath) || !fs.existsSync(filePath)) {
      throw new Error('This recent project is no longer available.');
    }
    const project = readProjectFile(filePath);
    rememberRecentProject(filePath);
    return { canceled: false, path: filePath, project };
  } catch (error) {
    return { canceled: false, error: error.message };
  }
});

/** Save a private autosave snapshot without prompting for a project path. */
ipcMain.handle('save-draft', (event, project) => {
  if (!isTrustedMainFrame(event) || !isProjectData(project)) return { success: false };
  return writeJsonFile(userDataFile('autosave-draft.json'), { savedAt: new Date().toISOString(), project });
});

/** Load the last valid autosave snapshot, if one exists. */
ipcMain.handle('load-draft', (event) => {
  if (!isTrustedMainFrame(event)) return null;
  const draft = readJsonFile(userDataFile('autosave-draft.json'), null);
  return draft && isProjectData(draft.project) ? draft : null;
});

/** Remove the current autosave snapshot after the user starts a new document. */
ipcMain.handle('clear-draft', (event) => {
  if (!isTrustedMainFrame(event)) return { success: false };
  try { fs.rmSync(userDataFile('autosave-draft.json'), { force: true }); return { success: true }; }
  catch (error) { return { success: false, error: error.message }; }
});

/** Return validated custom templates saved in this user's app data. */
ipcMain.handle('list-custom-templates', (event) => {
  if (!isTrustedMainFrame(event)) return [];
  const saved = readJsonFile(userDataFile('custom-templates.json'), []);
  return (Array.isArray(saved) ? saved : []).filter(isCustomTemplate);
});

/** Create or update one reusable template, with local size and count limits. */
ipcMain.handle('save-custom-template', (event, template = {}) => {
  if (!isTrustedMainFrame(event) || !isCustomTemplate(template)) return { success: false, error: 'Template data is invalid.' };
  const stored = readJsonFile(userDataFile('custom-templates.json'), []);
  const templates = (Array.isArray(stored) ? stored : []).filter(isCustomTemplate);
  const existingIndex = templates.findIndex(item => item.id === template.id);
  if (existingIndex < 0 && templates.length >= 50) return { success: false, error: 'You can save up to 50 custom templates.' };
  const saved = { id: template.id || crypto.randomUUID(), name: template.name.trim().slice(0, 80), content: template.content };
  if (existingIndex < 0) templates.push(saved);
  else templates[existingIndex] = saved;
  return writeJsonFile(userDataFile('custom-templates.json'), templates, { template: saved });
});

/** Delete a custom template by its opaque local id. */
ipcMain.handle('delete-custom-template', (event, id) => {
  if (!isTrustedMainFrame(event) || typeof id !== 'string') return { success: false };
  const stored = readJsonFile(userDataFile('custom-templates.json'), []);
  const templates = (Array.isArray(stored) ? stored : []).filter(isCustomTemplate).filter(item => item.id !== id);
  return writeJsonFile(userDataFile('custom-templates.json'), templates);
});

/** Return validated export presets saved in this user's app data. */
ipcMain.handle('list-export-presets', (event) => {
  if (!isTrustedMainFrame(event)) return [];
  const saved = readJsonFile(userDataFile('export-presets.json'), []);
  return (Array.isArray(saved) ? saved : []).filter(isExportPreset);
});

/** Create or update an export preset with its named settings snapshot. */
ipcMain.handle('save-export-preset', (event, preset = {}) => {
  if (!isTrustedMainFrame(event) || !isExportPreset(preset)) return { success: false, error: 'Preset data is invalid.' };
  const stored = readJsonFile(userDataFile('export-presets.json'), []);
  const presets = (Array.isArray(stored) ? stored : []).filter(isExportPreset);
  const existingIndex = presets.findIndex(item => item.id === preset.id);
  if (existingIndex < 0 && presets.length >= 50) return { success: false, error: 'You can save up to 50 export presets.' };
  const saved = { id: preset.id || crypto.randomUUID(), name: preset.name.trim().slice(0, 80), settings: preset.settings };
  if (existingIndex < 0) presets.push(saved);
  else presets[existingIndex] = saved;
  return writeJsonFile(userDataFile('export-presets.json'), presets, { preset: saved });
});

/** Delete an export preset by its opaque local id. */
ipcMain.handle('delete-export-preset', (event, id) => {
  if (!isTrustedMainFrame(event) || typeof id !== 'string') return { success: false };
  const stored = readJsonFile(userDataFile('export-presets.json'), []);
  const presets = (Array.isArray(stored) ? stored : []).filter(isExportPreset).filter(item => item.id !== id);
  return writeJsonFile(userDataFile('export-presets.json'), presets);
});

/** Read a bounded selection of supported source files for sequential batch export. */
ipcMain.handle('choose-batch-files', async (event) => {
  if (!isTrustedMainFrame(event)) return { canceled: true };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose Documents to Export',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Documents', extensions: ['md', 'markdown', 'txt', 'html', 'htm'] }],
  });
  if (result.canceled) return { canceled: true };
  if (result.filePaths.length > 25) return { canceled: false, error: 'Choose 25 files or fewer per batch.' };
  try {
    const files = result.filePaths.map(filePath => {
      if (fs.statSync(filePath).size > 5 * 1024 * 1024) throw new Error(`${path.basename(filePath)} is larger than 5 MB.`);
      return { filename: path.basename(filePath, path.extname(filePath)), content: fs.readFileSync(filePath, 'utf8') };
    });
    return { canceled: false, files };
  } catch (error) {
    return { canceled: false, error: error.message };
  }
});

// Asset selection returns bounded, embedded data URLs to the renderer.
ipcMain.handle('choose-asset', async (event, assetType) => {
  if (!isTrustedMainFrame(event)) return { canceled: true };
  const isFont = assetType === 'font';
  const result = await dialog.showOpenDialog(mainWindow, {
    title: isFont ? 'Choose a Local Font' : 'Choose an Image',
    properties: ['openFile'],
    filters: isFont
      ? [{ name: 'Font Files', extensions: ['ttf', 'otf', 'woff', 'woff2'] }]
      : [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'] }],
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  try {
    const filePath = result.filePaths[0];
    const stat = fs.statSync(filePath);
    if (stat.size > 15 * 1024 * 1024) throw new Error('The selected file must be 15 MB or smaller.');
    const ext = path.extname(filePath).toLowerCase();
    const mime = ({
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
      '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.otf': 'font/otf',
      '.woff': 'font/woff', '.woff2': 'font/woff2',
    })[ext];
    if (!mime) throw new Error('This file type is not supported.');
    return { canceled: false, name: path.basename(filePath, ext), dataUrl: `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}` };
  } catch (error) {
    return { canceled: false, error: error.message };
  }
});

/** Load the saved brand theme for the trusted app window. */
ipcMain.handle('load-theme', async (event) => {
  if (!isTrustedMainFrame(event)) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'brand-theme.json'), 'utf8'));
  } catch (_) {
    return null;
  }
});

/** Persist the reusable brand theme in the app's user data directory. */
ipcMain.handle('save-theme', async (event, theme) => {
  if (!isTrustedMainFrame(event) || !theme || typeof theme !== 'object') return { success: false };
  try {
    fs.writeFileSync(path.join(app.getPath('userData'), 'brand-theme.json'), JSON.stringify(theme, null, 2), { mode: 0o600 });
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ─── Content parsing ─────────────────────────────────────────────────────────

/** Return a safe content mode label for the trusted renderer. */
ipcMain.handle('get-content-type', (event, text) => {
  if (!isTrustedMainFrame(event)) return 'markdown';
  return getContentType(typeof text === 'string' ? text : '');
});
/** Render supplied content for preview/export after normalizing its payload. */
ipcMain.handle('parse-content', (event, payload = {}) => {
  if (!isTrustedMainFrame(event)) return '';
  const text = typeof payload === 'string' ? payload : payload?.text;
  const templateId = typeof payload === 'object' ? payload?.templateId : undefined;
  return parseContent(typeof text === 'string' ? text : '', templateId);
});

// ─── PDF Export ──────────────────────────────────────────────────────────────

// PDF export prints a temporary local HTML document with the selected page settings.
ipcMain.handle('export-pdf', async (event, payload = {}) => {
  if (!isTrustedMainFrame(event)) return { success: false, error: 'Request not allowed.' };
  const data = payload && typeof payload === 'object' ? payload : {};
  const { html, filename, pageSize, typography } = data;
  if (typeof html !== 'string') return { success: false, error: 'Document content is invalid.' };
  const safeFilename = sanitizeFilename(filename || 'document');
  const downloadsPath = app.getPath('downloads');

  const theme = normalizeTheme(data.theme);
  const printHtml = buildPrintHTML(html, pageSize, typography, data.contentType, theme);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'document-studio-'));
  const tmpFile = path.join(tempDir, 'document.html');

  let printWindow;
  try {
    fs.writeFileSync(tmpFile, printHtml, 'utf8');

    printWindow = new BrowserWindow({
      show: false,
      width: 1200,
      height: 1600,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });

    await printWindow.loadFile(tmpFile);

    // Allow styles and fonts to settle before capturing
    await delay(400);

    const pageSizeMap = { a4: 'A4', letter: 'Letter' };

    const margins = normalizePageMargins(data.pageMargins);
    const headerText = String(data.headerText || '');
    const footerText = String(data.footerText || '');
    const showPageNumbers = Boolean(data.pageNumbers);
    const pdfBuffer = await printWindow.webContents.printToPDF({
      pageSize: pageSizeMap[pageSize] || 'A4',
      printBackground: true,
      margins: {
        marginType: 'custom',
        top: margins.top,
        bottom: margins.bottom,
        left: margins.left,
        right: margins.right,
      },
      displayHeaderFooter: Boolean(headerText || footerText || showPageNumbers),
      headerTemplate: makePdfHeaderFooter(headerText, false),
      footerTemplate: makePdfHeaderFooter(footerText, showPageNumbers),
    });

    printWindow.destroy();

    const outputPath = writeUniqueFile(downloadsPath, safeFilename, 'pdf', pdfBuffer);
    shell.openPath(outputPath);

    return { success: true, path: outputPath };
  } catch (error) {
    if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
    return { success: false, error: error.message };
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

// ─── DOCX Export ─────────────────────────────────────────────────────────────

// DOCX export converts rendered HTML or fills the included Vendor CR template.
ipcMain.handle('export-docx', async (event, payload = {}) => {
  if (!isTrustedMainFrame(event)) return { success: false, error: 'Request not allowed.' };
  const data = payload && typeof payload === 'object' ? payload : {};
  const { html, filename, pageSize, typography, templateId, rawText } = data;
  if (templateId !== 'vendor-cr' && typeof html !== 'string') {
    return { success: false, error: 'Document content is invalid.' };
  }
  const safeFilename = sanitizeFilename(filename || 'document');
  const downloadsPath = app.getPath('downloads');

  if (templateId === 'vendor-cr') {
    try {
      const docBuffer = fillVendorCrDocx(rawText || '');
      const outputPath = writeUniqueFile(downloadsPath, safeFilename, 'docx', docBuffer);
      shell.openPath(outputPath);
      return { success: true, path: outputPath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  const HTMLtoDOCX = require('html-to-docx');

  // Twips (1 inch = 1440 twips, 1mm ≈ 56.7 twips)
  const pageSizes = {
    a4:     { width: 11906, height: 16838 }, // 210 × 297 mm
    letter: { width: 12240, height: 15840 }, // 8.5 × 11 in
  };
  const page = pageSizes[pageSize] || pageSizes.a4;
  const marginsInches = normalizePageMargins(data.pageMargins);
  const docxMargins = Object.fromEntries(Object.entries(marginsInches).map(([key, inches]) => [key, Math.round(inches * 1440)]));
  const theme = normalizeTheme(data.theme);
  const exportHtml = data.contentType === 'html' ? html : buildThemedContent(html, theme);
  const headerHTML = data.headerText ? `<p>${escapeHtml(data.headerText)}</p>` : '<p></p>';
  const footerHTML = data.footerText ? `<p>${escapeHtml(data.footerText)}</p>` : '<p></p>';

  try {
    const docBuffer = await HTMLtoDOCX(exportHtml, headerHTML, {
      table: { row: { cantSplit: true } },
      footer: Boolean(data.footerText || data.pageNumbers),
      header: Boolean(data.headerText),
      pageNumber: Boolean(data.pageNumbers),
      font: typography?.docxFont || 'Arial',
      fontSize: 22,          // half-points → 11pt body
      pageSize: page,
      margins: { ...docxMargins, header: Math.round(marginsInches.top * 720), footer: Math.round(marginsInches.bottom * 720) },
    }, footerHTML);

    const outputPath = writeUniqueFile(downloadsPath, safeFilename, 'docx', docBuffer);
    shell.openPath(outputPath);
    return { success: true, path: outputPath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Resolve a settings filename inside Electron's per-user application directory. */
function userDataFile(filename) {
  return path.join(app.getPath('userData'), filename);
}

/** Read JSON safely and use a caller-provided fallback for missing or corrupt data. */
function readJsonFile(filePath, fallback) {
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); }
  catch (_) { return fallback; }
}

/** Persist JSON atomically with user-only file permissions. */
function writeJsonFile(filePath, value, resultFields = {}) {
  let temporaryPath;
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    temporaryPath = `${filePath}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(temporaryPath, filePath);
    return { success: true, ...resultFields };
  } catch (error) {
    if (temporaryPath) fs.rmSync(temporaryPath, { force: true });
    return { success: false, error: error.message };
  }
}

/** Validate the common content and settings shape shared by saved projects and drafts. */
function isProjectData(project) {
  return Boolean(project && project.format === 'document-studio' && typeof project.content === 'string');
}

/** Read and validate a project file selected through Open or the recent list. */
function readProjectFile(filePath) {
  const project = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!isProjectData(project)) throw new Error('This file is not a valid Document Studio project.');
  return project;
}

/** Remember a project path for the recent list, keeping only the latest 12. */
function rememberRecentProject(filePath) {
  const project = readProjectFile(filePath);
  const stored = readJsonFile(userDataFile('recent-projects.json'), []);
  const recent = (Array.isArray(stored) ? stored : [])
    .filter(item => item?.path !== filePath && typeof item?.path === 'string');
  recent.unshift({ path: filePath, name: project.filename || path.basename(filePath, path.extname(filePath)), modifiedAt: new Date().toISOString() });
  writeJsonFile(userDataFile('recent-projects.json'), recent.slice(0, 12));
}

/** Validate a user template and its editable name/content limits. */
function isCustomTemplate(template) {
  return Boolean(template && typeof template.name === 'string' && template.name.trim()
    && typeof template.content === 'string' && Buffer.byteLength(template.content, 'utf8') <= 20 * 1024 * 1024
    && (template.id === undefined || typeof template.id === 'string'));
}

/** Validate a named export preset and its serializable settings object. */
function isExportPreset(preset) {
  return Boolean(preset && typeof preset.name === 'string' && preset.name.trim()
    && preset.settings && typeof preset.settings === 'object' && !Array.isArray(preset.settings)
    && Buffer.byteLength(JSON.stringify(preset.settings), 'utf8') <= 20 * 1024 * 1024
    && (preset.id === undefined || typeof preset.id === 'string'));
}

/** Wait for a short duration while the print page settles. */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Write without overwriting an existing export, adding a numeric suffix if needed. */
function writeUniqueFile(directory, baseName, extension, contents) {
  for (let index = 0; index < 10000; index += 1) {
    const suffix = index === 0 ? '' : `_${index}`;
    const outputPath = path.join(directory, `${baseName}${suffix}.${extension}`);
    let fileDescriptor;
    try {
      fileDescriptor = fs.openSync(outputPath, 'wx');
      fs.writeFileSync(fileDescriptor, contents);
      fs.closeSync(fileDescriptor);
      return outputPath;
    } catch (error) {
      if (fileDescriptor !== undefined) {
        try { fs.closeSync(fileDescriptor); } catch (_) { /* already closed */ }
        try { fs.unlinkSync(outputPath); } catch (_) { /* no partial output */ }
      }
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Could not choose an available output filename.');
}

/** Accept IPC only from the app window's expected local renderer document. */
function isTrustedMainFrame(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) return false;
  const expectedUrl = pathToFileURL(path.join(__dirname, 'renderer', 'index.html')).href;
  return event.senderFrame?.url === expectedUrl;
}

/** Open HTTPS links from document content while refusing other URL schemes. */
function openExternalUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') {
      shell.openExternal(url.href).catch(() => {});
    }
  } catch (_) {
    // Ignore malformed or unsupported URLs from document content.
  }
}

/** Build a Chromium print header or footer, optionally including its page number. */
function makePdfHeaderFooter(text, pageNumbers) {
  const content = escapeHtml(text);
  const number = pageNumbers ? '<span class="pageNumber"></span>' : '';
  const separator = pageNumbers && content ? ' · ' : '';
  return `<div style="font-family:Arial,sans-serif;font-size:8px;color:#666;width:100%;padding:0 0.5in;text-align:center;">${content}${separator}${number}</div>`;
}

/** Add the saved company name and logo above branded Markdown content. */
function buildThemedContent(content, theme) {
  const name = escapeHtml(theme.brandName);
  const logo = theme.logoData ? `<img alt="" src="${theme.logoData}" style="max-height:42px;max-width:140px;object-fit:contain;">` : '';
  const brand = (name || logo) ? `<div class="ds-brand-header">${logo}<span>${name}</span></div>` : '';
  return `${brand}${content}`;
}

/**
 * Wraps the rendered HTML body in a self-contained print-ready HTML document.
 * Margins are controlled by Electron's printToPDF options, not @page CSS,
 * so that typography and page breaks remain consistent across OS versions.
 */
function buildPrintHTML(content, pageSize, typography = {}, contentType = 'markdown', theme = normalizeTheme()) {
  const pageSizeCSS = pageSize === 'letter' ? 'letter' : 'A4';
  const bodyFont = typography.bodyFont
    || "Arial, 'Helvetica Neue', Helvetica, sans-serif";
  const monoFont = typography.monoFont
    || "Arial, Menlo, Consolas, 'SF Mono', monospace";
  const rtl = Boolean(typography.rtl);
  const lang = typography.lang || (rtl ? 'ar' : 'en');
  const dir = rtl ? 'rtl' : 'ltr';
  const textAlign = rtl ? 'right' : 'left';
  const listPad = rtl ? 'padding-right: 22pt; padding-left: 0;' : 'padding-left: 22pt; padding-right: 0;';
  const thAlign = rtl ? 'right' : 'left';
  const markdownStyles = contentType === 'html' ? '' : `
h1, h2, h3, h4, h5, h6 {
  font-family: ${bodyFont};
  font-weight: 700;
  color: #000;
  line-height: 1.3;
  page-break-after: avoid;
}

h1 { font-size: 20pt; margin: 0 0 14pt; padding-bottom: 6pt; border-bottom: 2px solid ${theme.accentColor}; }
h2 { font-size: 14pt; margin: 20pt 0 8pt; padding-bottom: 4pt; border-bottom: 1px solid ${theme.accentColor}; }
h3 { font-size: 12pt; margin: 16pt 0 6pt; }
h4, h5, h6 { font-size: 11pt; margin: 14pt 0 6pt; }

p { margin: 0 0 10pt; }

ul, ol { margin: 0 0 10pt; ${listPad} }
li { margin-bottom: 4pt; line-height: 1.65; }
li > ul, li > ol { margin-top: 3pt; margin-bottom: 3pt; }

code {
  font-family: ${monoFont};
  font-size: 9.5pt;
  background: #f5f5f5;
  padding: 1pt 3pt;
  border-radius: 2pt;
  direction: ltr;
  unicode-bidi: embed;
}

pre {
  font-family: ${monoFont};
  font-size: 9.5pt;
  line-height: 1.5;
  background: #f7f7f7;
  border: 1px solid #e0e0e0;
  ${rtl ? 'border-right: 3px solid #333;' : 'border-left: 3px solid #333;'}
  padding: 10pt 12pt;
  margin: 0 0 12pt;
  white-space: pre-wrap;
  word-break: break-word;
  page-break-inside: avoid;
  direction: ltr;
  text-align: left;
}
pre code { background: none; padding: 0; }

table {
  width: 100%;
  border-collapse: collapse;
  margin: 0 0 12pt;
  font-size: 11pt;
  page-break-inside: avoid;
}
thead { page-break-after: avoid; }
th {
  background: #f0f0f0;
  border: 1px solid #888;
  padding: 5pt 8pt;
  font-weight: 700;
  text-align: ${thAlign};
}
td { border: 1px solid #aaa; padding: 5pt 8pt; vertical-align: top; }
tr:nth-child(even) td { background: #fafafa; }

blockquote {
  ${rtl ? 'border-right: 4px solid #888; border-left: none;' : 'border-left: 4px solid #888; border-right: none;'}
  margin: 10pt 0;
  padding: 5pt 12pt;
  color: #444;
  font-style: italic;
}

hr { border: none; border-top: 1px solid #999; margin: 16pt 0; }
a { color: #000; text-decoration: underline; }
strong { font-weight: 700; }
em { font-style: italic; }
img { max-width: 100%; height: auto; page-break-inside: avoid; }
.page-break { break-before: page; page-break-before: always; height: 0; }
.ds-brand-header { display: flex; align-items: center; gap: 10pt; margin: 0 0 18pt; padding-bottom: 8pt; border-bottom: 2pt solid ${theme.accentColor}; color: ${theme.accentColor}; font-size: 12pt; font-weight: 700; }
`;

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; object-src 'none'; base-uri 'none'; form-action 'none'">
<style>
@page { size: ${pageSizeCSS}; }

*, *::before, *::after { box-sizing: border-box; }

@font-face { ${typography.fontFaceCss || ''} }

body {
  font-family: ${bodyFont};
  font-size: 11pt;
  line-height: 1.55;
  color: #1a1a1a;
  background: #fff;
  margin: 0;
  padding: 0;
  direction: ${dir};
  text-align: ${textAlign};
}

${markdownStyles}

.page-break { break-before: page; page-break-before: always; height: 0; }

.vendor-cr-form { margin: 0; }
.vendor-cr-form .cr-table {
  width: 100%;
  border-collapse: collapse;
  margin: 0 0 14pt;
  page-break-inside: avoid;
}
.vendor-cr-form .cr-table th,
.vendor-cr-form .cr-table td {
  border: 1px solid #000;
  padding: 6pt 8pt;
  vertical-align: top;
  text-align: ${textAlign};
}
.vendor-cr-form .cr-table th {
  background: #f0f0f0;
  font-weight: 700;
  text-align: center;
}
</style>
</head>
<body>${contentType === 'html' ? content : buildThemedContent(content, theme)}</body>
</html>`;
}
