const { contextBridge, ipcRenderer } = require('electron');
const { marked } = require('marked');

marked.use({
  gfm: true,
  breaks: false,
  pedantic: false,
});

const HTML_TAG_RE = /^<(html|body|div|p|h[1-6]|table|ul|ol|section|article|header|footer|main|span|pre|blockquote)\b/i;

function isHTML(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  if (/^<!DOCTYPE\s+html/i.test(trimmed)) return true;
  if (/^<html[\s>]/i.test(trimmed)) return true;
  return HTML_TAG_RE.test(trimmed);
}

/** Pull body content from a full HTML document; pass fragments through as-is. */
function extractHTMLBody(html) {
  const trimmed = html.trim();
  const bodyMatch = trimmed.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return bodyMatch[1].trim();

  return trimmed
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<\/?html[^>]*>/gi, '')
    .replace(/<head[\s\S]*?<\/head>/gi, '')
    .trim();
}

function getContentType(text) {
  return isHTML(text) ? 'html' : 'markdown';
}

function parseContent(text) {
  const input = text || '';
  if (isHTML(input)) return extractHTMLBody(input);
  return marked.parse(input);
}

contextBridge.exposeInMainWorld('api', {
  getContentType,
  parseContent,

  // Kept for compatibility
  parseMarkdown(text) {
    return parseContent(text);
  },

  exportPDF(data) {
    return ipcRenderer.invoke('export-pdf', data);
  },

  exportDOCX(data) {
    return ipcRenderer.invoke('export-docx', data);
  },
});
