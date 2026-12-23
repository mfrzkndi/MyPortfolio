import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import type { CoverLetterDraft, TailoredCvData } from '../types/coverLetter';
import type { SiteProfile } from '../types/portfolio';
import {
  buildContactHeaderSegments,
  drawPdfContactSegments,
  formatHeaderContactLine,
  formatHeaderLocation,
} from './coverLetterExporter';
import { stripMarkdownLinks } from './richLinks';

interface CvSectionLabels {
  summary: string;
  experience: string;
  projects: string;
  education: string;
  certifications: string;
  achievements: string;
  training: string;
  skills: string;
  languages: string;
  toolsPrefix: string;
  impactPrefix: string;
  pageLabel: string;
  ofLabel: string;
}

export const TAILORED_CV_LABELS: Record<'id' | 'en', CvSectionLabels> = {
  id: {
    summary: 'RINGKASAN PROFESIONAL',
    experience: 'PENGALAMAN KERJA',
    projects: 'PROYEK & INISIATIF RELEVAN',
    education: 'PENDIDIKAN',
    certifications: 'SERTIFIKASI KOMPETENSI',
    achievements: 'PENCAPAIAN & PENGHARGAAN',
    training: 'PELATIHAN & PENGEMBANGAN',
    skills: 'KEAHLIAN & BAHASA',
    languages: 'Bahasa',
    toolsPrefix: 'Perangkat',
    impactPrefix: 'Dampak',
    pageLabel: 'Halaman',
    ofLabel: 'dari',
  },
  en: {
    summary: 'PROFESSIONAL SUMMARY',
    experience: 'WORK EXPERIENCE',
    projects: 'RELEVANT PROJECTS & INITIATIVES',
    education: 'EDUCATION',
    certifications: 'CERTIFICATIONS',
    achievements: 'HONORS & ACHIEVEMENTS',
    training: 'COURSES & TRAINING',
    skills: 'SKILLS & LANGUAGES',
    languages: 'Languages',
    toolsPrefix: 'Tools',
    impactPrefix: 'Impact',
    pageLabel: 'Page',
    ofLabel: 'of',
  },
};

function sanitizePdfText(raw: string): string {
  return stripMarkdownLinks(raw)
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

function slugPart(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 36);
  return cleaned || fallback;
}

export function buildSafeTailoredCvFilename(
  draft: CoverLetterDraft,
  ext: 'pdf' | 'docx',
): string {
  const company = slugPart(draft.detectedCompany, 'Company');
  const role = slugPart(draft.detectedRole, 'Role');
  const langSuffix = draft.detectedLanguage === 'en' ? 'EN' : 'ID';
  return `CV_ATS_${company}_${role}_${langSuffix}.${ext}`;
}

