import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import type {
  CoverLetterDraft,
  CoverLetterGenerateRequest,
  CoverLetterOutputLang,
  CoverLetterPortfolioContext,
  CoverLetterTone,
  TailoredCvData,
} from '../src/types/coverLetter.ts';

export const PRIMARY_ADMIN_EMAIL = 'mfrizkiandi17@gmail.com';
const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface FirebaseRuntimeConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

export interface VerifiedTokenClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface GoogleJwk extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

// Cached Google public JWKs for Firebase ID token verification
let cachedJwks: GoogleJwk[] = [];
let jwksExpiresAt = 0;

async function getGooglePublicJwks(forceRefresh = false): Promise<GoogleJwk[]> {
  const now = Date.now();
  if (!forceRefresh && now < jwksExpiresAt && cachedJwks.length > 0) {
    return cachedJwks;
  }

  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase verification keys.');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const json = (await res.json()) as { keys?: GoogleJwk[] };
  cachedJwks = Array.isArray(json.keys) ? json.keys : [];
  jwksExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return cachedJwks;
}

function decodeBase64UrlToBytes(segment: string): Uint8Array<ArrayBuffer> {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const bytes = decodeBase64UrlToBytes(segment);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as T;
}

export async function verifyFirebaseAdminToken(
  idToken: string,
  firebaseConfig: FirebaseRuntimeConfig,
): Promise<VerifiedTokenClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authentication token format.');
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(encodedHeader);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(encodedPayload);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  let jwks = await getGooglePublicJwks(false);
  let matchingJwk = jwks.find((k) => k.kid === header.kid);
  if (!matchingJwk) {
    jwks = await getGooglePublicJwks(true);
    matchingJwk = jwks.find((k) => k.kid === header.kid);
  }
  if (!matchingJwk) {
    throw new Error('Unknown token signing key.');
  }

  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    matchingJwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  const signedBytes = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
  const signatureBytes = decodeBase64UrlToBytes(encodedSignature);
  const signatureValid = await globalThis.crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signatureBytes,
    signedBytes,
  );

  if (!signatureValid) {
    throw new Error('Authentication token signature verification failed.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${firebaseConfig.projectId}`;
  if (payload.aud !== firebaseConfig.projectId || payload.iss !== expectedIssuer) {
    throw new Error('Authentication token audience or issuer mismatch.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Authentication token issued-at timestamp is invalid.');
  }
  if (!payload.sub || !/^[a-zA-Z0-9_-]{1,128}$/.test(payload.sub)) {
    throw new Error('Invalid user identifier in token.');
  }
  if (payload.email_verified !== true || !payload.email) {
    throw new Error('Verified email is required.');
  }

  const email = payload.email.toLowerCase();
  const uid = payload.sub;

  if (email !== PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const adminUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId,
    )}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(uid)}`;
    const adminRes = await fetch(adminUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!adminRes.ok) {
      throw new Error('Forbidden: administrator privileges required.');
    }
  }

  return { uid, email, emailVerified: true };
}

// Per-admin sliding window rate limiter (max 20 generations per 10 minutes)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const requestTimestampsByUid = new Map<string, number[]>();

export function checkSlidingWindowRateLimit(uid: string): boolean {
  const now = Date.now();
  const prev = (requestTimestampsByUid.get(uid) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS,
  );
  if (prev.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestTimestampsByUid.set(uid, prev);
    return false;
  }
  prev.push(now);
  requestTimestampsByUid.set(uid, prev);
  return true;
}

export function boundText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function stripInlineMarkdownLinks(value: string): string {
  return value.replace(/\[([^\]\n]{1,120})\]\(([^)\s]{1,500})\)/g, '$1');
}

function cleanBulletLines(details: string, maxBullets = 6): string[] {
  return stripInlineMarkdownLinks(details)
    .split('\n')
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, maxBullets);
}

function sanitizeTailoredCv(
  raw: unknown,
  ctx?: CoverLetterPortfolioContext,
  opts?: {
    normalizeText?: (text: string) => string;
    detectedRole?: string;
    selectedProjectTitles?: string[];
    lang?: 'id' | 'en';
  },
): TailoredCvData | undefined {
  const norm = (value: unknown, maxLen: number): string => {
    const cleaned = stripInlineMarkdownLinks(boundText(value, maxLen));
    return opts?.normalizeText ? opts.normalizeText(cleaned) : cleaned;
  };

  const hasRaw = Boolean(raw && typeof raw === 'object');
  if (!hasRaw && !ctx) return undefined;

  const rec = (hasRaw ? raw : {}) as Record<string, unknown>;
  const safeObjArr = <T>(
    val: unknown,
    max: number,
    mapper: (item: Record<string, unknown>) => T,
  ): T[] =>
    Array.isArray(val)
      ? val
          .slice(0, max)
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map(mapper)
      : [];

  let experiences = safeObjArr(rec.experiences, 8, (e) => ({
    title: norm(e.title, 160),
    subtitle: norm(e.subtitle, 200),
    period: norm(e.period, 80),
    location: norm(e.location, 120),
    bullets: Array.isArray(e.bullets)
      ? e.bullets
          .slice(0, 6)
          .map((b) => norm(b, 420).replace(/^[-•*]\s*/, ''))
          .filter(Boolean)
      : [],
  })).filter((e) => e.title);

  if (experiences.length === 0 && ctx) {
    experiences = ctx.experiences.slice(0, 8).map((e) => ({
      title: norm(e.title, 160),
      subtitle: norm(e.subtitle, 200),
      period: norm(e.period, 80),
      location: norm(e.location, 120),
      bullets: cleanBulletLines(e.details, 5).map((b) => norm(b, 420)),
    }));
  }

  let projects = safeObjArr(rec.projects, 6, (p) => ({
    title: norm(p.title, 150),
    organization: norm(p.organization, 140),
    category: norm(p.category, 80),
    period: norm(p.period, 60),
    impactMetric: norm(p.impactMetric, 140),
    summary: norm(p.summary, 420),
    tools: Array.isArray(p.tools)
      ? p.tools.slice(0, 10).map((t) => norm(t, 50)).filter(Boolean)
      : [],
  })).filter((p) => p.title);

  if (projects.length === 0 && ctx) {
    const highlighted = new Set(
      (opts?.selectedProjectTitles || []).map((t) => t.trim().toLowerCase()),
    );
    const orderedProjects = [...ctx.projects].sort((a, b) => {
      const aHit = highlighted.has(a.title.trim().toLowerCase()) ? 1 : 0;
      const bHit = highlighted.has(b.title.trim().toLowerCase()) ? 1 : 0;
      return bHit - aHit;
    });
    projects = orderedProjects.slice(0, 5).map((p) => ({
      title: norm(p.title, 150),
      organization: norm(p.organization, 140),
      category: norm(p.category, 80),
      period: norm(p.period, 60),
      impactMetric: norm(p.impactMetric, 140),
      summary: norm(p.summary, 420),
      tools: p.tools.slice(0, 8).map((t) => norm(t, 50)).filter(Boolean),
    }));
  }

  let educations = safeObjArr(rec.educations, 5, (e) => ({
    title: norm(e.title, 160),
    subtitle: norm(e.subtitle, 200),
    period: norm(e.period, 80),
    location: norm(e.location, 120),
    details: norm(e.details, 400),
  })).filter((e) => e.title);

  if (educations.length === 0 && ctx) {
    educations = ctx.educations.slice(0, 5).map((e) => ({
      title: norm(e.title, 160),
      subtitle: norm(e.subtitle, 200),
      period: norm(e.period, 80),
      location: norm(e.location, 120),
      details: norm(e.details.replace(/\n/g, ' | '), 400),
    }));
  }

  let certifications = safeObjArr(rec.certifications, 8, (c) => ({
    title: norm(c.title, 160),
    subtitle: norm(c.subtitle, 200),
    period: norm(c.period, 80),
    location: norm(c.location, 120),
    details: norm(c.details, 500),
  })).filter((c) => c.title);

  if (certifications.length === 0 && ctx) {
    certifications = ctx.certifications.slice(0, 8).map((c) => ({
      title: norm(c.title, 160),
      subtitle: norm(c.subtitle, 200),
      period: norm(c.period, 80),
      location: norm(c.location, 120),
      details: norm(c.details, 500),
    }));
  }

  let achievements = safeObjArr(rec.achievements, 6, (a) => ({
    title: norm(a.title, 160),
    subtitle: norm(a.subtitle, 200),
    period: norm(a.period, 80),
    location: norm(a.location, 120),
    details: norm(a.details, 500),
  })).filter((a) => a.title);

  if (achievements.length === 0 && ctx) {
    achievements = ctx.achievements.slice(0, 6).map((a) => ({
      title: norm(a.title, 160),
      subtitle: norm(a.subtitle, 200),
      period: norm(a.period, 80),
      location: norm(a.location, 120),
      details: norm(a.details, 500),
    }));
  }

  let trainings = safeObjArr(rec.trainings, 8, (t) => ({
    title: norm(t.title, 160),
    subtitle: norm(t.subtitle, 200),
    period: norm(t.period, 80),
    location: norm(t.location, 120),
    details: norm(t.details, 400),
  })).filter((t) => t.title);

  if (trainings.length === 0 && ctx) {
    trainings = ctx.trainings.slice(0, 8).map((t) => ({
      title: norm(t.title, 160),
      subtitle: norm(t.subtitle, 200),
      period: norm(t.period, 80),
      location: '',
      details: norm(t.details, 400),
    }));
  }

  let skillGroups = safeObjArr(rec.skillGroups, 6, (sg) => ({
    category: norm(sg.category, 100),
    items: Array.isArray(sg.items)
      ? sg.items.slice(0, 14).map((i) => norm(i, 60)).filter(Boolean)
      : [],
  })).filter((sg) => sg.category && sg.items.length > 0);

  if (skillGroups.length === 0 && ctx) {
    skillGroups = ctx.skills
      .slice(0, 6)
      .map((s) => ({
        category: norm(s.title, 100),
        items: s.details
          .split(/\n|,|·/)
          .map((item) => norm(item, 60))
          .filter(Boolean)
          .slice(0, 14),
      }))
      .filter((sg) => sg.category && sg.items.length > 0);
  }

  const atsKeywords = Array.isArray(rec.atsKeywords)
    ? Array.from(
        new Set(rec.atsKeywords.slice(0, 16).map((k) => norm(k, 60)).filter(Boolean)),
      )
    : [];

  const targetRoleHeadline =
    norm(rec.targetRoleHeadline, 180) ||
    [ctx?.roleTitle, opts?.detectedRole].filter(Boolean).join(' | ') ||
    'Operations Research & Data Analytics';

  const professionalSummary =
    norm(rec.professionalSummary, 1000) || (ctx ? norm(ctx.summary, 1000) : '');

  const languagesText =
    norm(rec.languagesText, 240) || (ctx ? norm(ctx.languagesText, 240) : '');

  return {
    targetRoleHeadline,
    professionalSummary,
    atsKeywords,
    experiences,
    projects,
    educations,
    certifications,
    achievements,
    trainings,
    skillGroups,
    languagesText,
  };
}

export function sanitizePortfolioContext(raw: unknown): CoverLetterPortfolioContext {
  const rec = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const safeArr = <T>(val: unknown, max: number, mapper: (item: Record<string, unknown>) => T): T[] =>
    Array.isArray(val)
      ? val
          .slice(0, max)
          .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
          .map(mapper)
      : [];

  return {
    fullName: boundText(rec.fullName, 120) || 'Muhammad Fahmi Rizkiandi',
    roleTitle: boundText(rec.roleTitle, 140),
    location: boundText(rec.location, 120),
    publicEmail: boundText(rec.publicEmail, 140),
    phoneDisplay: boundText(rec.phoneDisplay, 40),
    linkedinUrl: boundText(rec.linkedinUrl, 300),
    portfolioUrl: boundText(rec.portfolioUrl, 300),
    headline: boundText(rec.headline, 240),
    summary: boundText(rec.summary, 1600),
    languagesText: boundText(rec.languagesText, 240),
    kpis: safeArr(rec.kpis, 6, (k) => ({
      value: boundText(k.value, 60),
      label: boundText(k.label, 160),
    })),
    projects: safeArr(rec.projects, 12, (p) => ({
      title: boundText(p.title, 150),
      category: boundText(p.category, 60),
      period: boundText(p.period, 60),
      organization: boundText(p.organization, 140),
      impactMetric: boundText(p.impactMetric, 120),
      summary: boundText(p.summary, 420),
      description: boundText(p.description, 1500),
      tools: Array.isArray(p.tools)
        ? p.tools.slice(0, 12).map((t) => boundText(t, 50)).filter(Boolean)
        : [],
    })),
    experiences: safeArr(rec.experiences, 10, (e) => ({
      title: boundText(e.title, 160),
      subtitle: boundText(e.subtitle, 200),
      period: boundText(e.period, 80),
      location: boundText(e.location, 120),
      details: boundText(e.details, 2500),
    })),
    educations: safeArr(rec.educations, 6, (e) => ({
      title: boundText(e.title, 160),
      subtitle: boundText(e.subtitle, 200),
      period: boundText(e.period, 80),
      location: boundText(e.location, 120),
      details: boundText(e.details, 500),
    })),
    certifications: safeArr(rec.certifications, 10, (c) => ({
      title: boundText(c.title, 160),
      subtitle: boundText(c.subtitle, 200),
      period: boundText(c.period, 80),
      location: boundText(c.location, 120),
      details: boundText(c.details, 800),
    })),
    trainings: safeArr(rec.trainings, 12, (t) => ({
      title: boundText(t.title, 160),
      subtitle: boundText(t.subtitle, 200),
      period: boundText(t.period, 80),
      details: boundText(t.details, 600),
    })),
    achievements: safeArr(rec.achievements, 10, (a) => ({
      title: boundText(a.title, 160),
      subtitle: boundText(a.subtitle, 200),
      period: boundText(a.period, 80),
      location: boundText(a.location, 120),
      details: boundText(a.details, 800),
    })),
    skills: safeArr(rec.skills, 10, (s) => ({
      title: boundText(s.title, 120),
      period: boundText(s.period, 60),
      details: boundText(s.details, 800),
    })),
  };
}

export function validateGenerateBody(raw: unknown): CoverLetterGenerateRequest | string {
  if (!raw || typeof raw !== 'object') {
    return 'Payload tidak valid.';
  }
  const body = raw as Record<string, unknown>;
  const jobRequirement = boundText(body.jobRequirement, 12000);
  if (jobRequirement.length < 15) {
    return 'Masukkan deskripsi atau persyaratan lowongan minimal 15 karakter.';
  }

  const outputLanguage: CoverLetterOutputLang =
    body.outputLanguage === 'id' || body.outputLanguage === 'en' ? body.outputLanguage : 'auto';
  const tone: CoverLetterTone =
    body.tone === 'executive' || body.tone === 'technical' ? body.tone : 'professional';

  const targetRole = boundText(body.targetRole, 160);
  const companyName = boundText(body.companyName, 160);
  const hiringManager = boundText(body.hiringManager, 120);
  const customNotes = boundText(body.customNotes, 1000);
  const refinementInstruction = boundText(body.refinementInstruction, 1000);

  let previousDraft: CoverLetterDraft | undefined;
  if (body.previousDraft && typeof body.previousDraft === 'object') {
    const pd = body.previousDraft as Record<string, unknown>;
    previousDraft = {
      detectedRole: boundText(pd.detectedRole, 160),
      detectedCompany: boundText(pd.detectedCompany, 160),
      detectedLanguage: pd.detectedLanguage === 'en' ? 'en' : 'id',
      matchScore: typeof pd.matchScore === 'number' ? Math.max(0, Math.min(100, Math.round(pd.matchScore))) : 80,
      agentSummary: boundText(pd.agentSummary, 800),
      matchedHighlights: Array.isArray(pd.matchedHighlights)
        ? pd.matchedHighlights
            .slice(0, 8)
            .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
            .map((m) => ({
              requirement: boundText(m.requirement, 220),
              portfolioEvidence: boundText(m.portfolioEvidence, 300),
            }))
        : [],
      selectedProjectTitles: Array.isArray(pd.selectedProjectTitles)
        ? pd.selectedProjectTitles.slice(0, 5).map((s) => boundText(s, 150)).filter(Boolean)
        : [],
      subjectLine: boundText(pd.subjectLine, 220),
      dateLine: boundText(pd.dateLine, 80),
      recipientLines: Array.isArray(pd.recipientLines)
        ? pd.recipientLines.slice(0, 5).map((s) => boundText(s, 160)).filter(Boolean)
        : [],
      salutation: boundText(pd.salutation, 160),
      openingParagraph: boundText(pd.openingParagraph, 1800),
      highlightsIntroParagraph: boundText(pd.highlightsIntroParagraph, 1200),
      experienceHighlights: Array.isArray(pd.experienceHighlights)
        ? pd.experienceHighlights
            .slice(0, 6)
            .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === 'object'))
            .map((h) => ({
              title: boundText(h.title, 120).replace(/:+$/, ''),
              description: boundText(h.description, 900),
            }))
            .filter((h) => h.title && h.description)
        : [],
      bodyParagraphs: Array.isArray(pd.bodyParagraphs)
        ? pd.bodyParagraphs.slice(0, 5).map((s) => boundText(s, 2200)).filter(Boolean)
        : [],
      closingParagraph: boundText(pd.closingParagraph, 1400),
      signOff: boundText(pd.signOff, 120),
      applicantName: boundText(pd.applicantName, 120),
      tailoredCv: sanitizeTailoredCv(pd.tailoredCv),
    };
  }

  return {
    jobRequirement,
    targetRole,
    companyName,
    hiringManager,
    outputLanguage,
    tone,
    customNotes,
    refinementInstruction,
    previousDraft,
    portfolioContext: sanitizePortfolioContext(body.portfolioContext),
  };
}

function formatTodayDate(langHint: CoverLetterOutputLang): string {
  const now = new Date();
  if (langHint === 'en') {
    return now.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
  return now.toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

const COVER_LETTER_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detectedRole: {
      type: Type.STRING,
      description: 'Target job role inferred from input or job requirement.',
    },
    detectedCompany: {
      type: Type.STRING,
      description: 'Target company name inferred from input or job requirement.',
    },
    detectedLanguage: {
      type: Type.STRING,
      description: 'Language of the generated cover letter: strictly "id" or "en".',
    },
    matchScore: {
      type: Type.INTEGER,
      description: 'Honest 0-100 alignment score between candidate portfolio and job requirements.',
    },
    agentSummary: {
      type: Type.STRING,
      description:
        'Brief 2-sentence strategic rationale explaining how the letter positions the candidate.',
    },
    matchedHighlights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          requirement: { type: Type.STRING },
          portfolioEvidence: { type: Type.STRING },
        },
        required: ['requirement', 'portfolioEvidence'],
      },
      description: '3 to 5 key job requirements mapped directly to verifiable portfolio evidence.',
    },
    selectedProjectTitles: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Exact titles of 2 to 3 portfolio projects/achievements referenced in the letter.',
    },
    subjectLine: {
      type: Type.STRING,
      description:
        'Subject line formatted cleanly without applicant name, e.g., "Application for <Role>" or "Lamaran untuk Posisi <Role>".',
    },
    dateLine: {
      type: Type.STRING,
      description: 'Formatted current letter date matching the letter language (e.g., "December 15, 2026").',
    },
    recipientLines: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 lines for recipient address block (e.g., ["Hiring Committee", "PT Freeport Indonesia", "Jakarta, Indonesia"]).',
    },
    salutation: {
      type: Type.STRING,
      description: 'Professional opening greeting line (e.g., "Dear Hiring Committee," or "Yth. Tim Rekrutmen,").',
    },
    openingParagraph: {
      type: Type.STRING,
      description:
        '3-4 sentence opening paragraph naming the target role (optionally wrapped in **...**), company, academic background/GPA from portfolio if relevant, experience duration, and core analytical value proposition.',
    },
    highlightsIntroParagraph: {
      type: Type.STRING,
      description:
        '1-2 sentence transition paragraph linking recent domain work to target role competencies, ending with "Key highlights from my experience include:" (EN) or "Poin utama dari pengalaman saya meliputi:" (ID).',
    },
    experienceHighlights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Concise 3-6 word bold bullet heading without trailing colon.',
          },
          description: {
            type: Type.STRING,
            description: '2-3 concise sentences detailing verifiable tools, projects, metrics, and business impact.',
          },
        },
        required: ['title', 'description'],
      },
      description: '3 to 4 structured bullet highlights showcasing verifiable domain competencies.',
    },
    bodyParagraphs: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '1 concise alignment paragraph connecting engineering/analytical background directly to the company operational goals and standards.',
    },
    closingParagraph: {
      type: Type.STRING,
      description: '2-sentence closing paragraph thanking the committee and expressing readiness for an interview.',
    },
    signOff: {
      type: Type.STRING,
      description: 'Closing phrase such as "Sincerely," or "Hormat saya,".',
    },
    applicantName: {
      type: Type.STRING,
      description: 'Candidate full name matching the portfolio profile.',
    },
    tailoredCv: {
      type: Type.OBJECT,
      description:
        'Synchronized single-column ATS CV tailored to the same job requirement, language, metrics, and highlighted projects as the cover letter.',
      properties: {
        targetRoleHeadline: {
          type: Type.STRING,
          description:
            'Crisp ATS headline aligning candidate real title/expertise with the target role (e.g., "Operations Research & Data Analytics | Industrial Engineering").',
        },
        professionalSummary: {
          type: Type.STRING,
          description:
            '2-4 sentence ATS-optimized professional summary aligned with the cover letter opening and target job keywords.',
        },
        atsKeywords: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '6 to 12 exact job requirement keywords matched truthfully to candidate portfolio.',
        },
        experiences: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              period: { type: Type.STRING },
              location: { type: Type.STRING },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 5 concise ATS action-verb bullets tailored to the job requirement using verified facts only.',
              },
            },
            required: ['title', 'subtitle', 'period', 'location', 'bullets'],
          },
        },
        projects: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              organization: { type: Type.STRING },
              category: { type: Type.STRING },
              period: { type: Type.STRING },
              impactMetric: { type: Type.STRING },
              summary: { type: Type.STRING },
              tools: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['title', 'organization', 'category', 'period', 'impactMetric', 'summary', 'tools'],
          },
          description: '3 to 5 most relevant portfolio projects; top entries must match selectedProjectTitles.',
        },
        educations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              period: { type: Type.STRING },
              location: { type: Type.STRING },
              details: { type: Type.STRING },
            },
            required: ['title', 'subtitle', 'period', 'location', 'details'],
          },
        },
        certifications: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              period: { type: Type.STRING },
              location: { type: Type.STRING },
              details: { type: Type.STRING },
            },
            required: ['title', 'subtitle', 'period', 'location', 'details'],
          },
        },
        achievements: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              period: { type: Type.STRING },
              location: { type: Type.STRING },
              details: { type: Type.STRING },
            },
            required: ['title', 'subtitle', 'period', 'location', 'details'],
          },
        },
        trainings: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              period: { type: Type.STRING },
              location: { type: Type.STRING },
              details: { type: Type.STRING },
            },
            required: ['title', 'subtitle', 'period', 'location', 'details'],
          },
        },
        skillGroups: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              items: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['category', 'items'],
          },
          description: '3 to 5 grouped ATS skill categories prioritizing tools & methods required by the job.',
        },
        languagesText: { type: Type.STRING },
      },
      required: [
        'targetRoleHeadline',
        'professionalSummary',
        'atsKeywords',
        'experiences',
        'projects',
        'educations',
        'certifications',
        'achievements',
        'trainings',
        'skillGroups',
        'languagesText',
      ],
    },
  },
  required: [
    'detectedRole',
    'detectedCompany',
    'detectedLanguage',
    'matchScore',
    'agentSummary',
    'matchedHighlights',
    'selectedProjectTitles',
    'subjectLine',
    'dateLine',
    'recipientLines',
    'salutation',
    'openingParagraph',
    'highlightsIntroParagraph',
    'experienceHighlights',
    'bodyParagraphs',
    'closingParagraph',
    'signOff',
    'applicantName',
    'tailoredCv',
  ],
};

function extractReadableGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/AbortError|aborted|timeout/i.test(raw)) {
    return 'Server AI terlalu lama merespons. Silakan coba kembali atau gunakan Mode Template Portofolio.';
  }
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
    return 'Server AI Gemini sedang mengalami lonjakan trafik sementara (503). Silakan coba lagi beberapa detik lagi, atau gunakan Mode Template Portofolio.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return 'Kuota permintaan Gemini API sedang penuh sementara (429). Tunggu sebentar lalu coba kembali.';
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403|GEMINI_API_KEY/i.test(raw)) {
    return 'GEMINI_API_KEY tidak valid atau belum memiliki izin. Periksa secret GEMINI_API_KEY Anda.';
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message;
  } catch {
    // Not raw JSON
  }
  return raw || 'Gagal menghasilkan cover letter dari Gemini API.';
}

function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

const GENERATION_ATTEMPTS: Array<{
  model: string;
  thinkingLevel?: ThinkingLevel;
  useResponseSchema: boolean;
  timeoutMs: number;
  delayAfterMs: number;
}> = [
  {
    model: 'gemini-4-hydrogen',
    thinkingLevel: ThinkingLevel.MEDIUM,
    useResponseSchema: true,
    timeoutMs: 22000,
    delayAfterMs: 200,
  },
  {
    model: 'gemini-3.5-flash-lite',
    useResponseSchema: false,
    timeoutMs: 25000,
    delayAfterMs: 500,
  },
  {
    model: 'gemini-3.5-flash-lite',
    useResponseSchema: false,
    timeoutMs: 25000,
    delayAfterMs: 0,
  },
];

export async function generateTailoredCoverLetter(
  reqData: CoverLetterGenerateRequest,
  rawApiKey?: string,
): Promise<CoverLetterDraft> {
  const apiKey = rawApiKey?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada server. Tambahkan GEMINI_API_KEY di panel Settings > Secrets (AI Studio) atau GitHub Repository Secrets (Cloudflare Worker).',
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const toneDescription: Record<CoverLetterTone, string> = {
    professional:
      'Confident, warm, results-oriented, and persuasive business letter tone suited for corporate & industrial roles.',
    executive:
      'Concise, strategic, decision-maker tone emphasizing business impact, optimization outcomes, and leadership readiness.',
    technical:
      'Precise, analytical, engineering-driven tone spotlighting methodologies, data pipelines, tools, and operational safety systems.',
  };

  const effectiveLangHint: 'id' | 'en' | 'auto' = reqData.outputLanguage;

  const langDirective =
    effectiveLangHint === 'id'
      ? 'Write the ENTIRE cover letter (subjectLine, dateLine, recipientLines, salutation, openingParagraph, highlightsIntroParagraph ending with "Poin utama dari pengalaman saya meliputi:", experienceHighlights, bodyParagraphs, closingParagraph, signOff) AND agentSummary/matchedHighlights in natural, polished formal Indonesian (Bahasa Indonesia profesional). Keep authentic technical acronyms like Auto Dispatch System, SQL Server, Power BI, SSRS ReportBuilder, Python, BNSP POP, ANNOVA intact.'
      : effectiveLangHint === 'en'
        ? 'STRICT ENGLISH-ONLY RULE: Write 100% of the cover letter AND agentSummary/matchedHighlights in natural, polished business English. ZERO Indonesian words or phrases may appear anywhere in the text! Translate every Indonesian portfolio term into idiomatic English: e.g., replace "(S1)" or "S1" with "Bachelor\'s degree", translate "Pengawas Operasional Pertama (POP)" as "First Operational Supervisor (POP)", translate "Kutai Timur, Kalimantan Timur" as "East Kutai Regency, East Kalimantan, Indonesia", and ALWAYS end highlightsIntroParagraph with "Key highlights from my experience include:" (NEVER "Poin utama...").'
        : 'Detect the primary language of the Job Requirement: if written mostly in Indonesian, write the entire cover letter & analysis in polished Indonesian ("id") ending highlightsIntroParagraph with "Poin utama dari pengalaman saya meliputi:"; if written mostly in English, write 100% in polished English ("en") with ZERO Indonesian words, ending highlightsIntroParagraph with "Key highlights from my experience include:".';

  const highlightsIntroRule =
    effectiveLangHint === 'id'
      ? '1-2 sentences bridging recent domain background directly to the role competencies and ending strictly with "Poin utama dari pengalaman saya meliputi:".'
      : effectiveLangHint === 'en'
        ? '1-2 sentences bridging recent domain background directly to the role competencies and ending strictly with "Key highlights from my experience include:".'
        : '1-2 sentences bridging recent domain background directly to the role competencies and ending with "Key highlights from my experience include:" (English) or "Poin utama dari pengalaman saya meliputi:" (Indonesian).';

  const systemInstruction = `You are an elite Career Strategist, Cover Letter & ATS CV AI Agent working for ${reqData.portfolioContext.fullName}.
