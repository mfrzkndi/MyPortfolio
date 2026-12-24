import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_PORTFOLIO_ITEMS,
  DEFAULT_PROFILE_SECTIONS,
  DEFAULT_SITE_PROFILE,
} from '../data/defaultPortfolio';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type KpiMetric,
  type PortfolioCategory,
  type PortfolioItem,
  type PortfolioItemInput,
  type ProfileSection,
  type ProfileSectionInput,
  type SectionType,
  type SiteProfile,
  sanitizeString,
} from '../types/portfolio';

const PORTFOLIO_COL = 'portfolioItems';
const SECTIONS_COL = 'profileSections';
const SITE_PROFILE_COL = 'siteProfile';

function mapPortfolioDoc(id: string, data: Record<string, unknown>): PortfolioItem {
  return {
    id,
    title: String(data.title ?? ''),
    category: (data.category as PortfolioCategory) ?? 'Operations Research',
    period: String(data.period ?? ''),
    organization: String(data.organization ?? ''),
    summary: String(data.summary ?? ''),
    description: String(data.description ?? ''),
    impactMetric: String(data.impactMetric ?? ''),
    tools: Array.isArray(data.tools) ? data.tools.map(String) : ['Analytics'],
    coverImageUrl: String(data.coverImageUrl ?? ''),
    videoUrl: String(data.videoUrl ?? ''),
    galleryUrls: Array.isArray(data.galleryUrls)
      ? data.galleryUrls.map(String)
      : [],
    featured: Boolean(data.featured),
    published: Boolean(data.published),
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
    authorId: String(data.authorId ?? ''),
  };
}

function mapSectionDoc(id: string, data: Record<string, unknown>): ProfileSection {
  return {
    id,
    sectionType: (data.sectionType as SectionType) ?? 'experience',
    title: String(data.title ?? ''),
    subtitle: String(data.subtitle ?? ''),
    period: String(data.period ?? ''),
    location: String(data.location ?? ''),
    details: String(data.details ?? ''),
    mediaUrl: String(data.mediaUrl ?? ''),
    published: Boolean(data.published),
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
    authorId: String(data.authorId ?? ''),
  };
}

export async function fetchPublicPortfolio(): Promise<PortfolioItem[]> {
  try {
    const q = query(
      collection(db, PORTFOLIO_COL),
      where('published', '==', true),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPortfolioDoc(d.id, d.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PORTFOLIO_COL);
  }
}

export async function fetchAllAdminPortfolio(): Promise<PortfolioItem[]> {
  try {
    const q = query(
      collection(db, PORTFOLIO_COL),
      orderBy('sortOrder', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapPortfolioDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PORTFOLIO_COL);
  }
}

function buildSanitizedPortfolioPayload(input: PortfolioItemInput) {
  const cleanTools = input.tools
    .map((t) => sanitizeString(t, SCHEMA_LIMITS.portfolio.toolItemMax))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.portfolio.toolsMax);

  const cleanGallery = input.galleryUrls
    .map((u) => sanitizeString(u, SCHEMA_LIMITS.portfolio.urlMax))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.portfolio.galleryMax);

  const sortOrderNum = Math.min(
    SCHEMA_LIMITS.portfolio.sortOrderMax,
    Math.max(SCHEMA_LIMITS.portfolio.sortOrderMin, Math.round(Number(input.sortOrder) || 0)),
  );

  return {
    title: sanitizeString(input.title, SCHEMA_LIMITS.portfolio.titleMax),
    category: input.category,
    period: sanitizeString(input.period, SCHEMA_LIMITS.portfolio.periodMax),
    organization: sanitizeString(input.organization, SCHEMA_LIMITS.portfolio.organizationMax),
    summary: sanitizeString(input.summary, SCHEMA_LIMITS.portfolio.summaryMax),
    description: sanitizeString(input.description, SCHEMA_LIMITS.portfolio.descriptionMax),
    impactMetric: sanitizeString(input.impactMetric, SCHEMA_LIMITS.portfolio.impactMetricMax),
    tools: cleanTools.length > 0 ? cleanTools : ['Operations Research'],
    coverImageUrl: sanitizeString(input.coverImageUrl, SCHEMA_LIMITS.portfolio.urlMax),
    videoUrl: sanitizeString(input.videoUrl, SCHEMA_LIMITS.portfolio.urlMax),
    galleryUrls: cleanGallery,
    featured: Boolean(input.featured),
    published: Boolean(input.published),
    sortOrder: sortOrderNum,
  };
}

