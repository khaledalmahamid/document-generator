# Raven PDF

A professional local desktop application for generating **PDF** and **DOCX** documents from Markdown or plain text. Built with Electron — runs entirely on your machine, no internet required.

---

## Features

| Feature | Details |
|---------|---------|
| **Live Preview** | Split-screen editor with real-time rendered Markdown |
| **PDF Export** | Browser-quality rendering via Electron `printToPDF` |
| **DOCX Export** | Preserves headings, lists, tables, and code blocks |
| **4 Templates** | Generic Report, Technical Report, Meeting Notes, Audit Report |
| **Page Sizes** | A4 and US Letter |
| **Resizable Panels** | Drag the centre divider to adjust editor/preview width |
| **Offline** | No internet connection required; no data leaves your machine |

---

## Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or later
- npm v9 or later

### Install & Run

```bash
cd raven-pdf
npm install
npm start
```

The app will open immediately. No configuration needed.

---

## Building the macOS App

### Option A — DMG installer (for distribution)

```bash
npm run build
```

Output: `dist/Raven PDF-1.0.0.dmg`

Double-click the `.dmg` to install, then drag to `/Applications`.

### Option B — Unpacked app (for testing without install)

```bash
# Skip code signing for local builds (avoids "Operation not permitted" errors)
CSC_IDENTITY_AUTO_DISCOVERY=false npm run build:dir
```

Output: `dist/mac-arm64/Raven PDF.app` (or `mac` for Intel).

Double-click the `.app` to launch immediately without installing.

> **Apple Silicon vs Intel:** electron-builder will build for both `arm64` and `x64` targets as configured in `package.json`. To build for a single arch, run:
> ```bash
> npx electron-builder --mac dmg --arm64
> # or
> npx electron-builder --mac dmg --x64
> ```

### Install to Applications

```bash
# Apple Silicon
cp -R "dist/mac-arm64/Raven PDF.app" /Applications/

# Intel
cp -R "dist/mac/Raven PDF.app" /Applications/

# Open
open -a "Raven PDF"
```

### Code Signing (optional)

To distribute outside the App Store, set these environment variables before building:

```bash
export CSC_LINK="path/to/certificate.p12"
export CSC_KEY_PASSWORD="your_password"
npm run build
```

---

## Usage

1. **File Name** — Enter the desired output filename (no extension needed).
2. **Template** — Pick a template or clear the editor and write from scratch.
3. **Output** — Choose `PDF` or `DOCX`.
4. **Page Size** — Choose `A4` or `Letter`.
5. **Write** — Use the left panel; full Markdown is supported.
6. **Generate** — Click **Generate Document**. The file is saved to your `~/Downloads` folder and opened automatically.

---

## Markdown Reference

```markdown
# H1 Heading
## H2 Heading
### H3 Heading

**bold**  *italic*  ~~strikethrough~~

- Unordered list item
1. Ordered list item

| Column A | Column B |
|----------|----------|
| cell     | cell     |

`inline code`

```javascript
// fenced code block
const x = 42;
```

> Blockquote

---  (horizontal rule)
```

---

## Project Structure

```
raven-pdf/
├── main.js              Electron main process — window, PDF/DOCX IPC handlers
├── preload.js           contextBridge — exposes marked + IPC to renderer
├── package.json         Dependencies and electron-builder config
├── README.md
└── renderer/
    ├── index.html       UI layout
    ├── styles/
    │   └── main.css     Black & white theme
    └── js/
        ├── app.js       Bootstrap, event wiring, resizable divider
        ├── editor.js    Textarea wrapper, word/char count
        ├── preview.js   Live Markdown → HTML renderer
        ├── templates.js Four built-in document templates
        └── exporter.js  Export orchestration, loading state, toast
```

---

## Dependencies

| Package | Version | Purpose |
|---------|---------|---------|
| `marked` | ^9.1 | Markdown → HTML (runs in preload/Node context) |
| `html-to-docx` | ^1.8 | HTML → DOCX conversion |
| `electron` | ^28 | Desktop app framework |
| `electron-builder` | ^24 | macOS build tooling |

---

## Troubleshooting

**"App can't be opened because it is from an unidentified developer"**  
Right-click the `.app` → **Open** → click **Open** in the dialog. This is required the first time for apps without an Apple Developer certificate.

**PDF looks wrong or text is cut off**  
Ensure your Markdown does not contain raw HTML with fixed pixel widths. The PDF renderer uses A4/Letter page dimensions with 1-inch margins.

**DOCX opens with missing styles in Word**  
Make sure Microsoft Word is up to date. The generated DOCX uses standard Open XML styles compatible with Word 2016+, LibreOffice, and Google Docs.