Your task is to analyze the user's job requirement, inspect their verified portfolio data, identify the strongest evidence matches, and produce BOTH a tailored cover letter AND a fully synchronized, single-column ATS CV.

STRICT RULES:
1. ZERO HALLUCINATION: Every role, employer, period, project, tool, metric, GPA, certification (e.g., BNSP POP), training, and achievement in BOTH the cover letter AND tailoredCv MUST come strictly from the provided portfolioContext JSON. Never invent unverified metrics, degrees, past job titles, or employers.
2. COVER LETTER + ATS CV SYNCHRONIZATION:
   - Both documents MUST share the exact same language, target role framing, highlighted achievements, verifiable metrics, and top projects.
   - selectedProjectTitles in the cover letter MUST match the top entries in tailoredCv.projects.
   - tailoredCv.professionalSummary should reinforce the exact same core value proposition as openingParagraph, rewritten in crisp third-person/implicit-subject resume style.
   - tailoredCv.experiences should preserve real roles/employers/dates while sharpening bullets with action verbs and relevant verified outcomes matching the job requirement.
   - tailoredCv.skillGroups should prioritize tools and competencies requested in the job posting that appear in candidatePortfolio.
   - tailoredCv.atsKeywords must list 6-12 exact job requirement keywords genuinely supported by the portfolio.
   - Never include raw Markdown links like [Name](https://...) inside tailoredCv fields; keep only plain names.
3. EXACT EXECUTIVE LETTER STRUCTURE: Follow this polished 5-part executive cover letter structure:
   - subjectLine: Clean role-focused subject ("Application for <Role>" for English or "Lamaran untuk Posisi <Role>" for Indonesian).
   - recipientLines: 2-3 lines (Recipient Committee/Manager, Company Name, City/Country if mentioned in job requirement).
   - openingParagraph: 3-4 crisp sentences expressing interest in the exact target role (wrap the exact role title in **...** for emphasis) at the target company, summarizing education/GPA (from portfolio), years of experience, and core analytical foundation.
   - highlightsIntroParagraph: ${highlightsIntroRule}
   - experienceHighlights: Exactly 3-4 structured bullet objects { title, description } mapping verifiable portfolio projects, tools, certifications, and cross-functional experience to the job requirements. Keep each title concise (3-6 words, no colon) and each description 2-3 impactful sentences.
   - bodyParagraphs: Array with 1 cohesive closing-alignment paragraph connecting the candidate's degree/analytical rigor directly to the company's goals.
   - closingParagraph: Concise 2-sentence thank-you paragraph welcoming an interview.
4. LENGTH TARGET: ~350-480 words total across cover letter body sections so it renders cleanly across 1-2 executive A4 pages in 11pt Times New Roman. Keep ATS CV bullets crisp and scannable (1-2 lines each).
5. LANGUAGE RULE: ${langDirective} (Apply this language rule strictly to EVERY field in both cover letter AND tailoredCv!)
6. TONE: ${toneDescription[reqData.tone]}
7. Use today's date (${formatTodayDate(reqData.outputLanguage)}) formatted naturally in the output letter language.
8. Output MUST be a single valid JSON object containing these exact keys:
   - detectedRole (string)
   - detectedCompany (string)
   - detectedLanguage ("id" or "en")
   - matchScore (integer 0-100)
   - agentSummary (string, 2 sentences)
   - matchedHighlights (array of 3-5 objects: { requirement: string, portfolioEvidence: string })
   - selectedProjectTitles (array of 2-3 strings)
   - subjectLine (string)
   - dateLine (string)
   - recipientLines (array of 2-3 strings)
   - salutation (string)
   - openingParagraph (string)
   - highlightsIntroParagraph (string)
   - experienceHighlights (array of 3-4 objects: { title: string, description: string })
   - bodyParagraphs (array of 1-2 strings)
   - closingParagraph (string)
   - signOff (string)
   - applicantName (string)
   - tailoredCv (object with keys: targetRoleHeadline, professionalSummary, atsKeywords, experiences, projects, educations, certifications, achievements, trainings, skillGroups, languagesText)`;

  const promptPayload = {
    candidatePortfolio: reqData.portfolioContext,
    targetApplication: {
      targetRoleHint: reqData.targetRole || 'Auto-detect from job requirement',
      companyNameHint: reqData.companyName || 'Auto-detect from job requirement (or Hiring Organization)',
      hiringManagerHint: reqData.hiringManager || 'Hiring Team / Tim Rekrutmen',
      customFocusNotes: reqData.customNotes || 'None',
      jobRequirement: reqData.jobRequirement,
    },
    ...(reqData.refinementInstruction && reqData.previousDraft
      ? {
          refinementTask: {
            instruction: reqData.refinementInstruction,
            previousDraft: reqData.previousDraft,
          },
        }
      : {}),
  };

  let lastError: unknown;
  for (const step of GENERATION_ATTEMPTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), step.timeoutMs);
    try {
      const response = await ai.models.generateContent({
        model: step.model,
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction,
          abortSignal: controller.signal,
          ...(step.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: step.thinkingLevel } }
            : {}),
          responseMimeType: 'application/json',
          ...(step.useResponseSchema ? { responseSchema: COVER_LETTER_SCHEMA } : {}),
        },
      });

      const rawText = stripJsonCodeFences(response.text ?? '');
      if (!rawText) {
        throw new Error('Model mengembalikan respons kosong.');
      }

      const parsed = JSON.parse(rawText) as Partial<CoverLetterDraft>;
      const detectedLang: 'id' | 'en' =
        !reqData.refinementInstruction &&
        (reqData.outputLanguage === 'en' || reqData.outputLanguage === 'id')
          ? reqData.outputLanguage
          : parsed.detectedLanguage === 'en'
            ? 'en'
            : 'id';

      const normalizeMixedLang = (text: string): string => {
        if (!text) return text;
        if (detectedLang === 'en') {
          return text
            .replace(/Poin utama dari pengalaman saya meliputi\s*:/gi, 'Key highlights from my experience include:')
            .replace(/Sorotan utama dari pengalaman saya meliputi\s*:/gi, 'Key highlights from my experience include:')
            .replace(/\s*\(S1\)\b/g, '')
            .replace(/\bS1 Teknik Industri\b/gi, "Bachelor's degree in Industrial Engineering")
            .replace(/\bPengawas Operasional Pertama\s*\(POP\)/gi, 'First Operational Supervisor (POP)')
            .replace(/\bPengawas Operasional Pertama\b/gi, 'First Operational Supervisor (POP)')
            .replace(/\bKutai Timur\b/gi, 'East Kutai Regency')
            .replace(/\bKalimantan Timur\b/gi, 'East Kalimantan');
        }
        return text.replace(
          /Key highlights from my experience include\s*:/gi,
          'Poin utama dari pengalaman saya meliputi:',
        );
      };

      const detectedRole = boundText(parsed.detectedRole, 160) || reqData.targetRole || 'Candidate';
      const selectedProjectTitles = Array.isArray(parsed.selectedProjectTitles)
        ? parsed.selectedProjectTitles.slice(0, 5).map((s) => boundText(s, 150)).filter(Boolean)
        : [];

      const tailoredCv = sanitizeTailoredCv(parsed.tailoredCv, reqData.portfolioContext, {
        normalizeText: normalizeMixedLang,
        detectedRole,
        selectedProjectTitles,
        lang: detectedLang,
      });

      return {
        detectedRole,
        detectedCompany:
          boundText(parsed.detectedCompany, 160) || reqData.companyName || 'Hiring Team',
        detectedLanguage: detectedLang,
        matchScore:
          typeof parsed.matchScore === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.matchScore)))
            : 82,
        agentSummary: normalizeMixedLang(boundText(parsed.agentSummary, 900)),
        matchedHighlights: Array.isArray(parsed.matchedHighlights)
          ? parsed.matchedHighlights
              .slice(0, 6)
              .map((m) => ({
                requirement: normalizeMixedLang(boundText(m?.requirement, 220)),
                portfolioEvidence: normalizeMixedLang(boundText(m?.portfolioEvidence, 320)),
              }))
              .filter((m) => m.requirement && m.portfolioEvidence)
          : [],
        selectedProjectTitles,
        subjectLine: normalizeMixedLang(boundText(parsed.subjectLine, 220)),
        dateLine: boundText(parsed.dateLine, 80) || formatTodayDate(detectedLang),
        recipientLines: Array.isArray(parsed.recipientLines)
          ? parsed.recipientLines
              .slice(0, 5)
              .map((s) => normalizeMixedLang(boundText(s, 160)))
              .filter(Boolean)
          : [reqData.hiringManager || (detectedLang === 'en' ? 'Hiring Committee' : 'Tim Rekrutmen')],
        salutation:
          boundText(parsed.salutation, 160) ||
          (detectedLang === 'en' ? 'Dear Hiring Committee,' : 'Yth. Tim Rekrutmen,'),
        openingParagraph: normalizeMixedLang(boundText(parsed.openingParagraph, 2000)),
        highlightsIntroParagraph: normalizeMixedLang(boundText(parsed.highlightsIntroParagraph, 1200)),
        experienceHighlights: Array.isArray(parsed.experienceHighlights)
          ? parsed.experienceHighlights
              .slice(0, 6)
              .map((h) => ({
                title: normalizeMixedLang(boundText(h?.title, 120)).replace(/:+$/, ''),
                description: normalizeMixedLang(boundText(h?.description, 900)),
              }))
              .filter((h) => h.title && h.description)
          : [],
        bodyParagraphs: Array.isArray(parsed.bodyParagraphs)
          ? parsed.bodyParagraphs
              .slice(0, 5)
              .map((s) => normalizeMixedLang(boundText(s, 2200)))
              .filter(Boolean)
          : [],
        closingParagraph: normalizeMixedLang(boundText(parsed.closingParagraph, 1500)),
        signOff: boundText(parsed.signOff, 120) || (detectedLang === 'en' ? 'Sincerely,' : 'Hormat saya,'),
        applicantName: boundText(parsed.applicantName, 120) || reqData.portfolioContext.fullName,
        tailoredCv,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/API_KEY|PERMISSION_DENIED|RESOURCE_EXHAUSTED|400|401|403|404/i.test(msg)) {
        break;
      }
      if (step.delayAfterMs > 0) {
        await new Promise((r) => setTimeout(r, step.delayAfterMs));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(extractReadableGeminiError(lastError));
}
