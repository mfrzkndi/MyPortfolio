import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import { DEFAULT_PORTFOLIO_URL } from '../data/defaultPortfolio';
import type {
  CoverLetterDraft,
  CoverLetterExperienceHighlight,
} from '../types/coverLetter';
import type { SiteProfile } from '../types/portfolio';

export interface RichTextSpan {
  text: string;
  bold: boolean;
}

export function stripInlineBoldMarkers(raw: string): string {
  return raw.replace(/\*\*(.+?)\*\*/g, '$1');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseInlineBoldSpans(
  raw: string,
  autoBoldPhrase?: string,
): RichTextSpan[] {
  let source = raw.trim();
  if (!source) return [];

  // If no explicit **bold** markers exist and autoBoldPhrase is supplied, bold its first match.
  if (
    autoBoldPhrase &&
    autoBoldPhrase.trim().length >= 3 &&
    !source.includes('**')
  ) {
    const cleanPhrase = autoBoldPhrase.trim();
    const regex = new RegExp(`(${escapeRegExp(cleanPhrase)})`, 'i');
    if (regex.test(source)) {
      source = source.replace(regex, '**$1**');
    }
  }

  const spans: RichTextSpan[] = [];
  const tokenRegex = /\*\*(.+?)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ text: source.slice(lastIndex, match.index), bold: false });
    }
    if (match[1]) {
      spans.push({ text: match[1], bold: true });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < source.length) {
    spans.push({ text: source.slice(lastIndex), bold: false });
  }

  return spans.length > 0 ? spans : [{ text: source, bold: false }];
}

function sanitizePdfText(raw: string): string {
  return raw
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B7/g, ' | ')
    .replace(
      /[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\n]/g,
      ' ',
    )
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function formatHeaderLocation(
  profile: SiteProfile,
  detectedLanguage: 'id' | 'en',
): string {
  const raw = profile.location.trim();
  if (!raw) return '';

  if (detectedLanguage === 'en') {
    let localized = raw
      .replace(/\bKutai Timur\b/gi, 'East Kutai Regency')
      .replace(/\bKalimantan Timur\b/gi, 'East Kalimantan')
      .replace(/\bJawa Tengah\b/gi, 'Central Java')
      .replace(/\bJawa Barat\b/gi, 'West Java')
      .replace(/\bJawa Timur\b/gi, 'East Java');
    if (
      /\b(Kalimantan|Java|Regency|Jakarta|Papua|Sumatra|Sulawesi)\b/i.test(
        localized,
      ) &&
      !/\bindonesia\b/i.test(localized)
    ) {
      localized = `${localized}, Indonesia`;
    }
    return localized;
  }

  return raw
    .replace(/\bEast Kutai Regency\b/gi, 'Kutai Timur')
    .replace(/\bEast Kutai\b/gi, 'Kutai Timur')
    .replace(/\bEast Kalimantan\b/gi, 'Kalimantan Timur')
    .replace(/\bCentral Java\b/gi, 'Jawa Tengah')
    .replace(/\bWest Java\b/gi, 'Jawa Barat')
    .replace(/\bEast Java\b/gi, 'Jawa Timur');
}

export interface ContactBarSegment {
  text: string;
  href?: string;
}

export function normalizeSafeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return '';
  }
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) {
    return '';
  }
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return candidate;
  } catch {
    return '';
  }
}

export function formatDisplayUrl(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, '')
    .replace(/\/+$/, '');
}

