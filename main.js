const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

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

// ─── PDF Export ──────────────────────────────────────────────────────────────

ipcMain.handle('export-pdf', async (_event, { html, filename, pageSize }) => {
  const safeFilename = sanitizeFilename(filename || 'document');
  const downloadsPath = app.getPath('downloads');
  const outputPath = path.join(downloadsPath, `${safeFilename}.pdf`);

  const printHtml = buildPrintHTML(html, pageSize);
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

ipcMain.handle('export-docx', async (_event, { html, filename, pageSize }) => {
  const HTMLtoDOCX = require('html-to-docx');
  const safeFilename = sanitizeFilename(filename || 'document');
  const downloadsPath = app.getPath('downloads');
  const outputPath = path.join(downloadsPath, `${safeFilename}.docx`);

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
      font: 'Calibri',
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
function buildPrintHTML(content, pageSize) {
  const pageSizeCSS = pageSize === 'letter' ? 'letter' : 'A4';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
@page { size: ${pageSizeCSS}; }

*, *::before, *::after { box-sizing: border-box; }

body {
  font-family: Georgia, 'Times New Roman', Times, serif;
  font-size: 12pt;
  line-height: 1.7;
  color: #000;
  background: #fff;
  margin: 0;
  padding: 0;
}

h1, h2, h3, h4, h5, h6 {
  font-family: 'Helvetica Neue', Arial, Helvetica, sans-serif;
  font-weight: 700;
  color: #000;
  page-break-after: avoid;
}

h1 { font-size: 22pt; margin: 0 0 14pt; padding-bottom: 6pt; border-bottom: 2.5px solid #000; }
h2 { font-size: 16pt; margin: 22pt 0 10pt; padding-bottom: 4pt; border-bottom: 1px solid #555; }
h3 { font-size: 13pt; margin: 18pt 0 8pt; }
h4, h5, h6 { font-size: 11pt; margin: 14pt 0 6pt; }

p { margin: 0 0 10pt; }

ul, ol { margin: 0 0 10pt; padding-left: 22pt; }
li { margin-bottom: 4pt; line-height: 1.65; }
li > ul, li > ol { margin-top: 3pt; margin-bottom: 3pt; }

code {
  font-family: 'Courier New', Courier, monospace;
  font-size: 10pt;
  background: #f4f4f4;
  padding: 1pt 3pt;
  border-radius: 2pt;
}

pre {
  font-family: 'Courier New', Courier, monospace;
  font-size: 10pt;
  background: #f5f5f5;
  border: 1px solid #ccc;
  border-left: 4px solid #000;
  padding: 10pt 12pt;
  margin: 0 0 12pt;
  white-space: pre-wrap;
  word-break: break-word;
  page-break-inside: avoid;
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
  font-family: 'Helvetica Neue', Arial, sans-serif;
  text-align: left;
}
td { border: 1px solid #aaa; padding: 5pt 8pt; vertical-align: top; }
tr:nth-child(even) td { background: #fafafa; }

blockquote {
  border-left: 4px solid #888;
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
</style>
</head>
<body>${content}</body>
</html>`;
}
