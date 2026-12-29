# Architecture and contribution notes

Document Studio is an Electron app for macOS and Windows, with a renderer process for the interface and a main process for file dialogs, project persistence, and document exports. The renderer has no direct Node.js access.

## Data flow

1. `renderer/js/app.js` wires the editor, preview, font manager, find/replace, and exporter together.
2. `renderer/js/editor.js` reports text changes. `renderer/js/preview.js` asks the preload API to classify and parse the content, then updates the preview.
3. `renderer/js/exporter.js` collects the document and export settings and calls the preload API.
4. `preload.js` exposes a small allow-listed API using `contextBridge`. Requests reach validated `ipcMain` handlers in `main.js`.
5. `main.js` builds the print document or DOCX, writes a uniquely named file under Downloads, and opens it.

## Source modules

| Module | Responsibility |
| --- | --- |
| `main.js` | Window setup, app menus, project/theme/asset dialogs, IPC validation, PDF and DOCX export |
| `main-utils.js` | Pure filename, margin, theme, and HTML escaping helpers shared with tests |
| `preload.js` | Narrow renderer API for parsing, menus, assets, projects, themes, and exports |
| `content-parser.js` | Detects HTML and renders Markdown or supplied HTML |
| `vendor-cr-data.js` | Parses Vendor CR frontmatter and renders preview HTML |
| `vendor-cr-filler.js` | Fills the included Vendor CR Word template |
| `renderer/js/app.js` | Application wiring, project settings, dialogs, and editor actions |
| `renderer/js/editor.js` | Textarea state, counts, and change events |
| `renderer/js/find-replace.js` | Match navigation, highlighting, scrolling, and replacement |
| `renderer/js/search-utils.js` | Pure Unicode-aware matching and replacement helpers |
| `renderer/js/fonts.js` | Font presets, language direction, and local font data |
| `renderer/js/preview.js` | Live preview rendering and reusable brand header |
| `renderer/js/exporter.js` | Export settings, IPC request, busy state, and notifications |
| `renderer/js/templates.js` | Built-in document starter content |
| `renderer/styles/main.css` | Interface, preview, and print presentation |

## IPC and file handling

- Keep `contextIsolation` enabled and `nodeIntegration` disabled in `main.js`.
- Renderer requests must go through the methods in `preload.js`; do not expose `ipcRenderer` directly.
- Main-process IPC handlers should validate the sender frame and validate payload types before reading or writing files.
- Project files use the `.dstudio` extension and JSON format. Image and font assets are stored as data URLs in the project.
- Autosave drafts, recent project paths, custom templates, and export presets live in the user's Electron `userData` directory and are written with owner-only permissions.
- Batch import accepts at most 25 text/HTML files, with a 5 MB per-file limit.
- Export filenames are sanitized and created exclusively, with a numbered suffix when a file already exists.
- PDF uses Chromium's print renderer; DOCX uses `html-to-docx`, whose supported CSS subset is narrower. The UI warns when styled HTML is exported to DOCX.

## Updating the app

When a user-visible feature changes, update the README and `FEATURES_CHECKLIST.md`. Keep comments above reusable classes and helpers focused on their purpose and any non-obvious constraints; update them with behavior changes. Preserve keyboard shortcut descriptions in both the UI and README.

## Local verification

Check JavaScript syntax and whitespace before building:

```sh
for file in main.js preload.js content-parser.js vendor-cr-data.js vendor-cr-filler.js renderer/js/*.js; do
  node --check "$file" || exit 1
done
npm run check
npm test
git diff --check
```

Build an unpacked app with `npm run build:dir` and review the installed interface before publishing a release. GitHub Actions runs these checks for the default branch, while tags beginning with `v` produce DMGs and a GitHub Release.

## Signing and notarization

GitHub Actions checks both macOS and Windows packaging. Release tags produce Apple Silicon and Intel DMGs plus a Windows NSIS installer. Both platform icons are generated from `build/icon.svg` using `build/create-icon.swift` and `build/create-windows-icon.swift`.

The release workflow reads credentials only from GitHub Actions secrets. Configure `MACOS_CERTIFICATE_P12`, `MACOS_CERTIFICATE_PASSWORD`, and either the Apple API key secrets (`APPLE_API_KEY_P8_BASE64`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`) or Apple ID secrets (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`). `APPLE_API_KEY_P8_BASE64` is the base64-encoded contents of the `.p8` file. The project does not contain signing certificates or credentials. Without them, GitHub Actions builds unsigned DMGs and skips release signature verification.

## License scope

The MIT license applies to the application source and project-authored assets. `templates/vendor-cr.docx` is excluded; the repository grants no reuse rights for that included form.
