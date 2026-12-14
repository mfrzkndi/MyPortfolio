import { BorderStyle, Document, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import type { CoverLetterDraft } from '../types/coverLetter';
import type { SiteProfile } from '../types/portfolio';

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B7/g, ' | ')
    .replace(/\s*\|\s*/g, ' | ')
    .replace(/[^\x20-\x7E\xA0-\xFF\u2022\n]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function formatContactParts(profile: SiteProfile): string[] {
  const cleanLinkedin = profile.linkedinUrl
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/$/, '');
  return [profile.location, profile.phoneDisplay, profile.publicEmail, cleanLinkedin]
    .map((part) => part.trim())
    .filter(Boolean);
}

function formatSubjectLine(draft: CoverLetterDraft): string {
  const subject = draft.subjectLine.trim();
  if (!subject) return '';
  if (/^(subject|re|perihal)\s*:/i.test(subject)) {
    return subject;
  }
  return draft.detectedLanguage === 'en' ? `Subject: ${subject}` : `Perihal: ${subject}`;
}

function slugPart(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 36);
  return cleaned || fallback;
}

export function buildSafeCoverLetterFilename(
  draft: CoverLetterDraft,
  ext: 'pdf' | 'docx',
): string {
  const company = slugPart(draft.detectedCompany, 'Company');
  const role = slugPart(draft.detectedRole, 'Application');
  const langSuffix = draft.detectedLanguage === 'en' ? 'EN' : 'ID';
  return `Cover_Letter_${company}_${role}_${langSuffix}.${ext}`;
}

export function buildCoverLetterPlainText(
  draft: CoverLetterDraft,
  profile: SiteProfile,
): string {
  const applicant = (draft.applicantName || profile.fullName).trim();
  const contactParts = formatContactParts(profile);
  const subject = formatSubjectLine(draft);

  const blocks: string[] = [];
  blocks.push([applicant, profile.roleTitle.trim(), contactParts.join(' | ')].filter(Boolean).join('\n'));

  if (draft.dateLine.trim()) {
    blocks.push(draft.dateLine.trim());
  }

  const recipients = draft.recipientLines.map((l) => l.trim()).filter(Boolean);
  if (recipients.length > 0) {
    blocks.push(recipients.join('\n'));
  }

  if (subject) {
    blocks.push(subject);
  }

  if (draft.salutation.trim()) {
    blocks.push(draft.salutation.trim());
  }

  const paragraphs = [
    draft.openingParagraph.trim(),
    ...draft.bodyParagraphs.map((p) => p.trim()),
    draft.closingParagraph.trim(),
  ].filter(Boolean);

  blocks.push(...paragraphs);

  const closingLines = [draft.signOff.trim(), applicant].filter(Boolean);
  if (closingLines.length > 0) {
    blocks.push(closingLines.join('\n\n'));
  }

  return blocks.join('\n\n');
}

export function exportCoverLetterPdf(
  draft: CoverLetterDraft,
  profile: SiteProfile,
): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 20;
  const marginTop = 18;
  const marginBottom = 18;
  const contentWidth = pageWidth - marginX * 2; // 170

  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const drawWrapped = (
    text: string,
    opts?: {
      fontSize?: number;
      fontStyle?: 'normal' | 'bold' | 'italic';
      color?: [number, number, number];
      lineHeightMm?: number;
      afterMm?: number;
    },
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const fontSize = opts?.fontSize ?? 10;
    const fontStyle = opts?.fontStyle ?? 'normal';
    const [r, g, b] = opts?.color ?? [31, 41, 55];
    const lineHeight = opts?.lineHeightMm ?? 4.8;

    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(r, g, b);

    const lines = doc.splitTextToSize(clean, contentWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 1);
      doc.text(line, marginX, y);
      y += lineHeight;
    }
    if (opts?.afterMm) {
      y += opts.afterMm;
    }
  };

  const applicant = (draft.applicantName || profile.fullName).trim();

  // Header
  drawWrapped(applicant.toUpperCase(), {
    fontSize: 15,
    fontStyle: 'bold',
    color: [17, 24, 39],
    lineHeightMm: 6.2,
  });

  if (profile.roleTitle.trim()) {
    drawWrapped(profile.roleTitle, {
      fontSize: 10,
      fontStyle: 'normal',
      color: [55, 65, 81],
      lineHeightMm: 4.5,
    });
  }

  const contactParts = formatContactParts(profile);
  if (contactParts.length > 0) {
    drawWrapped(contactParts.join('  |  '), {
      fontSize: 8.8,
      fontStyle: 'normal',
      color: [75, 85, 99],
      lineHeightMm: 4.1,
    });
  }

  y += 1.5;
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // Date
  if (draft.dateLine.trim()) {
    drawWrapped(draft.dateLine, {
      fontSize: 9.8,
      color: [75, 85, 99],
      lineHeightMm: 4.5,
      afterMm: 4.5,
    });
  }

  // Recipient block
  const recipients = draft.recipientLines.map((l) => l.trim()).filter(Boolean);
  if (recipients.length > 0) {
    recipients.forEach((line, idx) => {
      drawWrapped(line, {
        fontSize: 10,
        fontStyle: idx === 0 ? 'bold' : 'normal',
        color: [17, 24, 39],
        lineHeightMm: 4.6,
      });
    });
    y += 4.5;
  }

  // Subject
  const subject = formatSubjectLine(draft);
  if (subject) {
    drawWrapped(subject, {
      fontSize: 10.2,
      fontStyle: 'bold',
      color: [17, 24, 39],
      lineHeightMm: 4.8,
      afterMm: 4.5,
    });
  }

  // Salutation
  if (draft.salutation.trim()) {
    drawWrapped(draft.salutation, {
      fontSize: 10,
      fontStyle: 'normal',
      color: [17, 24, 39],
      lineHeightMm: 4.8,
      afterMm: 3.5,
    });
  }

  // Body paragraphs
  const paragraphs = [
    draft.openingParagraph.trim(),
    ...draft.bodyParagraphs.map((p) => p.trim()),
    draft.closingParagraph.trim(),
  ].filter(Boolean);

  paragraphs.forEach((para) => {
    drawWrapped(para, {
      fontSize: 10,
      fontStyle: 'normal',
      color: [31, 41, 55],
      lineHeightMm: 4.8,
      afterMm: 3.6,
    });
  });

  // Sign-off
  ensureSpace(22);
  y += 2;
  if (draft.signOff.trim()) {
    drawWrapped(draft.signOff, {
      fontSize: 10,
      fontStyle: 'normal',
      color: [31, 41, 55],
      lineHeightMm: 4.8,
      afterMm: 9,
    });
  }

  drawWrapped(applicant, {
    fontSize: 10.2,
    fontStyle: 'bold',
    color: [17, 24, 39],
    lineHeightMm: 4.8,
  });

  doc.setProperties({
    title: sanitizePdfText(`Cover Letter - ${draft.detectedRole} (${draft.detectedCompany})`),
    subject: sanitizePdfText(draft.subjectLine),
    author: sanitizePdfText(applicant),
    creator: 'Cover Letter AI Generator',
  });

  const filename = buildSafeCoverLetterFilename(draft, 'pdf');
  doc.save(filename);
  return filename;
}