export function buildContactHeaderSegments(
  profile: SiteProfile,
  opts?: { locationText?: string },
): ContactBarSegment[] {
  const segments: ContactBarSegment[] = [];

  if (opts?.locationText?.trim()) {
    segments.push({ text: opts.locationText.trim() });
  }

  const phone = profile.phoneDisplay.trim();
  if (phone) {
    segments.push({ text: phone });
  }

  const email = profile.publicEmail.trim();
  if (email) {
    segments.push({
      text: email,
      href: email.includes('@') ? `mailto:${email}` : undefined,
    });
  }

  const linkedinDisplay = formatDisplayUrl(profile.linkedinUrl);
  if (linkedinDisplay) {
    const linkedinHref = normalizeSafeHttpUrl(profile.linkedinUrl);
    segments.push({
      text: linkedinDisplay,
      ...(linkedinHref ? { href: linkedinHref } : {}),
    });
  }

  const rawPortfolio = (profile.portfolioUrl ?? DEFAULT_PORTFOLIO_URL).trim();
  const portfolioDisplay = formatDisplayUrl(rawPortfolio);
  if (portfolioDisplay) {
    const portfolioHref = normalizeSafeHttpUrl(rawPortfolio);
    segments.push({
      text: portfolioDisplay,
      ...(portfolioHref ? { href: portfolioHref } : {}),
    });
  }

  return segments;
}

export function formatHeaderContactLine(profile: SiteProfile): string {
  return buildContactHeaderSegments(profile)
    .map((segment) => segment.text)
    .join(' | ');
}

export function drawPdfContactSegments(
  doc: jsPDF,
  segments: ContactBarSegment[],
  opts: {
    x: number;
    maxWidth: number;
    font: 'times' | 'helvetica';
    fontSize: number;
    color: [number, number, number];
    separator: string;
    lineHeightMm: number;
    getY: () => number;
    advanceY: (deltaMm: number) => void;
    ensureSpace: (neededMm: number) => void;
    sanitize?: (raw: string) => string;
  },
): void {
  const cleanFn = opts.sanitize ?? sanitizePdfText;
  const cleaned = segments
    .map((s) => ({ text: cleanFn(s.text), href: s.href }))
    .filter((s) => s.text);
  if (cleaned.length === 0) return;

  doc.setFont(opts.font, 'normal');
  doc.setFontSize(opts.fontSize);
  doc.setTextColor(...opts.color);

  const sepWidth = doc.getTextWidth(opts.separator);
  const rows: ContactBarSegment[][] = [];
  let currentRow: ContactBarSegment[] = [];
  let currentRowWidth = 0;

  for (const seg of cleaned) {
    const segWidth = doc.getTextWidth(seg.text);
    const needed =
      currentRow.length === 0 ? segWidth : currentRowWidth + sepWidth + segWidth;
    if (currentRow.length > 0 && needed > opts.maxWidth) {
      rows.push(currentRow);
      currentRow = [seg];
      currentRowWidth = segWidth;
    } else {
      currentRow.push(seg);
      currentRowWidth = needed;
    }
  }
  if (currentRow.length > 0) {
    rows.push(currentRow);
  }

  rows.forEach((row) => {
    if (row.length === 1 && doc.getTextWidth(row[0].text) > opts.maxWidth) {
      const wrapped = doc.splitTextToSize(row[0].text, opts.maxWidth) as string[];
      wrapped.forEach((line) => {
        opts.ensureSpace(opts.lineHeightMm);
        doc.setFont(opts.font, 'normal');
        doc.setFontSize(opts.fontSize);
        doc.setTextColor(...opts.color);
        if (row[0].href) {
          doc.textWithLink(line, opts.x, opts.getY(), { url: row[0].href });
        } else {
          doc.text(line, opts.x, opts.getY());
        }
        opts.advanceY(opts.lineHeightMm);
      });
      return;
    }

    opts.ensureSpace(opts.lineHeightMm);
    doc.setFont(opts.font, 'normal');
    doc.setFontSize(opts.fontSize);
    doc.setTextColor(...opts.color);

    let cursorX = opts.x;
    row.forEach((seg, idx) => {
      if (idx > 0) {
        doc.text(opts.separator, cursorX, opts.getY());
        cursorX += sepWidth;
      }
      if (seg.href) {
        doc.textWithLink(seg.text, cursorX, opts.getY(), { url: seg.href });
      } else {
        doc.text(seg.text, cursorX, opts.getY());
      }
      cursorX += doc.getTextWidth(seg.text);
    });
    opts.advanceY(opts.lineHeightMm);
  });
}