export async function createPortfolioItem(input: PortfolioItemInput): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Autentikasi admin diperlukan.');
  const docRef = doc(collection(db, PORTFOLIO_COL));
  const payload = {
    ...buildSanitizedPortfolioPayload(input),
    authorId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(docRef, payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${PORTFOLIO_COL}/${docRef.id}`);
  }
}

export async function updatePortfolioItem(
  id: string,
  input: PortfolioItemInput,
): Promise<void> {
  const path = `${PORTFOLIO_COL}/${id}`;
  const payload = {
    ...buildSanitizedPortfolioPayload(input),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, PORTFOLIO_COL, id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePortfolioItem(id: string): Promise<void> {
  const path = `${PORTFOLIO_COL}/${id}`;
  try {
    await deleteDoc(doc(db, PORTFOLIO_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPublicSections(): Promise<ProfileSection[]> {
  try {
    const q = query(
      collection(db, SECTIONS_COL),
      where('published', '==', true),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSectionDoc(d.id, d.data()))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SECTIONS_COL);
  }
}

export async function fetchAllAdminSections(): Promise<ProfileSection[]> {
  try {
    const q = query(
      collection(db, SECTIONS_COL),
      orderBy('sortOrder', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapSectionDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SECTIONS_COL);
  }
}

function buildSanitizedSectionPayload(input: ProfileSectionInput) {
  const sortOrderNum = Math.min(
    SCHEMA_LIMITS.section.sortOrderMax,
    Math.max(SCHEMA_LIMITS.section.sortOrderMin, Math.round(Number(input.sortOrder) || 0)),
  );
  return {
    sectionType: input.sectionType,
    title: sanitizeString(input.title, SCHEMA_LIMITS.section.titleMax),
    subtitle: sanitizeString(input.subtitle, SCHEMA_LIMITS.section.subtitleMax),
    period: sanitizeString(input.period, SCHEMA_LIMITS.section.periodMax) || '-',
    location: sanitizeString(input.location, SCHEMA_LIMITS.section.locationMax),
    details: sanitizeString(input.details, SCHEMA_LIMITS.section.detailsMax),
    mediaUrl: sanitizeString(input.mediaUrl, SCHEMA_LIMITS.section.urlMax),
    published: Boolean(input.published),
    sortOrder: sortOrderNum,
  };
}

export async function createProfileSection(input: ProfileSectionInput): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Autentikasi admin diperlukan.');
  const docRef = doc(collection(db, SECTIONS_COL));
  try {
    await setDoc(docRef, {
      ...buildSanitizedSectionPayload(input),
      authorId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${SECTIONS_COL}/${docRef.id}`);
  }
}

