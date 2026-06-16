/**
 * app.js — bootstraps the application, wires components together,
 * and sets up the resizable divider.
 */

document.addEventListener('DOMContentLoaded', () => {
  const editor       = new Editor();
  const findReplace  = new FindReplace(editor);
  const fonts        = new FontManager();
  const preview      = new Preview();
  const exporter     = new Exporter(fonts, () => $template.value);

  const $template = document.getElementById('template');
  const $filename = document.getElementById('filename');

  function refreshPreview(text) {
    fonts.applyForText(text);
    preview.setTemplateId($template.value);
    preview.update(text);
  }

  // ── Live preview ──────────────────────────────────────────────

  // Debounce preview updates so fast typing doesn't choke the parser
  let previewTimer = null;
  editor.on('change', (text) => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => refreshPreview(text), 80);
  });

  fonts.on('change', () => refreshPreview(editor.getValue()));

  // ── Template switching ────────────────────────────────────────

  function loadTemplate(name) {
    const content = TEMPLATES[name];
    if (content) editor.setValue(content);
    if (name === 'vendor-cr') {
      $filename.value = 'vendor-cr';
    }
  }

  $template.addEventListener('change', (e) => loadTemplate(e.target.value));

  // ── Generate button ───────────────────────────────────────────

  document.getElementById('generate-btn').addEventListener('click', () => {
    exporter.run(editor.getValue());
  });

  // ── Resizable divider ─────────────────────────────────────────

  initDivider();

  // ── Boot ──────────────────────────────────────────────────────

  loadTemplate($template.value);
  refreshPreview(editor.getValue());
});

/**
 * Makes the centre divider draggable so users can resize the editor/preview split.
 */
function initDivider() {
  const $divider = document.getElementById('divider');
  const $left    = document.getElementById('editor-panel');
  const $right   = document.getElementById('preview-panel');
  const $ws      = document.getElementById('workspace');

  let dragging = false;
  let startX   = 0;
  let startW   = 0;

  $divider.addEventListener('mousedown', (e) => {
    dragging = true;
    startX   = e.clientX;
    startW   = $left.getBoundingClientRect().width;
    $divider.classList.add('dragging');
    document.body.style.cursor      = 'col-resize';
    document.body.style.userSelect  = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const totalW  = $ws.getBoundingClientRect().width - 1; // subtract divider
    const newW    = Math.max(240, Math.min(startW + (e.clientX - startX), totalW - 240));
    const pct     = (newW / totalW) * 100;
    $left.style.flex  = `0 0 ${pct}%`;
    $right.style.flex = `0 0 ${100 - pct}%`;
  });

  document.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    $divider.classList.remove('dragging');
    document.body.style.cursor     = '';
    document.body.style.userSelect = '';
  });
}
