export const PORTFOLIO_CATEGORIES = [
  'Operations Research',
  'Data Analytics',
  'Safety & Automation',
  'Engineering & CAD',
  'Achievement',
  'Visual & Media',
] as const;

export type PortfolioCategory = (typeof PORTFOLIO_CATEGORIES)[number];

export const SECTION_TYPES = [
  'experience',
  'education',
  'certification',
  'training',
  'achievement',
  'skill',
] as const;

export type SectionType = (typeof SECTION_TYPES)[number];

/**
 * Synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const SCHEMA_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  portfolio: {
    titleMin: 2,
    titleMax: 140,
    periodMin: 2,
    periodMax: 60,
    organizationMax: 140,
    summaryMin: 5,
    summaryMax: 400,
    descriptionMin: 5,
    descriptionMax: 5000,
    impactMetricMax: 100,
    toolsMin: 1,
    toolsMax: 12,
    toolItemMax: 50,
    urlMax: 1200,
    galleryMax: 8,
    sortOrderMin: 0,
    sortOrderMax: 9999,
  },
  section: {
    titleMin: 2,
    titleMax: 160,
    subtitleMax: 200,
    periodMin: 1,
    periodMax: 80,
    locationMax: 120,
    detailsMax: 3000,
    urlMax: 1200,
    sortOrderMin: 0,
    sortOrderMax: 9999,
  },
  siteProfile: {
    brandNameMax: 60,
    fullNameMin: 2,
    fullNameMax: 120,
    roleTitleMin: 2,
    roleTitleMax: 140,
    headlineMin: 5,
    headlineMax: 220,
    summaryMin: 10,
    summaryMax: 1500,
    locationMax: 120,
    publicEmailMax: 140,
    phoneDisplayMax: 40,
    linkedinUrlMax: 300,
    portfolioUrlMax: 300,
    avatarUrlMax: 350000,
    cvUrlMax: 1200,
    heroOrgMax: 140,
    heroFieldMax: 100,
    heroBadgeMax: 60,
    heroStatementEyebrowMax: 140,
    heroStatementTextMax: 60,
    heroStatementCaptionMax: 180,
    kpiMaxCount: 6,
    kpiValueMax: 60,
    kpiLabelMax: 160,
    marqueeMaxCount: 12,
    marqueeItemMax: 100,
    headingMax: 180,
    subtitleMax: 500,
    languagesMax: 240,
  },
} as const;

export interface PortfolioItem {
  id: string;
  title: string;
  category: PortfolioCategory;
  period: string;
  organization: string;
  summary: string;
  description: string;
  impactMetric: string;
  tools: string[];
  coverImageUrl: string;
  videoUrl: string;
  galleryUrls: string[];
  featured: boolean;
  published: boolean;
  sortOrder: number;
  authorId: string;
  visualKey?: string;
}

export type PortfolioItemInput = Omit<PortfolioItem, 'id' | 'authorId' | 'visualKey'>;

export interface ProfileSection {
  id: string;
  sectionType: SectionType;
  title: string;
  subtitle: string;
  period: string;
  location: string;
  details: string;
  mediaUrl: string;
  published: boolean;
  sortOrder: number;
  authorId: string;
}

export type ProfileSectionInput = Omit<ProfileSection, 'id' | 'authorId'>;

export interface KpiMetric {
  value: string;
  label: string;
}

export interface SiteProfile {
  brandName: string;
  fullName: string;
  roleTitle: string;
  headline: string;
  summary: string;
  location: string;
  publicEmail: string;
  phoneDisplay: string;
  linkedinUrl: string;
  portfolioUrl: string;
  avatarUrl: string;
  cvUrl: string;
  heroOrgLabel: string;
  heroFocusValue: string;
  heroEducationValue: string;
  heroCertValue: string;
  heroStackValue: string;
  heroBadgeValue: string;
  heroStatementEyebrow: string;
  heroStatementText: string;
  heroStatementCaption: string;
  kpis: KpiMetric[];
  marqueeItems: string[];
  portfolioHeading: string;
  portfolioSubtitle: string;
  skillsSubtitle: string;
  languagesText: string;
  contactHeading: string;
  contactDescription: string;
}

export function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function validatePortfolioItemInput(input: PortfolioItemInput): string | null {
  const title = input.title.trim();
  if (title.length < SCHEMA_LIMITS.portfolio.titleMin || title.length > SCHEMA_LIMITS.portfolio.titleMax) {
    return `Judul harus antara ${SCHEMA_LIMITS.portfolio.titleMin} hingga ${SCHEMA_LIMITS.portfolio.titleMax} karakter.`;
  }
  const period = input.period.trim();
  if (period.length < SCHEMA_LIMITS.portfolio.periodMin || period.length > SCHEMA_LIMITS.portfolio.periodMax) {
    return `Periode harus antara ${SCHEMA_LIMITS.portfolio.periodMin} hingga ${SCHEMA_LIMITS.portfolio.periodMax} karakter.`;
  }
  const summary = input.summary.trim();
  if (summary.length < SCHEMA_LIMITS.portfolio.summaryMin || summary.length > SCHEMA_LIMITS.portfolio.summaryMax) {
    return `Ringkasan harus antara ${SCHEMA_LIMITS.portfolio.summaryMin} hingga ${SCHEMA_LIMITS.portfolio.summaryMax} karakter.`;
  }
  const description = input.description.trim();
  if (description.length < SCHEMA_LIMITS.portfolio.descriptionMin || description.length > SCHEMA_LIMITS.portfolio.descriptionMax) {
    return `Deskripsi lengkap harus antara ${SCHEMA_LIMITS.portfolio.descriptionMin} hingga ${SCHEMA_LIMITS.portfolio.descriptionMax} karakter.`;
  }
  if (input.tools.length < SCHEMA_LIMITS.portfolio.toolsMin || input.tools.length > SCHEMA_LIMITS.portfolio.toolsMax) {
    return `Minimal 1 dan maksimal ${SCHEMA_LIMITS.portfolio.toolsMax} tools/teknologi.`;
  }
  if (input.coverImageUrl.length > SCHEMA_LIMITS.portfolio.urlMax) {
    return `URL foto sampul maksimal ${SCHEMA_LIMITS.portfolio.urlMax} karakter.`;
  }
  if (input.videoUrl.length > SCHEMA_LIMITS.portfolio.urlMax) {
    return `URL video maksimal ${SCHEMA_LIMITS.portfolio.urlMax} karakter.`;
  }
  if (input.galleryUrls.length > SCHEMA_LIMITS.portfolio.galleryMax) {
    return `Galeri maksimal ${SCHEMA_LIMITS.portfolio.galleryMax} lampiran.`;
  }
  return null;
}

export function validateProfileSectionInput(input: ProfileSectionInput): string | null {
  const title = input.title.trim();
  if (title.length < SCHEMA_LIMITS.section.titleMin || title.length > SCHEMA_LIMITS.section.titleMax) {
    return `Judul entri harus antara ${SCHEMA_LIMITS.section.titleMin} hingga ${SCHEMA_LIMITS.section.titleMax} karakter.`;
  }
  const period = input.period.trim();
  if (period.length < SCHEMA_LIMITS.section.periodMin || period.length > SCHEMA_LIMITS.section.periodMax) {
    return `Periode/label harus antara ${SCHEMA_LIMITS.section.periodMin} hingga ${SCHEMA_LIMITS.section.periodMax} karakter.`;
  }
  if (input.mediaUrl.length > SCHEMA_LIMITS.section.urlMax) {
    return `URL lampiran maksimal ${SCHEMA_LIMITS.section.urlMax} karakter.`;
  }
  return null;
}

export function validateSiteProfileInput(input: SiteProfile): string | null {
  const fullName = input.fullName.trim();
  if (fullName.length < SCHEMA_LIMITS.siteProfile.fullNameMin || fullName.length > SCHEMA_LIMITS.siteProfile.fullNameMax) {
    return `Nama lengkap harus antara ${SCHEMA_LIMITS.siteProfile.fullNameMin} hingga ${SCHEMA_LIMITS.siteProfile.fullNameMax} karakter.`;
  }
  const headline = input.headline.trim();
  if (headline.length < SCHEMA_LIMITS.siteProfile.headlineMin || headline.length > SCHEMA_LIMITS.siteProfile.headlineMax) {
    return `Headline harus antara ${SCHEMA_LIMITS.siteProfile.headlineMin} hingga ${SCHEMA_LIMITS.siteProfile.headlineMax} karakter.`;
  }
  const summary = input.summary.trim();
  if (summary.length < SCHEMA_LIMITS.siteProfile.summaryMin || summary.length > SCHEMA_LIMITS.siteProfile.summaryMax) {
    return `Ringkasan profil harus antara ${SCHEMA_LIMITS.siteProfile.summaryMin} hingga ${SCHEMA_LIMITS.siteProfile.summaryMax} karakter.`;
  }
  if (input.kpis.length > SCHEMA_LIMITS.siteProfile.kpiMaxCount) {
    return `Maksimal ${SCHEMA_LIMITS.siteProfile.kpiMaxCount} kartu KPI.`;
  }
  if (input.marqueeItems.length > SCHEMA_LIMITS.siteProfile.marqueeMaxCount) {
    return `Maksimal ${SCHEMA_LIMITS.siteProfile.marqueeMaxCount} teks berjalan.`;
  }
  if (input.avatarUrl.length > SCHEMA_LIMITS.siteProfile.avatarUrlMax) {
    return `Ukuran foto profil terlalu besar (maksimal ${SCHEMA_LIMITS.siteProfile.avatarUrlMax} karakter).`;
  }
  return null;
}
