const { marked } = require('marked');
const { isVendorCrContent, renderVendorCrHtml } = require('./vendor-cr-data');

marked.use({
  gfm: true,
  breaks: false,
  pedantic: false,
});

const HTML_TAG_RE = /^<(html|body|div|p|h[1-6]|table|ul|ol|section|article|header|footer|main|span|pre|blockquote|style|script)\b/i;

/** Detect a complete HTML document or a common standalone HTML fragment. */
function isHTML(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  if (/^<!DOCTYPE\s+html/i.test(trimmed)) return true;
  if (/^<html[\s>]/i.test(trimmed)) return true;
  return HTML_TAG_RE.test(trimmed);
}

/** Extract the body while retaining styles declared in a document head. */
function extractHTMLBody(html) {
  const trimmed = html.trim();
  const headMatch = trimmed.match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i);
  const headStyles = headMatch
    ? [...headMatch[1].matchAll(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi)]
      .map(match => match[0])
      .join('\n')
    : '';
  const bodyMatch = trimmed.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return `${headStyles}${headStyles ? '\n' : ''}${bodyMatch[1].trim()}`;

  return trimmed
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<\/?html[^>]*>/gi, '')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, headStyles)
    .trim();
}

/** Return the renderer's content mode label for editor status and export. */
function getContentType(text) {
  return isHTML(text) ? 'html' : 'markdown';
}

/** Render HTML as supplied, Vendor CR as its form, and other input as Markdown. */
function parseContent(text, templateId) {
  const input = text || '';
  if (templateId === 'vendor-cr' || isVendorCrContent(input)) {
    return renderVendorCrHtml(input);
  }
  if (isHTML(input)) return extractHTMLBody(input);
  return marked.parse(input);
}

module.exports = { isHTML, extractHTMLBody, getContentType, parseContent };
