import { jsPDF } from 'jspdf';

// Generates a single-page A4 cover letter PDF matching the required format:
// Helvetica, name header (14pt bold), gray contact line, HR divider, justified body,
// bullet support, "Yours sincerely," closing + bold signature.

const MM = (v) => v; // jsPDF default unit is mm when configured below

export function generateCoverLetterPDF({ profile, job, coverLetter }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20; // 2cm
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  doc.setFont('helvetica', 'normal');

  // --- Name header (14pt bold) ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 20, 20);
  doc.text(profile.name || '', margin, y);
  y += 6;

  // --- Contact line (8.5pt gray) ---
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 120, 120);
  const contact = [profile.phone, profile.email, profile.linkedin, profile.location]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(contact, margin, y);
  y += 4;

  // --- HR divider (0.7pt #CCCCCC) ---
  doc.setDrawColor(204, 204, 204);
  doc.setLineWidth(0.25);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  doc.setTextColor(30, 30, 30);

  // --- Body (date, recipient, salutation, paragraphs, closing) ---
  // The z.ai output already includes date/recipient/salutation/closing; render it
  // as justified paragraphs, with bullet handling for lines starting with - or •.
  doc.setFontSize(9.5);
  const lineHeight = 4.8; // ~13.5pt leading
  const paragraphs = (coverLetter || '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  const writeParagraph = (text) => {
    const isBullet = /^[-•*]\s+/.test(text);
    const cleanText = isBullet ? text.replace(/^[-•*]\s+/, '') : text;
    const indent = isBullet ? 6 : 0;
    const wrapWidth = contentWidth - indent;
    const lines = doc.splitTextToSize(cleanText, wrapWidth);

    lines.forEach((line, idx) => {
      if (y > 280) return; // keep on one page
      if (isBullet && idx === 0) {
        doc.text('•', margin, y);
      }
      // Justify all but the last line of a paragraph.
      const align = idx < lines.length - 1 && !isBullet ? 'justify' : 'left';
      doc.text(line, margin + indent, y, { align: align === 'justify' ? 'justify' : 'left', maxWidth: wrapWidth });
      y += lineHeight;
    });
    y += isBullet ? 1 : 2.5;
  };

  paragraphs.forEach((p) => {
    // Multi-line blocks (e.g. date + recipient) split further by single newlines.
    const subLines = p.split(/\n/).map((s) => s.trim());
    if (subLines.length > 1 && subLines.every((l) => l.length < 80)) {
      subLines.forEach((l) => {
        if (y > 285) return;
        doc.text(l, margin, y);
        y += lineHeight;
      });
      y += 2.5;
    } else {
      writeParagraph(p);
    }
  });

  const filename = `Cover_Letter_${(job.company || 'Company').replace(/[^a-z0-9]+/gi, '_')}.pdf`;
  doc.save(filename);
  return filename;
}
