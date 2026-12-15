import { jsPDF } from 'jspdf';
import { UI_TEXT, type Language } from '../i18n/translations';
import type { PortfolioItem, ProfileSection, SiteProfile } from '../types/portfolio';
import {
  buildContactHeaderSegments,
  drawPdfContactSegments,
} from './coverLetterExporter';

export interface AtsCvPayload {
  profile: SiteProfile;
  items: PortfolioItem[];
  sections: ProfileSection[];
  lang: Language;
}

const LABELS: Record<
  Language,
  {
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
> = {
  id: {
    summary: 'RINGKASAN PROFESIONAL',
    experience: 'PENGALAMAN KERJA',
    projects: 'PROYEK & INISIATIF TERPILIH',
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
    projects: 'SELECTED PROJECTS & INITIATIVES',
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

/**
 * Normalizes characters so standard Type-1 Helvetica in PDF stays 100% parseable by ATS.
 */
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

function buildSafeFilename(fullName: string, lang: Language): string {
  const cleanName = fullName
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '_') || 'Portfolio';
  const suffix = lang === 'en' ? 'EN' : 'ID';
  return `CV_ATS_${cleanName}_${suffix}.pdf`;
}

export function generateAtsCvPdf({
  profile,
  items,
  sections,
  lang,
}: AtsCvPayload): string {
  const labels = LABELS[lang];
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 16;
  const marginTop = 15;
  const marginBottom = 16;
  const contentWidth = pageWidth - marginX * 2; // 178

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
    const lineHeight = 4.2;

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

  const drawTitlePeriodRow = (
    leftText: string,
    rightText: string,
    fontSize = 10,
  ) => {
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

  // ==================== HEADER (SINGLE COLUMN ATS) ====================
  const cleanName = sanitizePdfText(profile.fullName).toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(17, 24, 39);
  doc.text(cleanName, marginX, y);
  y += 6.2;

  if (profile.roleTitle.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(55, 65, 81);
    doc.text(sanitizePdfText(profile.roleTitle), marginX, y);
    y += 5;
  }

  const contactSegments = buildContactHeaderSegments(profile, {
    locationText: profile.location,
  });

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

  // ==================== SUMMARY ====================
  if (profile.summary.trim()) {
    drawSectionHeading(labels.summary);
    drawWrappedParagraph(profile.summary, {
      fontSize: 9.5,
      color: [31, 41, 55],
      lineHeightMm: 4.3,
    });
    y += 1.5;
  }

  // Filter published entries safely
  const publishedSections = sections.filter((s) => s.published !== false);
  const experiences = publishedSections.filter((s) => s.sectionType === 'experience');
  const educations = publishedSections.filter((s) => s.sectionType === 'education');
  const certifications = publishedSections.filter((s) => s.sectionType === 'certification');
  const achievements = publishedSections.filter((s) => s.sectionType === 'achievement');
  const trainings = publishedSections.filter((s) => s.sectionType === 'training');
  const skills = publishedSections.filter((s) => s.sectionType === 'skill');
  const publishedProjects = items.filter((p) => p.published !== false);

  // ==================== WORK EXPERIENCE ====================
  if (experiences.length > 0) {
    drawSectionHeading(labels.experience);
    experiences.forEach((exp, idx) => {
      if (idx > 0) y += 2.5;
      drawTitlePeriodRow(exp.title, exp.period, 10.2);

      const meta = [exp.subtitle, exp.location]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        drawWrappedParagraph(meta, {
          fontSize: 9.2,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 4.1,
        });
      }
      y += 0.8;

      const bullets = exp.details
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      bullets.forEach((b) => drawBulletLine(b));
    });
    y += 1;
  }

  // ==================== SELECTED PROJECTS ====================
  if (publishedProjects.length > 0) {
    drawSectionHeading(labels.projects);
    publishedProjects.forEach((proj, idx) => {
      if (idx > 0) y += 2.2;
      drawTitlePeriodRow(proj.title, proj.period, 9.8);

      const subParts = [
        proj.organization,
        UI_TEXT[lang].portfolio.categories[proj.category] ?? proj.category,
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

      if (proj.summary.trim()) {
        drawBulletLine(proj.summary);
      }

      if (proj.tools.length > 0) {
        drawBulletLine(`${labels.toolsPrefix}: ${proj.tools.join(', ')}`);
      }
    });
    y += 1;
  }

  // ==================== EDUCATION ====================
  if (educations.length > 0) {
    drawSectionHeading(labels.education);
    educations.forEach((edu, idx) => {
      if (idx > 0) y += 2;
      drawTitlePeriodRow(edu.title, edu.period, 10);
      const subParts = [edu.subtitle, edu.location, edu.details.replace(/\n/g, ' | ')]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean);
      if (subParts.length > 0) {
        drawWrappedParagraph(subParts.join('  |  '), {
          fontSize: 9.2,
          color: [55, 65, 81],
          lineHeightMm: 4.1,
        });
      }
    });
    y += 1;
  }

  // ==================== CERTIFICATIONS ====================
  if (certifications.length > 0) {
    drawSectionHeading(labels.certifications);
    certifications.forEach((cert, idx) => {
      if (idx > 0) y += 1.8;
      drawTitlePeriodRow(cert.title, cert.period, 9.8);
      const meta = [cert.subtitle, cert.location]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        drawWrappedParagraph(meta, {
          fontSize: 9,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 4,
        });
      }
      if (cert.details.trim()) {
        drawWrappedParagraph(cert.details, {
          fontSize: 9,
          color: [55, 65, 81],
          lineHeightMm: 4,
        });
      }
    });
    y += 1;
  }

  // ==================== ACHIEVEMENTS ====================
  if (achievements.length > 0) {
    drawSectionHeading(labels.achievements);
    achievements.forEach((ach, idx) => {
      if (idx > 0) y += 1.8;
      drawTitlePeriodRow(ach.title, ach.period, 9.8);
      const meta = [ach.subtitle, ach.location]
        .map((v) => sanitizePdfText(v))
        .filter(Boolean)
        .join('  |  ');
      if (meta) {
        drawWrappedParagraph(meta, {
          fontSize: 9,
          fontStyle: 'italic',
          color: [75, 85, 99],
          lineHeightMm: 4,
        });
      }
      if (ach.details.trim()) {
        drawWrappedParagraph(ach.details, {
          fontSize: 9,
          color: [55, 65, 81],
          lineHeightMm: 4,
        });
      }
    });
    y += 1;
  }

  // ==================== COURSES & TRAINING ====================
  if (trainings.length > 0) {
    drawSectionHeading(labels.training);
    trainings.forEach((trn, idx) => {
      if (idx > 0) y += 1.4;
      const heading = trn.subtitle
        ? `${trn.title} - ${trn.subtitle}`
        : trn.title;
      drawTitlePeriodRow(heading, trn.period, 9.4);
      if (trn.details.trim()) {
        drawWrappedParagraph(trn.details, {
          fontSize: 8.8,
          color: [75, 85, 99],
          lineHeightMm: 3.9,
        });
      }
    });
    y += 1;
  }

  // ==================== SKILLS & LANGUAGES ====================
  if (skills.length > 0 || profile.languagesText.trim()) {
    drawSectionHeading(labels.skills);
    skills.forEach((sg) => {
      const itemsLine = sg.details
        .split(/\n|,|·/)
        .map((s) => sanitizePdfText(s))
        .filter(Boolean)
        .join(', ');
      if (!itemsLine) return;
      const lineText = `${sanitizePdfText(sg.title)}: ${itemsLine}`;
      drawWrappedParagraph(lineText, {
        fontSize: 9.2,
        color: [31, 41, 55],
        lineHeightMm: 4.2,
      });
      y += 0.6;
    });

    if (profile.languagesText.trim()) {
      drawWrappedParagraph(
        `${labels.languages}: ${sanitizePdfText(profile.languagesText)}`,
        {
          fontSize: 9.2,
          color: [31, 41, 55],
          lineHeightMm: 4.2,
        },
      );
    }
  }

  // ==================== PAGE NUMBERS FOOTER ====================
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(107, 114, 128);
    doc.text(
      `${sanitizePdfText(profile.fullName)}  |  ${labels.pageLabel} ${i} ${labels.ofLabel} ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' },
    );
  }

  // Set PDF metadata for ATS & document readers
  doc.setProperties({
    title: `CV ATS - ${sanitizePdfText(profile.fullName)}`,
    subject: sanitizePdfText(profile.roleTitle),
    author: sanitizePdfText(profile.fullName),
    keywords: profile.marqueeItems.map(sanitizePdfText).join(', '),
    creator: 'Portfolio ATS CV Generator',
  });

  const filename = buildSafeFilename(profile.fullName, lang);
  doc.save(filename);
  return filename;
}
