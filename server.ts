import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import express, { type Request, type Response } from 'express';
import type {
  CoverLetterDraft,
  CoverLetterGenerateRequest,
  CoverLetterOutputLang,
  CoverLetterPortfolioContext,
  CoverLetterTone,
} from './src/types/coverLetter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_ADMIN_EMAIL = 'mfrizkiandi17@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseClientConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseClientConfig {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

const firebaseConfig = loadFirebaseConfig();

// Cached Google public certificates for Firebase ID token verification
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase verification certificates.');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const json = (await res.json()) as Record<string, string>;
  cachedCerts = json;
  certsExpiresAt = now + Math.max(60, maxAgeSec) * 1000;
  return cachedCerts;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

interface VerifiedTokenClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseAdminToken(idToken: string): Promise<VerifiedTokenClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authentication token format.');
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;
  const header = JSON.parse(decodeBase64Url(encodedHeader).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(encodedPayload).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const certs = await getGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${encodedHeader}.${encodedPayload}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, decodeBase64Url(encodedSignature));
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

function checkRateLimit(uid: string): boolean {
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

function boundText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizePortfolioContext(raw: unknown): CoverLetterPortfolioContext {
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

function validateGenerateBody(raw: unknown): CoverLetterGenerateRequest | string {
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
      bodyParagraphs: Array.isArray(pd.bodyParagraphs)
        ? pd.bodyParagraphs.slice(0, 5).map((s) => boundText(s, 2200)).filter(Boolean)
        : [],
      closingParagraph: boundText(pd.closingParagraph, 1400),
      signOff: boundText(pd.signOff, 120),
      applicantName: boundText(pd.applicantName, 120),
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

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada server. Tambahkan GEMINI_API_KEY di panel Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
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
      description: 'Concise professional application subject line.',
    },
    dateLine: {
      type: Type.STRING,
      description: 'Formatted current letter date matching the letter language.',
    },
    recipientLines: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 3 lines for recipient address block (Hiring Manager/Team, Company, Location if known).',
    },
    salutation: {
      type: Type.STRING,
      description: 'Professional opening greeting line (e.g., "Dear Hiring Team," or "Yth. Tim Rekrutmen,").',
    },
    openingParagraph: {
      type: Type.STRING,
      description: 'Strong opening paragraph naming the target role and candidate core value proposition.',
    },
    bodyParagraphs: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '2 or 3 focused paragraphs connecting candidate experience, projects, certifications, and tools to the specific job requirements.',
    },
    closingParagraph: {
      type: Type.STRING,
      description: 'Confident closing paragraph expressing enthusiasm for an interview and next steps.',
    },
    signOff: {
      type: Type.STRING,
      description: 'Closing phrase such as "Sincerely," or "Hormat saya,".',
    },
    applicantName: {
      type: Type.STRING,
      description: 'Candidate full name matching the portfolio profile.',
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
    'bodyParagraphs',
    'closingParagraph',
    'signOff',
    'applicantName',
  ],
};

