/**
 * Font presets for document preview and export.
 * Arial is the default for all languages; Arabic presets enable RTL layout.
 */
const ARIAL_BODY = "Arial, 'Helvetica Neue', Helvetica, sans-serif";
const ARIAL_MONO = "Arial, Menlo, Consolas, 'SF Mono', monospace";

const FONT_PRESETS = {
  auto: {
    id: 'auto',
    label: 'Auto (detect language)',
    auto: true,
  },
  'latin-arial': {
    id: 'latin-arial',
    label: 'Arial (Latin)',
    body: ARIAL_BODY,
    mono: ARIAL_MONO,
    rtl: false,
    lang: 'en',
    docxFont: 'Arial',
  },
  'latin-calibri': {
    id: 'latin-calibri',
    label: 'Calibri (Latin)',
    body: "Calibri, Arial, 'Segoe UI', 'Helvetica Neue', Helvetica, sans-serif",
    mono: "Menlo, Consolas, 'SF Mono', 'Liberation Mono', monospace",
    rtl: false,
    lang: 'en',
    docxFont: 'Calibri',
  },
  'latin-helvetica': {
    id: 'latin-helvetica',
    label: 'Helvetica (Latin)',
    body: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    mono: "Menlo, Consolas, 'SF Mono', monospace",
    rtl: false,
    lang: 'en',
    docxFont: 'Helvetica',
  },
  'arabic-arial': {
    id: 'arabic-arial',
    label: 'Arial (Arabic)',
    body: ARIAL_BODY,
    mono: ARIAL_MONO,
    rtl: true,
    lang: 'ar',
    docxFont: 'Arial',
  },
  'arabic-geeza': {
    id: 'arabic-geeza',
    label: 'Geeza Pro (Arabic)',
    body: "Arial, 'Geeza Pro', 'Noto Naskh Arabic', Tahoma, sans-serif",
    mono: ARIAL_MONO,
    rtl: true,
    lang: 'ar',
    docxFont: 'Arial',
  },
  'arabic-tahoma': {
    id: 'arabic-tahoma',
    label: 'Tahoma (Arabic)',
    body: "Arial, Tahoma, 'Geeza Pro', sans-serif",
    mono: ARIAL_MONO,
    rtl: true,
    lang: 'ar',
    docxFont: 'Arial',
  },
  'arabic-traditional': {
    id: 'arabic-traditional',
    label: 'Traditional Arabic',
    body: "Arial, 'Traditional Arabic', 'Al Bayan', 'Geeza Pro', Tahoma, sans-serif",
    mono: ARIAL_MONO,
    rtl: true,
    lang: 'ar',
    docxFont: 'Arial',
  },
};

const ARABIC_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** Check whether text contains a character from common Arabic Unicode blocks. */
function containsArabic(text) {
  return ARABIC_RE.test(text || '');
}

/** Resolve an explicit preset or select the matching default language preset. */
function resolveFontPreset(key, text) {
  if (key === 'auto' || !FONT_PRESETS[key]) {
    return containsArabic(text)
      ? { ...FONT_PRESETS['arabic-arial'], resolvedFrom: 'auto' }
      : { ...FONT_PRESETS['latin-arial'], resolvedFrom: 'auto' };
  }
  return { ...FONT_PRESETS[key] };
}

class FontManager {
  /** Initialize preset selection and persisted font preferences. */
  constructor() {
    this.$select = document.getElementById('font-family');
    this.$preview = document.getElementById('preview');
    this._storageKey = 'document-studio-font';
    this._handlers = {};
    this.localFont = null;

    if (!this.$select) return;

    try {
      const saved = localStorage.getItem(this._storageKey) || localStorage.getItem('raven-pdf-font');
      if (saved && FONT_PRESETS[saved]) {
        this.$select.value = saved;
        localStorage.setItem(this._storageKey, saved);
      }
    } catch (_) { /* private browsing / storage blocked */ }

    this.$select.addEventListener('change', () => {
      try {
        localStorage.setItem(this._storageKey, this.$select.value);
      } catch (_) { /* ignore */ }
      this._emit('change', this.$select.value);
    });
  }

  /** Return the selected preset key, with a safe default if the control is absent. */
  getSelectedKey() {
    return this.$select?.value || 'latin-arial';
  }

  /** Resolve body, monospaced, direction, and DOCX font settings for text. */
  resolve(text) {
    if (this.getSelectedKey() === 'local-file' && this.localFont) {
      const family = this.localFont.name.replace(/[\\'";]/g, '');
      return { id: 'local-file', label: family, body: `'${family}', Arial, sans-serif`, mono: `'${family}', Menlo, monospace`, rtl: containsArabic(text), lang: containsArabic(text) ? 'ar' : 'en', docxFont: family };
    }
    return resolveFontPreset(this.getSelectedKey(), text);
  }

  /** Apply a selected local font data URL to the preview and export settings. */
  setLocalFont(font) {
    if (!font?.name || !font?.dataUrl) return;
    this.localFont = { name: font.name, dataUrl: font.dataUrl };
    let option = this.$select.querySelector('option[value="local-file"]');
    if (!option) {
      option = document.createElement('option');
      option.value = 'local-file';
      this.$select.appendChild(option);
    }
    option.textContent = `${font.name} (Local)`;
    this.$select.value = 'local-file';
    this._applyLocalFont();
    this._emit('change', 'local-file');
  }

  /** Create or clear the local @font-face rule used by preview and PDF export. */
  _applyLocalFont() {
    let style = document.getElementById('local-font-face');
    if (!style) {
      style = document.createElement('style');
      style.id = 'local-font-face';
      document.head.appendChild(style);
    }
    if (!this.localFont) {
      style.textContent = '';
      return;
    }
    const family = this.localFont.name.replace(/[\\'";]/g, '');
    style.textContent = `@font-face { font-family: '${family}'; src: url('${this.localFont.dataUrl}'); font-display: swap; }`;
  }

  /** Apply a resolved font and its language direction to the preview panel. */
  apply(preset) {
    document.documentElement.style.setProperty('--doc-font', preset.body);
    document.documentElement.style.setProperty('--doc-mono', preset.mono);
    this.$preview.dir = preset.rtl ? 'rtl' : 'ltr';
    this.$preview.lang = preset.lang || 'en';
    this.$preview.dataset.font = preset.id;
  }

  /** Resolve and apply typography for the current document text. */
  applyForText(text) {
    const preset = this.resolve(text);
    this.apply(preset);
    return preset;
  }

  /** Return CSS and language settings consumed by PDF and DOCX exporters. */
  getTypographyForExport(text) {
    const preset = this.resolve(text);
    return {
      bodyFont: preset.body,
      monoFont: preset.mono,
      rtl: preset.rtl,
      lang: preset.lang,
      docxFont: preset.docxFont,
      fontFaceCss: this.localFont && preset.id === 'local-file'
        ? `font-family: '${this.localFont.name.replace(/[\\'";]/g, '')}'; src: url('${this.localFont.dataUrl}'); font-weight: normal;`
        : '',
    };
  }

  /** Register a listener for FontManager change events. */
  on(event, fn) {
    if (!this._handlers[event]) this._handlers[event] = [];
    this._handlers[event].push(fn);
  }

  /** Notify listeners that the selected font preset changed. */
  _emit(event, data) {
    (this._handlers[event] || []).forEach(fn => fn(data));
  }
}