export function buildTailoredCvPlainText(
  draft: CoverLetterDraft,
  cv: TailoredCvData,
  profile: SiteProfile,
): string {
  const labels = TAILORED_CV_LABELS[draft.detectedLanguage];
  const applicant = (draft.applicantName || profile.fullName).trim();
  const location = formatHeaderLocation(profile, draft.detectedLanguage);
  const contact = [location, formatHeaderContactLine(profile)].filter(Boolean).join(' | ');

  const sections: string[] = [];
  sections.push(
    [applicant.toUpperCase(), cv.targetRoleHeadline.trim(), contact].filter(Boolean).join('\n'),
  );

  if (cv.professionalSummary.trim()) {
    sections.push(`${labels.summary}\n${stripMarkdownLinks(cv.professionalSummary).trim()}`);
  }

  if (cv.experiences.length > 0) {
    const body = cv.experiences
      .map((exp) => {
        const header = [exp.title, exp.period].filter(Boolean).join(' | ');
        const meta = [exp.subtitle, exp.location].filter(Boolean).join(' | ');
        const bullets = exp.bullets
          .map((b) => `- ${stripMarkdownLinks(b).replace(/^[-•*]\s*/, '').trim()}`)
          .filter((b) => b.length > 2);
        return [header, meta, ...bullets].filter(Boolean).join('\n');
      })
      .join('\n\n');
    sections.push(`${labels.experience}\n${body}`);
  }

  if (cv.projects.length > 0) {
    const body = cv.projects
      .map((proj) => {
        const header = [proj.title, proj.period].filter(Boolean).join(' | ');
        const meta = [
          proj.organization,
          proj.category,
          proj.impactMetric ? `${labels.impactPrefix}: ${proj.impactMetric}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        const lines = [header, meta];
        if (proj.summary.trim()) lines.push(`- ${stripMarkdownLinks(proj.summary).trim()}`);
        if (proj.tools.length > 0) lines.push(`- ${labels.toolsPrefix}: ${proj.tools.join(', ')}`);
        return lines.filter(Boolean).join('\n');
      })
      .join('\n\n');
    sections.push(`${labels.projects}\n${body}`);
  }

  if (cv.educations.length > 0) {
    const body = cv.educations
      .map((edu) => {
        const header = [edu.title, edu.period].filter(Boolean).join(' | ');
        const meta = [edu.subtitle, edu.location, edu.details].filter(Boolean).join(' | ');
        return [header, meta].filter(Boolean).join('\n');
      })
      .join('\n\n');
    sections.push(`${labels.education}\n${body}`);
  }

  if (cv.certifications.length > 0) {
    const body = cv.certifications
      .map((c) => {
        const header = [c.title, c.period].filter(Boolean).join(' | ');
        const meta = [c.subtitle, c.location].filter(Boolean).join(' | ');
        return [header, meta, stripMarkdownLinks(c.details)].filter(Boolean).join('\n');
      })
      .join('\n\n');
    sections.push(`${labels.certifications}\n${body}`);
  }

  if (cv.achievements.length > 0) {
    const body = cv.achievements
      .map((a) => {
        const header = [a.title, a.period].filter(Boolean).join(' | ');
        const meta = [a.subtitle, a.location].filter(Boolean).join(' | ');
        return [header, meta, stripMarkdownLinks(a.details)].filter(Boolean).join('\n');
      })
      .join('\n\n');
    sections.push(`${labels.achievements}\n${body}`);
  }

  if (cv.trainings.length > 0) {
    const body = cv.trainings
      .map((t) => {
        const title = t.subtitle ? `${t.title} - ${t.subtitle}` : t.title;
        const header = [title, t.period].filter(Boolean).join(' | ');
        return [header, stripMarkdownLinks(t.details)].filter(Boolean).join('\n');
      })
      .join('\n\n');
    sections.push(`${labels.training}\n${body}`);
  }

  const skillLines = cv.skillGroups
    .filter((sg) => sg.category && sg.items.length > 0)
    .map((sg) => `${sg.category}: ${sg.items.join(', ')}`);
  if (cv.languagesText.trim()) {
    skillLines.push(`${labels.languages}: ${cv.languagesText.trim()}`);
  }
  if (skillLines.length > 0) {
    sections.push(`${labels.skills}\n${skillLines.join('\n')}`);
  }

  return sections.join('\n\n');
}

export function exportTailoredCvPdf(
  draft: CoverLetterDraft,
  cv: TailoredCvData,
  profile: SiteProfile,
): string {
  const labels = TAILORED_CV_LABELS[draft.detectedLanguage];
  const applicant = (draft.applicantName || profile.fullName).trim();
  const locationText = formatHeaderLocation(profile, draft.detectedLanguage);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const marginTop = 15;
  const marginBottom = 16;
  const contentWidth = pageWidth - marginX * 2;

  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    y += 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 24, 39);
    doc.text(title, marginX, y);
    y += 1.8;
    doc.setDrawColor(55, 65, 81);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 4.5;
  };

  const drawWrappedParagraph = (
    text: string,
    opts?: {
      x?: number;
      maxWidth?: number;
      fontSize?: number;
      fontStyle?: 'normal' | 'bold' | 'italic';
      color?: [number, number, number];
      lineHeightMm?: number;
    },
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const x = opts?.x ?? marginX;
    const maxWidth = opts?.maxWidth ?? contentWidth;
    const fontSize = opts?.fontSize ?? 9.5;
    const fontStyle = opts?.fontStyle ?? 'normal';
    const [r, g, b] = opts?.color ?? [31, 41, 55];
    const lineHeight = opts?.lineHeightMm ?? fontSize * 0.44;

    doc.setFont('helvetica', fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(r, g, b);

    const lines = doc.splitTextToSize(clean, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight + 1);
      doc.text(line, x, y);
      y += lineHeight;
    }
  };

  const drawBulletLine = (bulletText: string) => {
    const clean = sanitizePdfText(bulletText.replace(/^[-•*]\s*/, ''));
    if (!clean) return;
    const bulletX = marginX + 2;
    const textX = marginX + 6;
    const maxW = contentWidth - 6;
    const fontSize = 9.3;
    const lineHeight = 4.15;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(31, 41, 55);

    const lines = doc.splitTextToSize(clean, maxW) as string[];
    lines.forEach((line, idx) => {
      ensureSpace(lineHeight + 1);
      if (idx === 0) {
        doc.text('-', bulletX, y);
      }
      doc.text(line, textX, y);
      y += lineHeight;
    });
  };

  const drawTitlePeriodRow = (leftText: string, rightText: string, fontSize = 10) => {
    const cleanLeft = sanitizePdfText(leftText);
    const cleanRight = sanitizePdfText(rightText);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const rightWidth = cleanRight ? doc.getTextWidth(cleanRight) + 4 : 0;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fontSize);
    const maxLeftWidth = Math.max(60, contentWidth - rightWidth);
    const leftLines = doc.splitTextToSize(cleanLeft, maxLeftWidth) as string[];
    const lineHeight = fontSize * 0.44;

    ensureSpace(leftLines.length * lineHeight + 4);
    doc.setTextColor(17, 24, 39);
    leftLines.forEach((line, idx) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(fontSize);
      doc.text(line, marginX, y);
      if (idx === 0 && cleanRight) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(75, 85, 99);
        doc.text(cleanRight, pageWidth - marginX, y, { align: 'right' });
        doc.setTextColor(17, 24, 39);
      }
      y += lineHeight;
    });
  };

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(17, 24, 39);
  doc.text(sanitizePdfText(applicant).toUpperCase(), marginX, y);
  y += 6.2;

  if (cv.targetRoleHeadline.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(55, 65, 81);
    const headlineLines = doc.splitTextToSize(
      sanitizePdfText(cv.targetRoleHeadline),
      contentWidth,
    ) as string[];
    headlineLines.forEach((line) => {
      doc.text(line, marginX, y);
      y += 4.6;
    });
    y += 0.4;
  }

  const contactSegments = buildContactHeaderSegments(profile, { locationText });
  if (contactSegments.length > 0) {
    drawPdfContactSegments(doc, contactSegments, {
      x: marginX,
      maxWidth: contentWidth,
      font: 'helvetica',
      fontSize: 9,
      color: [75, 85, 99],
      separator: '  |  ',
      lineHeightMm: 4.1,
      getY: () => y,
      advanceY: (delta) => {
        y += delta;
      },
      ensureSpace,
      sanitize: sanitizePdfText,
    });
  }

  y += 1;
  doc.setDrawColor(17, 24, 39);
  doc.setLineWidth(0.5);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 3;

  if (cv.professionalSummary.trim()) {
    drawSectionHeading(labels.summary);
    drawWrappedParagraph(cv.professionalSummary, {
      fontSize: 9.4,
      color: [31, 41, 55],
      lineHeightMm: 4.25,
    });
    y += 1.2;
  }

  if (cv.experiences.length > 0) {
    drawSectionHeading(labels.experience);
    cv.experiences.forEach((exp, idx) => {
      if (idx > 0) y += 2.4;
      drawTitlePeriodRow(exp.title, exp.period, 10.1);
      const meta = [exp.subtitle, exp.location]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        drawWrappedParagraph(meta, {
          fontSize: 9.1,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 4.0,
        });
      }
      y += 0.7;
      exp.bullets.forEach((b) => drawBulletLine(b));
    });
    y += 1;
  }

  if (cv.projects.length > 0) {
    drawSectionHeading(labels.projects);
    cv.projects.forEach((proj, idx) => {
      if (idx > 0) y += 2.1;
      drawTitlePeriodRow(proj.title, proj.period, 9.7);
      const subParts = [
        proj.organization,
        proj.category,
        proj.impactMetric ? `${labels.impactPrefix}: ${proj.impactMetric}` : '',
      ]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean);
      if (subParts.length > 0) {
        drawWrappedParagraph(subParts.join('  |  '), {
          fontSize: 8.8,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 3.9,
        });
      }
      if (proj.summary.trim()) drawBulletLine(proj.summary);
      if (proj.tools.length > 0) {
        drawBulletLine(`${labels.toolsPrefix}: ${proj.tools.join(', ')}`);
      }
    });
    y += 1;
  }

  if (cv.educations.length > 0) {
    drawSectionHeading(labels.education);
    cv.educations.forEach((edu, idx) => {
      if (idx > 0) y += 1.8;
      drawTitlePeriodRow(edu.title, edu.period, 9.9);
      const subParts = [edu.subtitle, edu.location, edu.details.replace(/\n/g, ' | ')]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean);
      if (subParts.length > 0) {
        drawWrappedParagraph(subParts.join('  |  '), {
          fontSize: 9.1,
          color: [55, 65, 81],
          lineHeightMm: 4.0,
        });
      }
    });
    y += 1;
  }

  if (cv.certifications.length > 0) {
    drawSectionHeading(labels.certifications);
    cv.certifications.forEach((cert, idx) => {
      if (idx > 0) y += 1.6;
      drawTitlePeriodRow(cert.title, cert.period, 9.7);
      const meta = [cert.subtitle, cert.location]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        drawWrappedParagraph(meta, {
          fontSize: 8.9,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 3.9,
        });
      }
      if (cert.details.trim()) {
        drawWrappedParagraph(cert.details, {
          fontSize: 8.9,
          color: [55, 65, 81],
          lineHeightMm: 3.9,
        });
      }
    });
    y += 1;
  }

  if (cv.achievements.length > 0) {
    drawSectionHeading(labels.achievements);
    cv.achievements.forEach((ach, idx) => {
      if (idx > 0) y += 1.6;
      drawTitlePeriodRow(ach.title, ach.period, 9.7);
      const meta = [ach.subtitle, ach.location]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        drawWrappedParagraph(meta, {
          fontSize: 8.9,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 3.9,
        });
      }
      if (ach.details.trim()) {
        drawWrappedParagraph(ach.details, {
          fontSize: 8.9,
          color: [55, 65, 81],
          lineHeightMm: 3.9,
        });
      }
    });
    y += 1;
  }

  if (cv.trainings.length > 0) {
    drawSectionHeading(labels.training);
    cv.trainings.forEach((trn, idx) => {
      if (idx > 0) y += 1.4;
      const heading = trn.subtitle ? `${trn.title} - ${trn.subtitle}` : trn.title;
      drawTitlePeriodRow(heading, trn.period, 9.3);
      if (trn.details.trim()) {
        drawWrappedParagraph(trn.details, {
          fontSize: 8.7,
          color: [75, 85, 99],
          lineHeightMm: 3.85,
        });
      }
    });
    y += 1;
  }

  if (cv.skillGroups.length > 0 || cv.languagesText.trim()) {
    drawSectionHeading(labels.skills);
    cv.skillGroups.forEach((sg) => {
      const itemsLine = sg.items.map(sanitizePdfText).filter(Boolean).join(', ');
      if (!itemsLine) return;
      drawWrappedParagraph(`${sanitizePdfText(sg.category)}: ${itemsLine}`, {
        fontSize: 9.1,
        color: [31, 41, 55],
        lineHeightMm: 4.15,
      });
      y += 0.5;
    });
    if (cv.languagesText.trim()) {
      drawWrappedParagraph(`${labels.languages}: ${sanitizePdfText(cv.languagesText)}`, {
        fontSize: 9.1,
        color: [31, 41, 55],
        lineHeightMm: 4.15,
      });
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `${sanitizePdfText(applicant)}  |  ${labels.pageLabel} ${i} ${labels.ofLabel} ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' },
    );
  }

  doc.setProperties({
    title: sanitizePdfText(`CV ATS - ${applicant} (${draft.detectedRole})`),
    subject: sanitizePdfText(`${draft.detectedRole} - ${draft.detectedCompany}`),
    author: sanitizePdfText(applicant),
    keywords: cv.atsKeywords.map(sanitizePdfText).join(', '),
    creator: 'Synced ATS CV Generator',
  });

  const filename = buildSafeTailoredCvFilename(draft, 'pdf');
  doc.save(filename);
  return filename;
}

export async function exportTailoredCvDocx(
  draft: CoverLetterDraft,
  cv: TailoredCvData,
  profile: SiteProfile,
): Promise<string> {
  const labels = TAILORED_CV_LABELS[draft.detectedLanguage];
  const applicant = (draft.applicantName || profile.fullName).trim();
  const locationText = formatHeaderLocation(profile, draft.detectedLanguage);
  const contactSegments = buildContactHeaderSegments(profile, { locationText });

  const font = 'Calibri';
  const dark = '111827';
  const body = '1F2937';
  const muted = '4B5563';
  const rightTabPos = 10180; // ~179mm inside 15.5mm margins on A4

  const children: Paragraph[] = [];

  const pushSectionHeading = (title: string) => {
    children.push(
      new Paragraph({
        spacing: { before: 180, after: 70 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: '374151', space: 2 },
        },
        children: [
          new TextRun({
            text: title,
            bold: true,
            size: 21, // 10.5pt
            color: dark,
            font,
          }),
        ],
      }),
    );
  };

  const pushTitlePeriodRow = (left: string, right: string, size = 20) => {
    const runs: TextRun[] = [
      new TextRun({ text: stripMarkdownLinks(left), bold: true, size, color: dark, font }),
    ];
    if (right.trim()) {
      runs.push(
        new TextRun({ text: `\t${right.trim()}`, size: 18, color: muted, font }),
      );
    }
    children.push(
      new Paragraph({
        spacing: { before: 70, after: 15 },
        tabStops: [{ type: TabStopType.RIGHT, position: rightTabPos }],
        children: runs,
      }),
    );
  };

  const pushBullet = (text: string) => {
    const clean = stripMarkdownLinks(text).replace(/^[-•*]\s*/, '').trim();
    if (!clean) return;
    children.push(
      new Paragraph({
        indent: { left: 320, hanging: 180 },
        spacing: { line: 245, after: 28 },
        children: [
          new TextRun({ text: '•\t', size: 19, color: body, font }),
          new TextRun({ text: clean, size: 19, color: body, font }),
        ],
      }),
    );
  };

  // Header
  children.push(
    new Paragraph({
      spacing: { after: 30 },
      children: [
        new TextRun({
          text: applicant.toUpperCase(),
          bold: true,
          size: 34, // 17pt
          color: dark,
          font,
        }),
      ],
    }),
  );

  if (cv.targetRoleHeadline.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: cv.targetRoleHeadline.trim(),
            size: 21,
            color: muted,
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
          new TextRun({ text: '  |  ', size: 18, color: muted, font }),
        );
      }
      if (seg.href) {
        contactRuns.push(
          new ExternalHyperlink({
            link: seg.href,
            children: [
              new TextRun({ text: seg.text, size: 18, color: muted, font }),
            ],
          }),
        );
      } else {
        contactRuns.push(new TextRun({ text: seg.text, size: 18, color: muted, font }));
      }
    });
    children.push(
      new Paragraph({
        spacing: { after: 90 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 12, color: dark, space: 4 },
        },
        children: contactRuns,
      }),
    );
  }

  if (cv.professionalSummary.trim()) {
    pushSectionHeading(labels.summary);
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { line: 250, after: 40 },
        children: [
          new TextRun({
            text: stripMarkdownLinks(cv.professionalSummary).trim(),
            size: 19,
            color: body,
            font,
          }),
        ],
      }),
    );
  }

  if (cv.experiences.length > 0) {
    pushSectionHeading(labels.experience);
    cv.experiences.forEach((exp) => {
      pushTitlePeriodRow(exp.title, exp.period, 20);
      const meta = [exp.subtitle, exp.location].filter(Boolean).join('  |  ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 30 },
            children: [
              new TextRun({ text: meta, italics: true, size: 18, color: muted, font }),
            ],
          }),
        );
      }
      exp.bullets.forEach((b) => pushBullet(b));
    });
  }

  if (cv.projects.length > 0) {
    pushSectionHeading(labels.projects);
    cv.projects.forEach((proj) => {
      pushTitlePeriodRow(proj.title, proj.period, 19);
      const meta = [
        proj.organization,
        proj.category,
        proj.impactMetric ? `${labels.impactPrefix}: ${proj.impactMetric}` : '',
      ]
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 25 },
            children: [
              new TextRun({ text: meta, italics: true, size: 18, color: muted, font }),
            ],
          }),
        );
      }
      if (proj.summary.trim()) pushBullet(proj.summary);
      if (proj.tools.length > 0) {
        pushBullet(`${labels.toolsPrefix}: ${proj.tools.join(', ')}`);
      }
    });
  }

  if (cv.educations.length > 0) {
    pushSectionHeading(labels.education);
    cv.educations.forEach((edu) => {
      pushTitlePeriodRow(edu.title, edu.period, 20);
      const meta = [edu.subtitle, edu.location, edu.details].filter(Boolean).join('  |  ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 40 },
            children: [new TextRun({ text: meta, size: 18, color: body, font })],
          }),
        );
      }
    });
  }

  if (cv.certifications.length > 0) {
    pushSectionHeading(labels.certifications);
    cv.certifications.forEach((cert) => {
      pushTitlePeriodRow(cert.title, cert.period, 19);
      const meta = [cert.subtitle, cert.location].filter(Boolean).join('  |  ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 15 },
            children: [new TextRun({ text: meta, italics: true, size: 18, color: muted, font })],
          }),
        );
      }
      if (cert.details.trim()) {
        children.push(
          new Paragraph({
            spacing: { after: 35 },
            children: [
              new TextRun({
                text: stripMarkdownLinks(cert.details).trim(),
                size: 18,
                color: body,
                font,
              }),
            ],
          }),
        );
      }
    });
  }

  if (cv.achievements.length > 0) {
    pushSectionHeading(labels.achievements);
    cv.achievements.forEach((ach) => {
      pushTitlePeriodRow(ach.title, ach.period, 19);
      const meta = [ach.subtitle, ach.location].filter(Boolean).join('  |  ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 15 },
            children: [new TextRun({ text: meta, italics: true, size: 18, color: muted, font })],
          }),
        );
      }
      if (ach.details.trim()) {
        children.push(
          new Paragraph({
            spacing: { after: 35 },
            children: [
              new TextRun({
                text: stripMarkdownLinks(ach.details).trim(),
                size: 18,
                color: body,
                font,
              }),
            ],
          }),
        );
      }
    });
  }

  if (cv.trainings.length > 0) {
    pushSectionHeading(labels.training);
    cv.trainings.forEach((trn) => {
      const heading = trn.subtitle ? `${trn.title} - ${trn.subtitle}` : trn.title;
      pushTitlePeriodRow(heading, trn.period, 19);
      if (trn.details.trim()) {
        children.push(
          new Paragraph({
            spacing: { after: 30 },
            children: [
              new TextRun({
                text: stripMarkdownLinks(trn.details).trim(),
                size: 18,
                color: muted,
                font,
              }),
            ],
          }),
        );
      }
    });
  }

  if (cv.skillGroups.length > 0 || cv.languagesText.trim()) {
    pushSectionHeading(labels.skills);
    cv.skillGroups.forEach((sg) => {
      if (!sg.category || sg.items.length === 0) return;
      children.push(
        new Paragraph({
          spacing: { line: 245, after: 30 },
          children: [
            new TextRun({ text: `${sg.category}: `, bold: true, size: 18, color: dark, font }),
            new TextRun({ text: sg.items.join(', '), size: 18, color: body, font }),
          ],
        }),
      );
    });
    if (cv.languagesText.trim()) {
      children.push(
        new Paragraph({
          spacing: { line: 245, after: 20 },
          children: [
            new TextRun({ text: `${labels.languages}: `, bold: true, size: 18, color: dark, font }),
            new TextRun({ text: cv.languagesText.trim(), size: 18, color: body, font }),
          ],
        }),
      );
    }
  }

  const doc = new Document({
    creator: applicant,
    title: `CV ATS - ${applicant} (${draft.detectedRole})`,
    description: `${draft.detectedRole} - ${draft.detectedCompany}`,
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 850, right: 860, bottom: 850, left: 860 }, // ~15mm margins
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const filename = buildSafeTailoredCvFilename(draft, 'docx');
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