async function generateTailoredCoverLetter(
  reqData: CoverLetterGenerateRequest,
): Promise<CoverLetterDraft> {
  const ai = getGeminiClient();

  const toneDescription: Record<CoverLetterTone, string> = {
    professional:
      'Confident, warm, results-oriented, and persuasive business letter tone suited for corporate & industrial roles.',
    executive:
      'Concise, strategic, decision-maker tone emphasizing business impact, optimization outcomes, and leadership readiness.',
    technical:
      'Precise, analytical, engineering-driven tone spotlighting methodologies, data pipelines, tools, and operational safety systems.',
  };

  const langDirective =
    reqData.outputLanguage === 'id'
      ? 'Write the ENTIRE cover letter AND agentSummary/matchedHighlights in natural, polished Indonesian (Bahasa Indonesia profesional). Keep authentic technical acronyms/terms like Auto Dispatch System, SQL Server, Power BI, Python, BNSP POP, ANNOVA intact.'
      : reqData.outputLanguage === 'en'
        ? 'Write the ENTIRE cover letter AND agentSummary/matchedHighlights in natural, polished professional English.'
        : 'Detect the primary language of the Job Requirement: if written mostly in Indonesian, write the cover letter & analysis in polished Indonesian ("id"); if written mostly in English, write in polished English ("en").';

  const systemInstruction = `You are an elite Career Strategist & Cover Letter AI Agent working for ${reqData.portfolioContext.fullName}.
Your task is to analyze the user's job requirement, inspect their verified portfolio data, identify the strongest evidence matches, and write a tailored, high-impact cover letter.

STRICT RULES:
1. ZERO HALLUCINATION: Every role, company, project, tool, metric, GPA, certification (e.g., BNSP POP), training, and achievement MUST come strictly from the provided portfolioContext JSON. Never invent unverified metrics, degrees, or employers.
2. TAILORED EVIDENCE: Do not write generic filler. Explicitly connect key requirements in the job posting to 2-3 specific projects, experiences, or credentials from portfolioContext.
3. LENGTH & FORMATTING: Target ~280-400 words total across openingParagraph + 2-3 bodyParagraphs + closingParagraph so the exported PDF and DOCX fit gracefully on a single crisp A4 page.
4. LANGUAGE RULE: ${langDirective}
5. TONE: ${toneDescription[reqData.tone]}
6. Use today's date (${formatTodayDate(reqData.outputLanguage)}) formatted naturally in the output letter language.
7. Output MUST conform strictly to the JSON responseSchema.`;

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
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: COVER_LETTER_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Model mengembalikan respons kosong.');
      }

      const parsed = JSON.parse(rawText) as Partial<CoverLetterDraft>;
      const detectedLang: 'id' | 'en' = parsed.detectedLanguage === 'en' ? 'en' : 'id';

      return {
        detectedRole: boundText(parsed.detectedRole, 160) || reqData.targetRole || 'Candidate',
        detectedCompany:
          boundText(parsed.detectedCompany, 160) || reqData.companyName || 'Hiring Team',
        detectedLanguage: detectedLang,
        matchScore:
          typeof parsed.matchScore === 'number'
            ? Math.max(0, Math.min(100, Math.round(parsed.matchScore)))
            : 82,
        agentSummary: boundText(parsed.agentSummary, 900),
        matchedHighlights: Array.isArray(parsed.matchedHighlights)
          ? parsed.matchedHighlights
              .slice(0, 6)
              .map((m) => ({
                requirement: boundText(m?.requirement, 220),
                portfolioEvidence: boundText(m?.portfolioEvidence, 320),
              }))
              .filter((m) => m.requirement && m.portfolioEvidence)
          : [],
        selectedProjectTitles: Array.isArray(parsed.selectedProjectTitles)
          ? parsed.selectedProjectTitles.slice(0, 5).map((s) => boundText(s, 150)).filter(Boolean)
          : [],
        subjectLine: boundText(parsed.subjectLine, 220),
        dateLine: boundText(parsed.dateLine, 80) || formatTodayDate(detectedLang),
        recipientLines: Array.isArray(parsed.recipientLines)
          ? parsed.recipientLines.slice(0, 5).map((s) => boundText(s, 160)).filter(Boolean)
          : [reqData.hiringManager || (detectedLang === 'en' ? 'Hiring Team' : 'Tim Rekrutmen')],
        salutation:
          boundText(parsed.salutation, 160) ||
          (detectedLang === 'en' ? 'Dear Hiring Team,' : 'Yth. Tim Rekrutmen,'),
        openingParagraph: boundText(parsed.openingParagraph, 2000),
        bodyParagraphs: Array.isArray(parsed.bodyParagraphs)
          ? parsed.bodyParagraphs.slice(0, 5).map((s) => boundText(s, 2200)).filter(Boolean)
          : [],
        closingParagraph: boundText(parsed.closingParagraph, 1500),
        signOff: boundText(parsed.signOff, 120) || (detectedLang === 'en' ? 'Sincerely,' : 'Hormat saya,'),
        applicantName: boundText(parsed.applicantName, 120) || reqData.portfolioContext.fullName,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry non-transient auth/quota/validation errors
      if (/API_KEY|PERMISSION_DENIED|RESOURCE_EXHAUSTED|400|401|403|404/i.test(msg)) {
        break;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Gagal menghasilkan cover letter dari Gemini API.');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  app.post('/api/cover-letter/generate', async (req: Request, res: Response) => {
    try {
      const authHeader = req.headers.authorization || '';
      const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!tokenMatch) {
        res.status(401).json({ error: 'Autentikasi admin diperlukan untuk menggunakan AI Agent.' });
        return;
      }

      let claims: VerifiedTokenClaims;
      try {
        claims = await verifyFirebaseAdminToken(tokenMatch[1].trim());
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : 'Sesi admin tidak valid.';
        const status = msg.toLowerCase().includes('forbidden') ? 403 : 401;
        res.status(status).json({ error: msg });
        return;
      }

      if (!checkRateLimit(claims.uid)) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa menit lagi.',
        });
        return;
      }

      const validated = validateGenerateBody(req.body);
      if (typeof validated === 'string') {
        res.status(400).json({ error: validated });
        return;
      }

      const draft = await generateTailoredCoverLetter(validated);
      res.status(200).json({ draft });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan pada AI Agent.';
      let status = 500;
      if (/RESOURCE_EXHAUSTED|429/i.test(msg)) status = 429;
      else if (/API_KEY_INVALID|PERMISSION_DENIED|403|GEMINI_API_KEY/i.test(msg)) status = 503;
      else if (/400/i.test(msg)) status = 400;

      console.error('Cover letter generation error:', msg);
      res.status(status).json({ error: msg });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
