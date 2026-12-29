# Document Studio

Document Studio is a macOS desktop app for creating PDF and DOCX documents from Markdown, HTML, or plain text. Documents are rendered and exported locally. Exported files are written to `~/Downloads` and opened after export.

## Features

- Live editor and preview with a draggable divider
- PDF and DOCX export, with A4 and US Letter page sizes
- Five starting templates: Generic Report, Technical Report, Meeting Notes, Audit Report, and Vendor CR (BOJ)
- Markdown formatting and HTML rendering, including document-provided styles
- Narrow, normal, and wide page margins; optional headers, footers, page numbers, and inserted page breaks
- Reusable brand theme with company name, accent color, and optional logo
- Find and replace with next/previous navigation, case sensitivity, whole-word matching, and replacement counts
- Local image insertion and local font selection
- Save and reopen `.dstudio` project files with document content, settings, and embedded local assets
- Automatic Arabic and Latin font selection, with manual font presets
- Existing export files are kept; a numeric suffix is added when a filename already exists

## Requirements

- macOS 12 or later
- Node.js 18 or later
- npm 9 or later

## Run from source

```sh
npm install
npm start
```

## Build for macOS

Build DMG installers for Apple Silicon and Intel:

```sh
npm run build
```

The DMG files are written to `dist/`. To build an unpacked app for the current machine:

```sh
npm run build:dir
```

The app bundle is written to `dist/mac-arm64/Document Studio.app` on Apple Silicon or `dist/mac/Document Studio.app` on Intel. For a single architecture, use `npx electron-builder --mac dmg --arm64` or `npx electron-builder --mac dmg --x64`.

Local builds are not signed with a Developer ID certificate. macOS may ask you to approve the first launch in **System Settings → Privacy & Security**.

## Install an unpacked build

After `npm run build:dir`, copy the bundle for your Mac:

```sh
# Apple Silicon
cp -R "dist/mac-arm64/Document Studio.app" /Applications/

# Intel
cp -R "dist/mac/Document Studio.app" /Applications/

open -a "Document Studio"
```

## Use the app

1. Choose a template or write in the editor. The editor accepts Markdown, HTML, and plain text.
2. Set the filename, font, output format, and page size.
3. Use **Page setup** to select margins and optional header/footer/page numbers. Place the cursor in the editor before inserting a page break.
4. Use **Brand theme** to save one theme for Markdown previews and exports. The theme can include a company name, accent color, and logo.
5. Use **Insert image** or **Use local font** to add an image or font from your Mac. These assets are embedded in a saved `.dstudio` project.
6. Review the preview and choose **Generate Document**. The resulting PDF or DOCX is saved to `~/Downloads` and opened automatically.

The Vendor CR template uses the included Word form for DOCX output. Its PDF output uses the app's preview layout.

### Find and replace

Open **Find** with `⌘F` or **Find and replace** with `⌘R`. Press `Enter` in the search field to select and scroll to the next match; use `Shift+Enter` for the previous match. `⌘G` and `⌘Shift+G` also move between matches. The replace field's `Enter` replaces the current match; `Shift+Enter` replaces all. Case-sensitive and whole-word options are independent.

## Project files and privacy

`.dstudio` files are JSON project files. They contain the document, export settings, and any embedded image or local font data. Keep these files private when they contain sensitive document content or licensed font files. The app does not upload document content to a server.

Local fonts are used by the preview and PDF renderer. DOCX stores the selected font family name; the font itself is not embedded in the Word file, so recipients may need that font installed.

## Project documentation

- [Feature checklist](FEATURES_CHECKLIST.md) records the implemented features and UI verification.
- [Architecture and contribution notes](docs/ARCHITECTURE.md) describes the app layers, IPC boundary, and source modules.

## Project layout

```text
main.js                  Electron window, IPC handlers, and exports
preload.js               Allow-listed renderer-to-main API
content-parser.js        Markdown, HTML, and plain-text parsing
vendor-cr-data.js        Vendor CR data parsing and preview HTML
vendor-cr-filler.js      Vendor CR DOCX form filling
templates/               Included DOCX template
renderer/                Application UI and renderer components
build/                   App icon assets and icon generator
docs/                    Architecture and contributor documentation
```

Regenerate the macOS icon after editing `build/icon.svg`:

```sh
CLANG_MODULE_CACHE_PATH=/tmp/swift-module-cache swift build/create-icon.swift
```

## Dependencies

Runtime dependencies are `marked`, `html-to-docx`, `docxtemplater`, and `pizzip`. Build dependencies are Electron and electron-builder. Exact installed versions are recorded in `package-lock.json`.