export async function updateProfileSection(
  id: string,
  input: ProfileSectionInput,
): Promise<void> {
  const path = `${SECTIONS_COL}/${id}`;
  try {
    await updateDoc(doc(db, SECTIONS_COL, id), {
      ...buildSanitizedSectionPayload(input),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProfileSection(id: string): Promise<void> {
  const path = `${SECTIONS_COL}/${id}`;
  try {
    await deleteDoc(doc(db, SECTIONS_COL, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const MAIN_PROFILE_ID = 'main';

function parseKpis(raw: unknown): KpiMetric[] {
  if (!Array.isArray(raw)) return DEFAULT_SITE_PROFILE.kpis;
  return raw
    .map((entry) => {
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        return {
          value: String(rec.value ?? ''),
          label: String(rec.label ?? ''),
        };
      }
      return null;
    })
    .filter((item): item is KpiMetric => Boolean(item && item.value.trim()));
}

export async function fetchSiteProfile(): Promise<SiteProfile | null> {
  const path = `${SITE_PROFILE_COL}/${MAIN_PROFILE_ID}`;
  const defaults = DEFAULT_SITE_PROFILE;
  try {
    const snap = await getDoc(doc(db, SITE_PROFILE_COL, MAIN_PROFILE_ID));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      brandName: String(d.brandName ?? defaults.brandName),
      fullName: String(d.fullName ?? defaults.fullName),
      roleTitle: String(d.roleTitle ?? defaults.roleTitle),
      headline: String(d.headline ?? defaults.headline),
      summary: String(d.summary ?? defaults.summary),
      location: String(d.location ?? defaults.location),
      publicEmail: String(d.publicEmail ?? defaults.publicEmail),
      phoneDisplay: String(d.phoneDisplay ?? defaults.phoneDisplay),
      linkedinUrl: String(d.linkedinUrl ?? defaults.linkedinUrl),
      portfolioUrl: String(d.portfolioUrl ?? defaults.portfolioUrl),
      avatarUrl: String(d.avatarUrl ?? ''),
      cvUrl: String(d.cvUrl ?? defaults.cvUrl),
      heroOrgLabel: String(d.heroOrgLabel ?? defaults.heroOrgLabel),
      heroFocusValue: String(d.heroFocusValue ?? defaults.heroFocusValue),
      heroEducationValue: String(d.heroEducationValue ?? defaults.heroEducationValue),
      heroCertValue: String(d.heroCertValue ?? defaults.heroCertValue),
      heroStackValue: String(d.heroStackValue ?? defaults.heroStackValue),
      heroBadgeValue: String(d.heroBadgeValue ?? defaults.heroBadgeValue),
      heroStatementEyebrow: String(d.heroStatementEyebrow ?? defaults.heroStatementEyebrow),
      heroStatementText: String(d.heroStatementText ?? defaults.heroStatementText),
      heroStatementCaption: String(d.heroStatementCaption ?? defaults.heroStatementCaption),
      kpis: parseKpis(d.kpis),
      marqueeItems: Array.isArray(d.marqueeItems)
        ? d.marqueeItems.map(String).filter(Boolean)
        : defaults.marqueeItems,
      portfolioHeading: String(d.portfolioHeading ?? defaults.portfolioHeading),
      portfolioSubtitle: String(d.portfolioSubtitle ?? defaults.portfolioSubtitle),
      skillsSubtitle: String(d.skillsSubtitle ?? defaults.skillsSubtitle),
      languagesText: String(d.languagesText ?? defaults.languagesText),
      contactHeading: String(d.contactHeading ?? defaults.contactHeading),
      contactDescription: String(d.contactDescription ?? defaults.contactDescription),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function buildSanitizedSiteProfilePayload(input: SiteProfile) {
  const cleanKpis = input.kpis
    .map((k) => ({
      value: sanitizeString(k.value, SCHEMA_LIMITS.siteProfile.kpiValueMax),
      label: sanitizeString(k.label, SCHEMA_LIMITS.siteProfile.kpiLabelMax),
    }))
    .filter((k) => k.value.length > 0 || k.label.length > 0)
    .slice(0, SCHEMA_LIMITS.siteProfile.kpiMaxCount);

  const cleanMarquee = input.marqueeItems
    .map((m) => sanitizeString(m, SCHEMA_LIMITS.siteProfile.marqueeItemMax))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.siteProfile.marqueeMaxCount);

  return {
    brandName: sanitizeString(input.brandName, SCHEMA_LIMITS.siteProfile.brandNameMax) || DEFAULT_SITE_PROFILE.brandName,
    fullName: sanitizeString(input.fullName, SCHEMA_LIMITS.siteProfile.fullNameMax),
    roleTitle: sanitizeString(input.roleTitle, SCHEMA_LIMITS.siteProfile.roleTitleMax),
    headline: sanitizeString(input.headline, SCHEMA_LIMITS.siteProfile.headlineMax),
    summary: sanitizeString(input.summary, SCHEMA_LIMITS.siteProfile.summaryMax),
    location: sanitizeString(input.location, SCHEMA_LIMITS.siteProfile.locationMax),
    publicEmail: sanitizeString(input.publicEmail, SCHEMA_LIMITS.siteProfile.publicEmailMax),
    phoneDisplay: sanitizeString(input.phoneDisplay, SCHEMA_LIMITS.siteProfile.phoneDisplayMax),
    linkedinUrl: sanitizeString(input.linkedinUrl, SCHEMA_LIMITS.siteProfile.linkedinUrlMax),
    portfolioUrl: sanitizeString(input.portfolioUrl ?? '', SCHEMA_LIMITS.siteProfile.portfolioUrlMax),
    avatarUrl: sanitizeString(input.avatarUrl, SCHEMA_LIMITS.siteProfile.avatarUrlMax),
    cvUrl: sanitizeString(input.cvUrl, SCHEMA_LIMITS.siteProfile.cvUrlMax) || DEFAULT_SITE_PROFILE.cvUrl,
    heroOrgLabel: sanitizeString(input.heroOrgLabel, SCHEMA_LIMITS.siteProfile.heroOrgMax),
    heroFocusValue: sanitizeString(input.heroFocusValue, SCHEMA_LIMITS.siteProfile.heroFieldMax),
    heroEducationValue: sanitizeString(input.heroEducationValue, SCHEMA_LIMITS.siteProfile.heroFieldMax),
    heroCertValue: sanitizeString(input.heroCertValue, SCHEMA_LIMITS.siteProfile.heroFieldMax),
    heroStackValue: sanitizeString(input.heroStackValue, SCHEMA_LIMITS.siteProfile.heroFieldMax),
    heroBadgeValue: sanitizeString(input.heroBadgeValue, SCHEMA_LIMITS.siteProfile.heroBadgeMax),
    heroStatementEyebrow: sanitizeString(
      input.heroStatementEyebrow ?? '',
      SCHEMA_LIMITS.siteProfile.heroStatementEyebrowMax,
    ),
    heroStatementText: sanitizeString(
      input.heroStatementText ?? '',
      SCHEMA_LIMITS.siteProfile.heroStatementTextMax,
    ),
    heroStatementCaption: sanitizeString(
      input.heroStatementCaption ?? '',
      SCHEMA_LIMITS.siteProfile.heroStatementCaptionMax,
    ),
    kpis: cleanKpis,
    marqueeItems: cleanMarquee,
    portfolioHeading: sanitizeString(input.portfolioHeading, SCHEMA_LIMITS.siteProfile.headingMax),
    portfolioSubtitle: sanitizeString(input.portfolioSubtitle, SCHEMA_LIMITS.siteProfile.subtitleMax),
    skillsSubtitle: sanitizeString(input.skillsSubtitle, SCHEMA_LIMITS.siteProfile.subtitleMax),
    languagesText: sanitizeString(input.languagesText, SCHEMA_LIMITS.siteProfile.languagesMax),
    contactHeading: sanitizeString(input.contactHeading, SCHEMA_LIMITS.siteProfile.headingMax),
    contactDescription: sanitizeString(input.contactDescription, SCHEMA_LIMITS.siteProfile.subtitleMax),
  };
}

export async function saveSiteProfile(input: SiteProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Autentikasi admin diperlukan.');
  const path = `${SITE_PROFILE_COL}/${MAIN_PROFILE_ID}`;
  try {
    await setDoc(doc(db, SITE_PROFILE_COL, MAIN_PROFILE_ID), {
      ...buildSanitizedSiteProfilePayload(input),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Explicit user-triggered sync to populate Firestore with any missing
 * default CV items (portfolio projects, experience, education, certifications,
 * trainings, achievements, skills, and siteProfile) without overwriting edits.
 */
export async function seedInitialCvData(): Promise<{
  portfolioAdded: number;
  sectionsAdded: number;
  profileInitialized: boolean;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Autentikasi admin diperlukan.');

  const [existingPortfolioSnap, existingSectionsSnap, existingProfileSnap] =
    await Promise.all([
      getDocs(query(collection(db, PORTFOLIO_COL), limit(100))),
      getDocs(query(collection(db, SECTIONS_COL), limit(100))),
      getDoc(doc(db, SITE_PROFILE_COL, MAIN_PROFILE_ID)),
    ]);

  const existingPortfolioIds = new Set(existingPortfolioSnap.docs.map((d) => d.id));
  const existingSectionIds = new Set(existingSectionsSnap.docs.map((d) => d.id));
  const existingSectionTypes = new Set(
    existingSectionsSnap.docs.map((d) => String(d.data().sectionType ?? '')),
  );

  const batch = writeBatch(db);
  let portfolioAdded = 0;
  let sectionsAdded = 0;
  let profileInitialized = false;

  if (existingPortfolioSnap.empty) {
    for (const item of DEFAULT_PORTFOLIO_ITEMS) {
      if (!existingPortfolioIds.has(item.id)) {
        const ref = doc(db, PORTFOLIO_COL, item.id);
        batch.set(ref, {
          ...buildSanitizedPortfolioPayload({
            title: item.title,
            category: item.category,
            period: item.period,
            organization: item.organization,
            summary: item.summary,
            description: item.description,
            impactMetric: item.impactMetric,
            tools: item.tools,
            coverImageUrl: item.coverImageUrl,
            videoUrl: item.videoUrl,
            galleryUrls: item.galleryUrls,
            featured: item.featured,
            published: item.published,
            sortOrder: item.sortOrder,
          }),
          authorId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        portfolioAdded++;
      }
    }
  }

  for (const sec of DEFAULT_PROFILE_SECTIONS) {
    // Seed if section collection is completely empty OR if this sectionType hasn't been populated yet
    const shouldSeedSection =
      existingSectionsSnap.empty ||
      (!existingSectionTypes.has(sec.sectionType) && !existingSectionIds.has(sec.id));

    if (shouldSeedSection) {
      const ref = doc(db, SECTIONS_COL, sec.id);
      batch.set(ref, {
        ...buildSanitizedSectionPayload({
          sectionType: sec.sectionType,
          title: sec.title,
          subtitle: sec.subtitle,
          period: sec.period,
          location: sec.location,
          details: sec.details,
          mediaUrl: sec.mediaUrl,
          published: sec.published,
          sortOrder: sec.sortOrder,
        }),
        authorId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      sectionsAdded++;
    }
  }

  if (!existingProfileSnap.exists()) {
    batch.set(doc(db, SITE_PROFILE_COL, MAIN_PROFILE_ID), {
      ...buildSanitizedSiteProfilePayload(DEFAULT_SITE_PROFILE),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    profileInitialized = true;
  }

  if (portfolioAdded === 0 && sectionsAdded === 0 && !profileInitialized) {
    return { portfolioAdded: 0, sectionsAdded: 0, profileInitialized: false };
  }

  try {
    await batch.commit();
    return { portfolioAdded, sectionsAdded, profileInitialized };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialCvData');
  }
}
