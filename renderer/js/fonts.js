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

function containsArabic(text) {
  return ARABIC_RE.test(text || '');
}

function resolveFontPreset(key, text) {
  if (key === 'auto' || !FONT_PRESETS[key]) {
    return containsArabic(text)
      ? { ...FONT_PRESETS['arabic-arial'], resolvedFrom: 'auto' }
      : { ...FONT_PRESETS['latin-arial'], resolvedFrom: 'auto' };
  }
  return { ...FONT_PRESETS[key] };
}

class FontManager {
  constructor() {
    this.$select = document.getElementById('font-family');
    this.$preview = document.getElementById('preview');
    this._storageKey = 'raven-pdf-font';
    this._handlers = {};

    if (!this.$select) return;

    try {
      const saved = localStorage.getItem(this._storageKey);
      if (saved && FONT_PRESETS[saved]) {
        this.$select.value = saved;
      }
    } catch (_) { /* private browsing / storage blocked */ }

    this.$select.addEventListener('change', () => {
      try {
        localStorage.setItem(this._storageKey, this.$select.value);
      } catch (_) { /* ignore */ }
      this._emit('change', this.$select.value);
    });
  }

  getSelectedKey() {
    return this.$select?.value || 'latin-arial';
  }

  resolve(text) {
    return resolveFontPreset(this.getSelectedKey(), text);
  }

  apply(preset) {
    document.documentElement.style.setProperty('--doc-font', preset.body);
    document.documentElement.style.setProperty('--doc-mono', preset.mono);
    this.$preview.dir = preset.rtl ? 'rtl' : 'ltr';
    this.$preview.lang = preset.lang || 'en';
    this.$preview.dataset.font = preset.id;
  }

  applyForText(text) {
    const preset = this.resolve(text);
    this.apply(preset);
    return preset;
  }

  getTypographyForExport(text) {
    const preset = this.resolve(text);
    return {
      bodyFont: preset.body,
      monoFont: preset.mono,
      rtl: preset.rtl,
      lang: preset.lang,
      docxFont: preset.docxFont,
    };
  }

  on(event, fn) {
    if (!this._handlers[event]) this._handlers[event] = [];
    this._handlers[event].push(fn);
  }

  _emit(event, data) {
    (this._handlers[event] || []).forEach(fn => fn(data));
  }
}