export async function exportCoverLetterDocx(
  draft: CoverLetterDraft,
  profile: SiteProfile,
): Promise<string> {
  const applicant = (draft.applicantName || profile.fullName).trim();
  const contactParts = formatContactParts(profile);
  const subject = formatSubjectLine(draft);
  const recipients = draft.recipientLines.map((l) => l.trim()).filter(Boolean);
  const paragraphs = [
    draft.openingParagraph.trim(),
    ...draft.bodyParagraphs.map((p) => p.trim()),
    draft.closingParagraph.trim(),
  ].filter(Boolean);

  const font = 'Calibri';
  const children: Paragraph[] = [];

  // Applicant Name
  children.push(
    new Paragraph({
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: applicant.toUpperCase(),
          bold: true,
          size: 30, // 15pt
          color: '111827',
          font,
        }),
      ],
    }),
  );

  // Role Title
  if (profile.roleTitle.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 50 },
        children: [
          new TextRun({
            text: profile.roleTitle.trim(),
            size: 21, // 10.5pt
            color: '374151',
            font,
          }),
        ],
      }),
    );
  }

  // Contact Bar with subtle bottom divider
  children.push(
    new Paragraph({
      spacing: { after: 260 },
      border: {
        bottom: {
          color: '111827',
          space: 6,
          style: BorderStyle.SINGLE,
          size: 8,
        },
      },
      children: [
        new TextRun({
          text: contactParts.join('  |  '),
          size: 18, // 9pt
          color: '4B5563',
          font,
        }),
      ],
    }),
  );

  // Date
  if (draft.dateLine.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: draft.dateLine.trim(),
            size: 21,
            color: '4B5563',
            font,
          }),
        ],
      }),
    );
  }

  // Recipient block
  if (recipients.length > 0) {
    recipients.forEach((line, idx) => {
      children.push(
        new Paragraph({
          spacing: { after: idx === recipients.length - 1 ? 220 : 40 },
          children: [
            new TextRun({
              text: line,
              bold: idx === 0,
              size: 21,
              color: '111827',
              font,
            }),
          ],
        }),
      );
    });
  }

  // Subject line
  if (subject) {
    children.push(
      new Paragraph({
        spacing: { after: 220 },
        children: [
          new TextRun({
            text: subject,
            bold: true,
            size: 22, // 11pt
            color: '111827',
            font,
          }),
        ],
      }),
    );
  }

  // Salutation
  if (draft.salutation.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: draft.salutation.trim(),
            size: 21,
            color: '111827',
            font,
          }),
        ],
      }),
    );
  }

  // Body paragraphs
  paragraphs.forEach((para) => {
    children.push(
      new Paragraph({
        spacing: { line: 276, after: 180 },
        children: [
          new TextRun({
            text: para,
            size: 21,
            color: '1F2937',
            font,
          }),
        ],
      }),
    );
  });

  // Sign-off & Name
  if (draft.signOff.trim()) {
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 440 },
        children: [
          new TextRun({
            text: draft.signOff.trim(),
            size: 21,
            color: '1F2937',
            font,
          }),
        ],
      }),
    );
  }

  children.push(
    new Paragraph({
      spacing: { after: 0 },
      children: [
        new TextRun({
          text: applicant,
          bold: true,
          size: 22,
          color: '111827',
          font,
        }),
      ],
    }),
  );

  const doc = new Document({
    creator: applicant,
    title: `Cover Letter - ${draft.detectedRole} (${draft.detectedCompany})`,
    description: draft.subjectLine,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips
              height: 16838, // A4 height in twips
            },
            margin: {
              top: 1440, // 1 inch
              right: 1440,
              bottom: 1440,
              left: 1440,
            },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const filename = buildSafeCoverLetterFilename(draft, 'docx');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
