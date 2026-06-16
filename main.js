const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { getContentType, parseContent } = require('./content-parser');
const { fillVendorCrDocx } = require('./vendor-cr-filler');

let mainWindow;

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
      // Allow preload to require local dependencies (e.g. marked)
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  setupMenu(mainWindow);
}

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
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ─── Content parsing ─────────────────────────────────────────────────────────

ipcMain.handle('get-content-type', (_event, text) => getContentType(text));
ipcMain.handle('parse-content', (_event, { text, templateId } = {}) => {
  if (typeof text === 'string') {
    return parseContent(text, templateId);
  }
  return parseContent(text?.text, text?.templateId);
});

// ─── PDF Export ──────────────────────────────────────────────────────────────

ipcMain.handle('export-pdf', async (_event, { html, filename, pageSize, typography }) => {
  const safeFilename = sanitizeFilename(filename || 'document');
  const downloadsPath = app.getPath('downloads');
  const outputPath = path.join(downloadsPath, `${safeFilename}.pdf`);

  const printHtml = buildPrintHTML(html, pageSize, typography);
  const tmpFile = path.join(os.tmpdir(), `raven-pdf-${Date.now()}.html`);

  let printWindow;
  try {
    fs.writeFileSync(tmpFile, printHtml, 'utf8');

    printWindow = new BrowserWindow({
      show: false,
      width: 1200,
      height: 1600,
      webPreferences: { contextIsolation: true },
    });

    await printWindow.loadFile(tmpFile);

    // Allow styles and fonts to settle before capturing
    await delay(400);

    const pageSizeMap = { a4: 'A4', letter: 'Letter' };

    const pdfBuffer = await printWindow.webContents.printToPDF({
      pageSize: pageSizeMap[pageSize] || 'A4',
      printBackground: true,
      margins: {
        marginType: 'custom',
        top: 1,
        bottom: 1,
        left: 1.18,
        right: 1.18,
      },
    });

    printWindow.destroy();
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);

    fs.writeFileSync(outputPath, pdfBuffer);
    shell.openPath(outputPath);

    return { success: true, path: outputPath };
  } catch (error) {
    if (printWindow && !printWindow.isDestroyed()) printWindow.destroy();
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    return { success: false, error: error.message };
  }
});

// ─── DOCX Export ─────────────────────────────────────────────────────────────

ipcMain.handle('export-docx', async (_event, { html, filename, pageSize, typography, templateId, rawText }) => {
  const safeFilename = sanitizeFilename(filename || 'document');
  const downloadsPath = app.getPath('downloads');
  const outputPath = path.join(downloadsPath, `${safeFilename}.docx`);

  if (templateId === 'vendor-cr') {
    try {
      const docBuffer = fillVendorCrDocx(rawText || '');
      fs.writeFileSync(outputPath, docBuffer);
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

  try {
    const docBuffer = await HTMLtoDOCX(html, null, {
      table: { row: { cantSplit: true } },
      footer: false,
      header: false,
      pageNumber: false,
      font: typography?.docxFont || 'Arial',
      fontSize: 22,          // half-points → 11pt body
      pageSize: page,
      margins: {
        top:    1440,        // 1 inch
        bottom: 1440,
        left:   1701,        // ~1.18 inch
        right:  1701,
      },
    });

    fs.writeFileSync(outputPath, docBuffer);
    shell.openPath(outputPath);
    return { success: true, path: outputPath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function sanitizeFilename(name) {
  return name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .substring(0, 100) || 'document';
}

/**
 * Wraps the rendered HTML body in a self-contained print-ready HTML document.
 * Margins are controlled by Electron's printToPDF options, not @page CSS,
 * so that typography and page breaks remain consistent across OS versions.
 */
function buildPrintHTML(content, pageSize, typography = {}) {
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

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8">
<style>
@page { size: ${pageSizeCSS}; }

*, *::before, *::after { box-sizing: border-box; }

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

h1, h2, h3, h4, h5, h6 {
  font-family: ${bodyFont};
  font-weight: 700;
  color: #000;
  line-height: 1.3;
  page-break-after: avoid;
}

h1 { font-size: 20pt; margin: 0 0 14pt; padding-bottom: 6pt; border-bottom: 2px solid #000; }
h2 { font-size: 14pt; margin: 20pt 0 8pt; padding-bottom: 4pt; border-bottom: 1px solid #ccc; }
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
<body>${content}</body>
</html>`;
}
