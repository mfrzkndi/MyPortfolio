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
      limit(60),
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
    period: sanitizeString(input.period, SCHEMA_LIMITS.section.periodMax),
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

export async function fetchSiteProfile(): Promise<SiteProfile | null> {
  const path = `${SITE_PROFILE_COL}/main`;
  try {
    const snap = await getDoc(doc(db, SITE_PROFILE_COL, 'main'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      fullName: String(d.fullName ?? DEFAULT_SITE_PROFILE.fullName),
      roleTitle: String(d.roleTitle ?? DEFAULT_SITE_PROFILE.roleTitle),
      headline: String(d.headline ?? DEFAULT_SITE_PROFILE.headline),
      summary: String(d.summary ?? DEFAULT_SITE_PROFILE.summary),
      location: String(d.location ?? DEFAULT_SITE_PROFILE.location),
      publicEmail: String(d.publicEmail ?? DEFAULT_SITE_PROFILE.publicEmail),
      phoneDisplay: String(d.phoneDisplay ?? DEFAULT_SITE_PROFILE.phoneDisplay),
      linkedinUrl: String(d.linkedinUrl ?? DEFAULT_SITE_PROFILE.linkedinUrl),
      avatarUrl: String(d.avatarUrl ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSiteProfile(input: SiteProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Autentikasi admin diperlukan.');
  const path = `${SITE_PROFILE_COL}/main`;
  try {
    await setDoc(doc(db, SITE_PROFILE_COL, 'main'), {
      fullName: sanitizeString(input.fullName, SCHEMA_LIMITS.siteProfile.fullNameMax),
      roleTitle: sanitizeString(input.roleTitle, SCHEMA_LIMITS.siteProfile.roleTitleMax),
      headline: sanitizeString(input.headline, SCHEMA_LIMITS.siteProfile.headlineMax),
      summary: sanitizeString(input.summary, SCHEMA_LIMITS.siteProfile.summaryMax),
      location: sanitizeString(input.location, SCHEMA_LIMITS.siteProfile.locationMax),
      publicEmail: sanitizeString(input.publicEmail, SCHEMA_LIMITS.siteProfile.publicEmailMax),
      phoneDisplay: sanitizeString(input.phoneDisplay, SCHEMA_LIMITS.siteProfile.phoneDisplayMax),
      linkedinUrl: sanitizeString(input.linkedinUrl, SCHEMA_LIMITS.siteProfile.linkedinUrlMax),
      avatarUrl: sanitizeString(input.avatarUrl, SCHEMA_LIMITS.siteProfile.avatarUrlMax),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Explicit user-triggered seed to populate Firestore with initial CV data
 * so the admin can edit/delete/attach media to CV items immediately.
 */
export async function seedInitialCvData(): Promise<{
  portfolioAdded: number;
  sectionsAdded: number;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Autentikasi admin diperlukan.');

  const batch = writeBatch(db);
  let portfolioAdded = 0;
  let sectionsAdded = 0;

  // Check existing portfolio items to avoid overwriting edits
  const existingPortfolio = await getDocs(
    query(collection(db, PORTFOLIO_COL), limit(1)),
  );
  if (existingPortfolio.empty) {
    for (const item of DEFAULT_PORTFOLIO_ITEMS) {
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

  const existingSections = await getDocs(
    query(collection(db, SECTIONS_COL), limit(1)),
  );
  if (existingSections.empty) {
    for (const sec of DEFAULT_PROFILE_SECTIONS) {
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

  const existingProfile = await getDoc(doc(db, SITE_PROFILE_COL, 'main'));
  if (!existingProfile.exists()) {
    batch.set(doc(db, SITE_PROFILE_COL, 'main'), {
      ...DEFAULT_SITE_PROFILE,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return { portfolioAdded, sectionsAdded };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialCvData');
  }
}
