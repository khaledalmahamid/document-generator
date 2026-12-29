const fs = require('fs');
const path = require('path');
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');
const { mergeVendorCrData } = require('./vendor-cr-data');

const TEMPLATE_PATH = path.join(__dirname, 'templates', 'vendor-cr.docx');

/** Fill the packaged Vendor CR DOCX template from the editor frontmatter. */
function fillVendorCrDocx(rawText) {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error('Vendor CR template file not found.');
  }

  const data = mergeVendorCrData(rawText);
  const content = fs.readFileSync(TEMPLATE_PATH);
  const doc = new Docxtemplater(new PizZip(content), {
    paragraphLoop: true,
    linebreaks: true,
  });

  doc.render(data);
  return doc.getZip().generate({ type: 'nodebuffer' });
}

module.exports = { fillVendorCrDocx, TEMPLATE_PATH };
