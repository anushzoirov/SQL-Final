// =====================================================================
// certificate/certificate.js — the PDF ownership certificate.
// A DEMO document, watermarked as not legally valid.
// writeCertificate(data, stream) draws it and sends it to the stream.
// =====================================================================

const path = require('path');
const PDFDocument = require('pdfkit');

const INK = '#1C2B2D';
const OCHRE = '#C08A2E';
const FELT = '#F3EFE6';
const MUTED = '#5E6B6C';
const FONT = path.join(__dirname, 'fonts', 'IBMPlexSans-Regular.ttf');
const FONT_BOLD = path.join(__dirname, 'fonts', 'IBMPlexSans-SemiBold.ttf');

const tenge = (n) => `₸${Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ')}`;
const longDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function writeCertificate(inv, stream) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
  doc.pipe(stream);
  doc.registerFont('regular', FONT);
  doc.registerFont('bold', FONT_BOLD);

  const W = doc.page.width;   // 842
  const H = doc.page.height;  // 595

  // Background and frame
  doc.rect(0, 0, W, H).fill(FELT);
  doc.lineWidth(1.5).rect(28, 28, W - 56, H - 56).stroke(INK);
  doc.lineWidth(0.5).rect(36, 36, W - 72, H - 72).stroke(OCHRE);

  // Watermark
  doc.save();
  doc.rotate(-24, { origin: [W / 2, H / 2] });
  doc.font('bold').fontSize(64).fillColor(OCHRE).opacity(0.13)
    .text('DEMO — NOT A LEGAL DOCUMENT', 0, H / 2 - 40, { width: W, align: 'center' });
  doc.restore();
  doc.opacity(1);

  // Wordmark
  doc.font('bold').fontSize(30).fillColor(INK).text('ORTAQ', 70, 66);
  doc.font('regular').fontSize(9).fillColor(MUTED).text('Equity marketplace for Kazakhstan’s small businesses', 70, 104);
  doc.font('regular').fontSize(9).fillColor(MUTED)
    .text(`Certificate No. ${inv.certificate_no}`, W - 300, 74, { width: 230, align: 'right' })
    .text(`Issued ${longDate(inv.issued_at)}`, W - 300, 88, { width: 230, align: 'right' });

  // Title
  doc.font('bold').fontSize(26).fillColor(INK).text('Certificate of Equity Investment', 70, 160);
  doc.moveTo(70, 200).lineTo(190, 200).lineWidth(2).stroke(OCHRE);

  // Statement
  doc.font('regular').fontSize(13).fillColor(INK)
    .text('This certifies that', 70, 228)
    .font('bold').fontSize(22).text(inv.investor_name, 70, 248)
    .font('regular').fontSize(13)
    .text(`has invested in ${inv.company_name} (${inv.city}, Kazakhstan) through the ORTAQ platform and holds the share stated below.`, 70, 284, { width: 560 });

  // Key figures
  const figures = [
    ['Amount invested', tenge(inv.amount)],
    ['Equity share', `${Number(inv.equity_pct).toFixed(4)}%`],
    ['Company valuation', tenge(inv.valuation)],
    ['Payment reference', inv.reference],
  ];
  figures.forEach(([label, value], i) => {
    const x = 70 + i * 178;
    doc.font('regular').fontSize(9).fillColor(MUTED).text(label, x, 360);
    doc.font('bold').fontSize(16).fillColor(INK).text(value, x, 374, { width: 170 });
  });

  // Footer
  doc.moveTo(70, 440).lineTo(W - 70, 440).lineWidth(0.5).stroke(MUTED);
  doc.font('regular').fontSize(8.5).fillColor(MUTED).text(
    'Demo document created for a university database project. ' +
    'It does not prove legal ownership of shares. In a real launch, ownership would be registered with ' +
    'the company and the state register, and payments handled by a licensed provider.',
    70, 452, { width: W - 140 }
  );
  doc.font('bold').fontSize(9).fillColor(INK).text(`Verification code: ${inv.certificate_no}-${inv.investment_id * 7919 % 100000}`, 70, 500);

  doc.end();
}

module.exports = { writeCertificate };
