/**
 * Vendor CR — parse frontmatter data and render the Change Request form.
 */

const VENDOR_CR_FIELDS = [
  'projectName', 'changeName', 'changeNumber',
  'requestedBy', 'contact', 'requestDate',
  'descriptionOfChange', 'resourceName', 'dateRequested', 'completionDate',
  'overallManDays',
  'breakdownLine1', 'breakdownLine2', 'breakdownLine3', 'breakdownLine4',
  'breakdownLine5', 'breakdownLine6', 'breakdownLine7',
  'impactComments', 'decision', 'signoffComments',
  'tsmeSignature', 'tsmeDate', 'bojSignature', 'bojDate',
];

/** Escape Vendor CR values before placing them in table cells. */
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Preserve user-entered line breaks as safe HTML breaks. */
function formatValue(str) {
  return escapeHtml(str).replace(/\n/g, '<br>');
}

/** Parse the simple indented key/value frontmatter used by Vendor CR projects. */
function parseFrontmatter(text) {
  const match = (text || '').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;

  const data = {};
  const lines = match[1].split('\n');
  let key = null;
  let buffer = [];

  /** Store the current key's accumulated (possibly multiline) value. */
  function flush() {
    if (!key) return;
    data[key] = buffer.join('\n').trim();
    key = null;
    buffer = [];
  }

  for (const line of lines) {
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (kv) {
      flush();
      key = kv[1];
      buffer = [kv[2]];
    } else if (key && (line.startsWith('  ') || line.startsWith('\t'))) {
      buffer.push(line.replace(/^\s{2}/, ''));
    } else if (key && line.trim() === '' && buffer.length) {
      buffer.push('');
    }
  }
  flush();
  return data;
}

/** Identify content explicitly marked for the Vendor CR form. */
function isVendorCrContent(text) {
  const data = parseFrontmatter(text);
  return data?.template === 'vendor-cr';
}

/** Return every supported Vendor CR field with a string value or empty fallback. */
function mergeVendorCrData(raw) {
  const parsed = parseFrontmatter(raw) || {};
  const data = {};
  for (const field of VENDOR_CR_FIELDS) {
    data[field] = parsed[field] ?? '';
  }
  return data;
}

/** Render parsed Vendor CR fields as the preview table layout. */
function renderVendorCrHtml(raw) {
  const d = mergeVendorCrData(raw);

  return `<div class="vendor-cr-form">
<table class="cr-table">
  <tr><th colspan="3">CHANGE REQUEST FORM</th></tr>
  <tr><td colspan="3">&nbsp;</td></tr>
  <tr><td colspan="3"><strong>Change Description</strong></td></tr>
  <tr>
    <td><strong>Project Name:</strong> ${formatValue(d.projectName)}</td>
    <td><strong>Change Name:</strong> ${formatValue(d.changeName)}</td>
    <td><strong>Number:</strong> ${formatValue(d.changeNumber)}</td>
  </tr>
  <tr>
    <td><strong>Requested By:</strong> ${formatValue(d.requestedBy)}</td>
    <td><strong>Contact:</strong> ${formatValue(d.contact)}</td>
    <td><strong>Date:</strong> ${formatValue(d.requestDate)}</td>
  </tr>
  <tr><td colspan="3"><strong>Description of Change:</strong><br>${formatValue(d.descriptionOfChange)}</td></tr>
  <tr><td colspan="3"><strong>Resource Name:</strong> ${formatValue(d.resourceName)}</td></tr>
  <tr>
    <td><strong>Date Requested:</strong> ${formatValue(d.dateRequested)}</td>
    <td></td>
    <td><strong>Date:</strong> ${formatValue(d.completionDate)}</td>
  </tr>
</table>

<table class="cr-table">
  <tr><th>Change Impact</th></tr>
  <tr><td><strong>Overall workload efforts in man days:</strong> ${formatValue(d.overallManDays)}</td></tr>
  <tr><td><strong>Break down:</strong></td></tr>
  <tr><td>${formatValue(d.breakdownLine1)}</td></tr>
  <tr><td>${formatValue(d.breakdownLine2)}</td></tr>
  <tr><td>${formatValue(d.breakdownLine3)}</td></tr>
  <tr><td>${formatValue(d.breakdownLine4)}</td></tr>
  <tr><td>${formatValue(d.breakdownLine5)}</td></tr>
  <tr><td>${formatValue(d.breakdownLine6)}</td></tr>
  <tr><td>${formatValue(d.breakdownLine7)}</td></tr>
  <tr><td><strong>Comments:</strong> ${formatValue(d.impactComments)}</td></tr>
</table>

<table class="cr-table">
  <tr><th>Sign Offs</th></tr>
  <tr><td><strong>[Circle One]:</strong> ${formatValue(d.decision)}</td></tr>
  <tr><td><strong>Comments:</strong> ${formatValue(d.signoffComments)}</td></tr>
  <tr>
    <td><strong>TSME Signature:</strong> ${formatValue(d.tsmeSignature)}</td>
    <td><strong>Date:</strong> ${formatValue(d.tsmeDate)}</td>
  </tr>
  <tr>
    <td><strong>Bank of Jordan Signature:</strong> ${formatValue(d.bojSignature)}</td>
    <td><strong>Date:</strong> ${formatValue(d.bojDate)}</td>
  </tr>
</table>
</div>`;
}

/** Create the editable Vendor CR starter document for the supplied date. */
function defaultVendorCrMarkdown(today) {
  return `---
template: vendor-cr
projectName: Bank of Jordan — [Project Name]
changeName: [Change Title]
changeNumber: CR-001
requestedBy: [Your Name]
contact: [Email / Phone]
requestDate: ${today}
descriptionOfChange: |
  Describe the requested change, business reason, and expected outcome.
resourceName: [Team / Resource Name]
dateRequested: ${today}
completionDate: [Target Date]
overallManDays: [Number]
breakdownLine1: Analysis — [X] man days
breakdownLine2: Development — [X] man days
breakdownLine3: Testing — [X] man days
breakdownLine4:
breakdownLine5:
breakdownLine6:
breakdownLine7:
impactComments:
decision: 1. Accepted
signoffComments:
tsmeSignature:
tsmeDate:
bojSignature:
bojDate:
---

<!-- Edit the fields above (between --- lines), then Generate Document.
     DOCX export fills the original Vendor CR Word template.
     PDF export uses the preview layout. -->
`;
}

module.exports = {
  VENDOR_CR_FIELDS,
  parseFrontmatter,
  isVendorCrContent,
  mergeVendorCrData,
  renderVendorCrHtml,
  defaultVendorCrMarkdown,
};
