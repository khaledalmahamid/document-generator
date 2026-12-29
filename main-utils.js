/** Return pure helpers shared by Electron handlers and Node tests. */
function sanitizeFilename(name) {
  const safeName = String(name ?? 'document')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/[. ]+$/g, '')
    .slice(0, 100);
  return safeName && safeName !== '.' && safeName !== '..' ? safeName : 'document';
}

/** Clamp margin values to supported inch values and supply defaults. */
function normalizePageMargins(value = {}) {
  const fallback = { top: 1, right: 1, bottom: 1, left: 1 };
  const result = {};
  for (const key of Object.keys(fallback)) {
    const amount = Number(value[key]);
    result[key] = Number.isFinite(amount) ? Math.min(2, Math.max(0.25, amount)) : fallback[key];
  }
  return result;
}

/** Escape text before inserting it into generated HTML. */
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

/** Sanitize brand fields and restrict logos to supported embedded image URLs. */
function normalizeTheme(theme = {}) {
  const color = /^#[\da-f]{6}$/i.test(String(theme.accentColor || '')) ? theme.accentColor : '#8a7136';
  const logo = /^data:image\/(?:png|jpeg|gif|webp|svg\+xml);base64,/i.test(String(theme.logoData || '')) ? theme.logoData : '';
  return {
    name: String(theme.name || 'My Brand').slice(0, 80),
    brandName: String(theme.brandName || '').slice(0, 120),
    accentColor: color,
    logoData: logo,
  };
}

module.exports = { sanitizeFilename, normalizePageMargins, escapeHtml, normalizeTheme };
