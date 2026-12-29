# Public release and feature checklist

## Product features

- [x] Local autosave, crash recovery, and a clear New Document action
- [x] Recent projects list with missing-file handling
- [x] User-saved reusable document templates
- [x] Saved export presets for output format, page setup, font, and brand theme
- [x] Batch export of multiple local Markdown, HTML, and text files
- [x] Clear feedback about HTML/CSS features that do not map to DOCX
- [x] Keyboard and screen-reader improvements for the new controls

## Quality and public distribution

- [x] Unit tests for parsing, search, project utilities, and export settings
- [x] GitHub Actions checks on pushes and pull requests
- [x] Release workflow builds and attaches macOS DMGs and a Windows installer
- [x] MIT license added with the Vendor CR template's separate rights stated
- [x] README and architecture docs cover the completed workflows
- [x] Installed UI checked for template save/load/delete, preset save/apply/delete, New Document, and styled HTML DOCX warning
- [x] Signing and notarization path documented and ready for Apple credentials
- [ ] Developer ID signing and Apple notarization verified (requires Apple credentials in GitHub Actions)
- [x] GitHub Actions release workflow builds macOS DMGs and the Windows installer, then publishes assets in one release