export function formatSubjectLine(draft: CoverLetterDraft): string {
  const subject = stripInlineBoldMarkers(draft.subjectLine).trim();
  if (!subject) return '';
  if (/^(subject|re|perihal)\s*:/i.test(subject)) {
    return subject;
  }
  return draft.detectedLanguage === 'en'
    ? `Subject: ${subject}`
    : `Perihal: ${subject}`;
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

function getNormalizedHighlights(
  draft: CoverLetterDraft,
): CoverLetterExperienceHighlight[] {
  if (!Array.isArray(draft.experienceHighlights)) return [];
  return draft.experienceHighlights
    .map((item) => ({
      title: stripInlineBoldMarkers(item?.title || '')
        .trim()
        .replace(/:+$/, ''),
      description: (item?.description || '').trim(),
    }))
    .filter((item) => item.title && item.description);
}

export function buildCoverLetterPlainText(
  draft: CoverLetterDraft,
  profile: SiteProfile,
): string {
  const applicant = (draft.applicantName || profile.fullName).trim();
  const locationLine = formatHeaderLocation(profile, draft.detectedLanguage);
  const contactLine = formatHeaderContactLine(profile);
  const subject = formatSubjectLine(draft);
  const highlights = getNormalizedHighlights(draft);

  const blocks: string[] = [];
  blocks.push([applicant, locationLine, contactLine].filter(Boolean).join('\n'));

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

  const openingClean = stripInlineBoldMarkers(draft.openingParagraph).trim();
  if (draft.salutation.trim() && openingClean) {
    blocks.push(`${draft.salutation.trim()}\n${openingClean}`);
  } else if (draft.salutation.trim()) {
    blocks.push(draft.salutation.trim());
  } else if (openingClean) {
    blocks.push(openingClean);
  }

  const introHighlights = stripInlineBoldMarkers(
    draft.highlightsIntroParagraph || '',
  ).trim();
  if (introHighlights && highlights.length > 0) {
    const bulletLines = highlights
      .map((h) => `• ${h.title}: ${stripInlineBoldMarkers(h.description)}`)
      .join('\n');
    blocks.push(`${introHighlights}\n${bulletLines}`);
  } else {
    if (introHighlights) blocks.push(introHighlights);
    if (highlights.length > 0) {
      blocks.push(
        highlights
          .map((h) => `• ${h.title}: ${stripInlineBoldMarkers(h.description)}`)
          .join('\n'),
      );
    }
  }

  draft.bodyParagraphs
    .map((p) => stripInlineBoldMarkers(p).trim())
    .filter(Boolean)
    .forEach((p) => blocks.push(p));

  const closingClean = stripInlineBoldMarkers(draft.closingParagraph).trim();
  if (closingClean) {
    blocks.push(closingClean);
  }

  const closingLines = [draft.signOff.trim(), applicant].filter(Boolean);
  if (closingLines.length > 0) {
    blocks.push(closingLines.join('\n'));
  }

  return blocks.join('\n\n');
}

interface WordSegment {
  text: string;
  bold: boolean;
  width: number;
}

interface WordGroup {
  segments: WordSegment[];
  totalWidth: number;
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

  const pageWidth = doc.internal.pageSize.getWidth(); // 210 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297 mm
  const margin = 25.4; // Standard 1-inch margin matching reference PDF
  const contentWidth = pageWidth - margin * 2; // 159.2 mm
  const fontSize = 11;
  const lineHeightMm = 4.7;
  const tightLineHeightMm = 4.55;
  const paragraphGapMm = 4.5;

  let y = margin;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const drawSimpleLine = (
    text: string,
    opts?: {
      bold?: boolean;
      lineHeight?: number;
      afterMm?: number;
      maxWidth?: number;
      x?: number;
    },
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const x = opts?.x ?? margin;
    const maxW = opts?.maxWidth ?? contentWidth;
    const lh = opts?.lineHeight ?? lineHeightMm;

    doc.setFont('times', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(0, 0, 0);

    const lines = doc.splitTextToSize(clean, maxW) as string[];
    for (const line of lines) {
      ensureSpace(lh);
      doc.text(line, x, y);
      y += lh;
    }
    if (opts?.afterMm) {
      y += opts.afterMm;
    }
  };

  const drawRichParagraph = (
    spans: RichTextSpan[],
    opts?: {
      x?: number;
      maxWidth?: number;
      align?: 'left' | 'justify';
      lineHeight?: number;
      afterMm?: number;
      bulletMarker?: { x: number; char: string };
    },
  ) => {
    const x = opts?.x ?? margin;
    const maxW = opts?.maxWidth ?? contentWidth;
    const align = opts?.align ?? 'justify';
    const lh = opts?.lineHeight ?? lineHeightMm;

    doc.setFontSize(fontSize);
    doc.setTextColor(0, 0, 0);
    doc.setFont('times', 'normal');
    const baseSpaceWidth = doc.getTextWidth(' ');

    // Tokenize rich spans into whitespace-separated WordGroups (preserving inline bold boundaries)
    const words: WordGroup[] = [];
    let currentSegments: WordSegment[] = [];

    const flushWord = () => {
      if (currentSegments.length === 0) return;
      const totalWidth = currentSegments.reduce((sum, s) => sum + s.width, 0);
      words.push({ segments: currentSegments, totalWidth });
      currentSegments = [];
    };

    for (const span of spans) {
      const cleanSpanText = span.text
        .replace(/\u00D7/g, 'x')
        .replace(/\u00B7/g, ' | ')
        .replace(
          /[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\n]/g,
          ' ',
        )
        .replace(/[ \t\n]+/g, ' ');

      if (!cleanSpanText) continue;

      doc.setFont('times', span.bold ? 'bold' : 'normal');
      const parts = cleanSpanText.split(/( )/);
      for (const part of parts) {
        if (!part) continue;
        if (part === ' ') {
          flushWord();
        } else {
          currentSegments.push({
            text: part,
            bold: span.bold,
            width: doc.getTextWidth(part),
          });
        }
      }
    }
    flushWord();

    if (words.length === 0) return;

    // Greedy wrap WordGroups to maxW
    const lines: WordGroup[][] = [];
    let currentLine: WordGroup[] = [];
    let currentLineWidth = 0;

    for (const word of words) {
      const neededWidth =
        currentLine.length === 0
          ? word.totalWidth
          : currentLineWidth + baseSpaceWidth + word.totalWidth;

      if (currentLine.length > 0 && neededWidth > maxW) {
        lines.push(currentLine);
        currentLine = [word];
        currentLineWidth = word.totalWidth;
      } else {
        currentLine.push(word);
        currentLineWidth = neededWidth;
      }
    }
    if (currentLine.length > 0) {
      lines.push(currentLine);
    }

    lines.forEach((line, lineIdx) => {
      ensureSpace(lh);

      if (lineIdx === 0 && opts?.bulletMarker) {
        doc.setFont('times', 'normal');
        doc.setFontSize(fontSize);
        doc.setTextColor(0, 0, 0);
        doc.text(opts.bulletMarker.char, opts.bulletMarker.x, y);
      }

      const isLastLine = lineIdx === lines.length - 1;
      const canJustify = align === 'justify' && !isLastLine && line.length > 1;
      const wordsSumWidth = line.reduce((sum, w) => sum + w.totalWidth, 0);
      const rawGap = canJustify
        ? (maxW - wordsSumWidth) / (line.length - 1)
        : baseSpaceWidth;
      const gap =
        canJustify && rawGap > baseSpaceWidth * 4.5 ? baseSpaceWidth : rawGap;

      let cursorX = x;
      for (const word of line) {
        for (const seg of word.segments) {
          doc.setFont('times', seg.bold ? 'bold' : 'normal');
          doc.text(seg.text, cursorX, y);
          cursorX += seg.width;
        }
        cursorX += gap;
      }

      y += lh;
    });

    if (opts?.afterMm) {
      y += opts.afterMm;
    }
  };

  const applicant = (draft.applicantName || profile.fullName).trim();
  const locationLine = formatHeaderLocation(profile, draft.detectedLanguage);
  const contactSegments = buildContactHeaderSegments(profile);

  // 1. Header Block (Left-aligned, 11pt Times New Roman, pure black, NO border rule)
  drawSimpleLine(applicant, { bold: true, lineHeight: tightLineHeightMm });
  if (locationLine) {
    drawSimpleLine(locationLine, { lineHeight: tightLineHeightMm });
  }
  if (contactSegments.length > 0) {
    drawPdfContactSegments(doc, contactSegments, {
      x: margin,
      maxWidth: contentWidth,
      font: 'times',
      fontSize,
      color: [0, 0, 0],
      separator: ' | ',
      lineHeightMm: tightLineHeightMm,
      getY: () => y,
      advanceY: (delta) => {
        y += delta;
      },
      ensureSpace,
    });
    y += paragraphGapMm;
  } else {
    y += paragraphGapMm;
  }

  // 2. Date Line
  if (draft.dateLine.trim()) {
    drawSimpleLine(draft.dateLine, {
      lineHeight: tightLineHeightMm,
      afterMm: paragraphGapMm,
    });
  }

  // 3. Recipient Block (Line 0 bold, lines 1+ normal)
  const recipients = draft.recipientLines.map((l) => l.trim()).filter(Boolean);
  if (recipients.length > 0) {
    recipients.forEach((line, idx) => {
      drawSimpleLine(line, {
        bold: idx === 0,
        lineHeight: tightLineHeightMm,
        afterMm: idx === recipients.length - 1 ? paragraphGapMm : 0,
      });
    });
  }

  // 4. Subject Line (Bold entire line)
  const subject = formatSubjectLine(draft);
  if (subject) {
    drawSimpleLine(subject, {
      bold: true,
      lineHeight: lineHeightMm,
      afterMm: paragraphGapMm,
    });
  }

  // 5. Salutation (Normal, flows tightly into opening paragraph matching reference)
  if (draft.salutation.trim()) {
    drawSimpleLine(draft.salutation, {
      lineHeight: lineHeightMm,
      afterMm: 0.4,
    });
  }

  // 6. Opening Paragraph (Justified, auto-bolds target role)
  if (draft.openingParagraph.trim()) {
    drawRichParagraph(
      parseInlineBoldSpans(draft.openingParagraph, draft.detectedRole),
      { align: 'justify', afterMm: paragraphGapMm },
    );
  }

  // 7. Highlights Intro + Bullet Highlights
  const highlights = getNormalizedHighlights(draft);
  const introHighlights = (draft.highlightsIntroParagraph || '').trim();
  if (introHighlights) {
    drawRichParagraph(parseInlineBoldSpans(introHighlights), {
      align: 'justify',
      afterMm: highlights.length > 0 ? 1.5 : paragraphGapMm,
    });
  }

  if (highlights.length > 0) {
    const bulletCharX = margin + 6.35; // 0.25 in indent
    const bulletTextX = margin + 12.7; // 0.50 in indent
    const bulletWidth = contentWidth - 12.7;

    highlights.forEach((item, idx) => {
      const spans: RichTextSpan[] = [
        { text: `${item.title}:`, bold: true },
        { text: ' ', bold: false },
        ...parseInlineBoldSpans(item.description),
      ];
      drawRichParagraph(spans, {
        x: bulletTextX,
        maxWidth: bulletWidth,
        align: 'justify',
        bulletMarker: { x: bulletCharX, char: '\u2022' },
        afterMm: idx === highlights.length - 1 ? paragraphGapMm : 1.6,
      });
    });
  }

  // 8. Closing Alignment Paragraph(s)
  draft.bodyParagraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .forEach((para) => {
      drawRichParagraph(parseInlineBoldSpans(para), {
        align: 'justify',
        afterMm: paragraphGapMm,
      });
    });

  // 9. Final Closing Paragraph
  if (draft.closingParagraph.trim()) {
    drawRichParagraph(parseInlineBoldSpans(draft.closingParagraph), {
      align: 'justify',
      afterMm: paragraphGapMm,
    });
  }

  // 10. Sign-off (Normal) immediately followed by Bold Applicant Name
  ensureSpace(lineHeightMm * 2 + 1);
  if (draft.signOff.trim()) {
    drawSimpleLine(draft.signOff, {
      lineHeight: tightLineHeightMm,
      afterMm: 0,
    });
  }
  drawSimpleLine(applicant, {
    bold: true,
    lineHeight: tightLineHeightMm,
  });

  doc.setProperties({
    title: sanitizePdfText(
      `Cover Letter - ${draft.detectedRole} (${draft.detectedCompany})`,
    ),
    subject: sanitizePdfText(subject || draft.subjectLine),
    author: sanitizePdfText(applicant),
    creator: 'Cover Letter Generator',
  });

  const filename = buildSafeCoverLetterFilename(draft, 'pdf');
  doc.save(filename);
  return filename;
}

function toDocxTextRuns(
  spans: RichTextSpan[],
  font: string,
  size: number,
  color: string,
): TextRun[] {
  return spans.map(
    (s) =>
      new TextRun({
        text: s.text,
        bold: s.bold,
        size,
        color,
        font,
      }),
  );
}

export async function exportCoverLetterDocx(
  draft: CoverLetterDraft,
  profile: SiteProfile,
): Promise<string> {
  const applicant = (draft.applicantName || profile.fullName).trim();
  const locationLine = formatHeaderLocation(profile, draft.detectedLanguage);
  const contactSegments = buildContactHeaderSegments(profile);
  const subject = formatSubjectLine(draft);
  const recipients = draft.recipientLines.map((l) => l.trim()).filter(Boolean);
  const highlights = getNormalizedHighlights(draft);

  const font = 'Times New Roman';
  const size = 22; // Uniform 11pt across entire document matching reference PDF
  const color = '000000';
  const children: Paragraph[] = [];

  // 1. Header: Bold Name, Location, Contact (NO uppercase, NO divider line, NO roleTitle)
  children.push(
    new Paragraph({
      spacing: { line: 260, after: 0 },
      children: [
        new TextRun({
          text: applicant,
          bold: true,
          size,
          color,
          font,
        }),
      ],
    }),
  );

  if (locationLine) {
    children.push(
      new Paragraph({
        spacing: { line: 260, after: contactSegments.length > 0 ? 0 : 240 },
        children: [
          new TextRun({
            text: locationLine,
            size,
            color,
            font,
          }),
        ],
      }),
    );
  }

  if (contactSegments.length > 0) {
    const contactRuns: Array<TextRun | ExternalHyperlink> = [];
    contactSegments.forEach((seg, idx) => {
      if (idx > 0) {
        contactRuns.push(
          new TextRun({
            text: ' | ',
            size,
            color,
            font,
          }),
        );
      }
      if (seg.href) {
        contactRuns.push(
          new ExternalHyperlink({
            link: seg.href,
            children: [
              new TextRun({
                text: seg.text,
                size,
                color,
                font,
              }),
            ],
          }),
        );
      } else {
        contactRuns.push(
          new TextRun({
            text: seg.text,
            size,
            color,
            font,
          }),
        );
      }
    });

    children.push(
      new Paragraph({
        spacing: { line: 260, after: 240 },
        children: contactRuns,
      }),
    );
  }

  // 2. Date
  if (draft.dateLine.trim()) {
    children.push(
      new Paragraph({
        spacing: { line: 260, after: 240 },
        children: [
          new TextRun({
            text: draft.dateLine.trim(),
            size,
            color,
            font,
          }),
        ],
      }),
    );
  }

  // 3. Recipient Block
  if (recipients.length > 0) {
    recipients.forEach((line, idx) => {
      children.push(
        new Paragraph({
          spacing: { line: 260, after: idx === recipients.length - 1 ? 240 : 0 },
          children: [
            new TextRun({
              text: line,
              bold: idx === 0,
              size,
              color,
              font,
            }),
          ],
        }),
      );
    });
  }

  // 4. Subject Line
  if (subject) {
    children.push(
      new Paragraph({
        spacing: { line: 260, after: 240 },
        children: [
          new TextRun({
            text: subject,
            bold: true,
            size,
            color,
            font,
          }),
        ],
      }),
    );
  }

  // 5. Salutation (directly above opening paragraph)
  if (draft.salutation.trim()) {
    children.push(
      new Paragraph({
        spacing: { line: 276, after: 20 },
        children: [
          new TextRun({
            text: draft.salutation.trim(),
            size,
            color,
            font,
          }),
        ],
      }),
    );
  }

  // 6. Opening Paragraph (Justified)
  if (draft.openingParagraph.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { line: 276, after: 220 },
        children: toDocxTextRuns(
          parseInlineBoldSpans(draft.openingParagraph, draft.detectedRole),
          font,
          size,
          color,
        ),
      }),
    );
  }

  // 7. Highlights Intro + Hanging-Indent Bullets
  const introHighlights = (draft.highlightsIntroParagraph || '').trim();
  if (introHighlights) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { line: 276, after: highlights.length > 0 ? 80 : 220 },
        children: toDocxTextRuns(
          parseInlineBoldSpans(introHighlights),
          font,
          size,
          color,
        ),
      }),
    );
  }

  highlights.forEach((item, idx) => {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { left: 720, hanging: 360 },
        spacing: { line: 276, after: idx === highlights.length - 1 ? 220 : 80 },
        children: [
          new TextRun({
            text: '\u2022\t',
            size,
            color,
            font,
          }),
          new TextRun({
            text: `${item.title}: `,
            bold: true,
            size,
            color,
            font,
          }),
          ...toDocxTextRuns(
            parseInlineBoldSpans(item.description),
            font,
            size,
            color,
          ),
        ],
      }),
    );
  });

  // 8. Closing Alignment Paragraph(s)
  draft.bodyParagraphs
    .map((p) => p.trim())
    .filter(Boolean)
    .forEach((para) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { line: 276, after: 220 },
          children: toDocxTextRuns(
            parseInlineBoldSpans(para),
            font,
            size,
            color,
          ),
        }),
      );
    });

  // 9. Final Closing Paragraph
  if (draft.closingParagraph.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { line: 276, after: 220 },
        children: toDocxTextRuns(
          parseInlineBoldSpans(draft.closingParagraph),
          font,
          size,
          color,
        ),
      }),
    );
  }

  // 10. Sign-off immediately followed by Bold Applicant Name
  if (draft.signOff.trim()) {
    children.push(
      new Paragraph({
        spacing: { line: 260, after: 0 },
        children: [
          new TextRun({
            text: draft.signOff.trim(),
            size,
            color,
            font,
          }),
        ],
      }),
    );
  }

  children.push(
    new Paragraph({
      spacing: { line: 260, after: 0 },
      children: [
        new TextRun({
          text: applicant,
          bold: true,
          size,
          color,
          font,
        }),
      ],
    }),
  );

  const doc = new Document({
    creator: applicant,
    title: `Cover Letter - ${draft.detectedRole} (${draft.detectedCompany})`,
    description: subject || draft.subjectLine,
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
