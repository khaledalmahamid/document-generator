const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { getContentType, parseContent } = require('./content-parser');
const { fillVendorCrDocx } = require('./vendor-cr-filler');

let mainWindow;

/** Create the main application window with a restricted renderer context. */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 13 },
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
    const project = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf8'));
    if (project?.format !== 'document-studio' || typeof project.content !== 'string') {
      throw new Error('This file is not a valid Document Studio project.');
    }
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
    return { success: true, path: filePath };
  } catch (error) {
    return { success: false, error: error.message };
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

/** Wait for a short duration while the print page settles. */
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Convert a user-provided document name into a safe, bounded filename stem. */
function sanitizeFilename(name) {
  const safeName = String(name ?? 'document')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 100);
  return safeName && safeName !== '.' && safeName !== '..' ? safeName : 'document';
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

/** Clamp page margins to supported inch values and apply defaults for invalid input. */
function normalizePageMargins(value = {}) {
  const fallback = { top: 1, right: 1, bottom: 1, left: 1 };
  const result = {};
  for (const key of Object.keys(fallback)) {
    const amount = Number(value[key]);
    result[key] = Number.isFinite(amount) ? Math.min(2, Math.max(0.25, amount)) : fallback[key];
  }
  return result;
}

/** Sanitize brand theme values before using them in generated document markup. */
function normalizeTheme(theme = {}) {
  const color = /^#[\da-f]{6}$/i.test(String(theme.accentColor || '')) ? theme.accentColor : '#8a7136';
  const logo = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,/i.test(String(theme.logoData || '')) ? theme.logoData : '';
  return { name: String(theme.name || 'My Brand').slice(0, 80), brandName: String(theme.brandName || '').slice(0, 120), accentColor: color, logoData: logo };
}

/** Escape text before inserting it into generated HTML. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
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
