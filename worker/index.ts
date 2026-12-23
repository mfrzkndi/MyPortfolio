import {
  checkSlidingWindowRateLimit,
  generateTailoredCoverLetter,
  validateGenerateBody,
  verifyFirebaseAdminToken,
  type FirebaseRuntimeConfig,
  type VerifiedTokenClaims,
} from '../shared/coverLetterAgent.ts';
import {
  checkPreviewRateLimit,
  fetchLinkPreview,
} from '../shared/linkPreview.ts';

interface WorkerEnv {
  GEMINI_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_ID?: string;
  ALLOWED_ORIGINS?: string;
}

const MAX_BODY_BYTES = 262144; // 256 KB
const DEFAULT_ALLOWED_ORIGINS = 'https://mfrzkndi.github.io,http://localhost:3000';

function resolveAllowedOrigin(origin: string | null, env: WorkerEnv): string | null {
  if (!origin) return null;
  const allowlist = (env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return allowlist.includes(origin) ? origin : null;
}

function createResponseHeaders(allowedOrigin: string | null): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    Vary: 'Origin',
  });
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '86400');
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  allowedOrigin: string | null,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: createResponseHeaders(allowedOrigin),
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const originHeader = request.headers.get('Origin');
    const allowedOrigin = resolveAllowedOrigin(originHeader, env);

    if (request.method === 'OPTIONS') {
      if (originHeader && !allowedOrigin) {
        return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403, null);
      }
      return new Response(null, {
        status: 204,
        headers: createResponseHeaders(allowedOrigin),
      });
    }

    if (originHeader && !allowedOrigin) {
      return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403, null);
    }

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/api/health')) {
      return jsonResponse(
        {
          ok: true,
          service: 'portfolio-cover-letter-ai',
        },
        200,
        allowedOrigin,
      );
    }

    if (request.method === 'GET' && url.pathname === '/api/link-preview') {
      const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!checkPreviewRateLimit(clientIp)) {
        return jsonResponse(
          { error: 'Terlalu banyak permintaan pratinjau tautan.' },
          429,
          allowedOrigin,
        );
      }

      const targetUrl = url.searchParams.get('url') || '';
      try {
        const preview = await fetchLinkPreview(targetUrl);
        const headers = createResponseHeaders(allowedOrigin);
        headers.set(
          'Cache-Control',
          preview.fetched ? 'public, max-age=1800' : 'public, max-age=300',
        );
        return new Response(JSON.stringify({ preview }), {
          status: 200,
          headers,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat pratinjau tautan.';
        return jsonResponse({ error: msg }, 400, allowedOrigin);
      }
    }

    if (request.method !== 'POST' || url.pathname !== '/api/cover-letter/generate') {
      return jsonResponse({ error: 'Endpoint tidak ditemukan.' }, 404, allowedOrigin);
    }

    try {
      const authHeader = request.headers.get('Authorization') || '';
      const tokenMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!tokenMatch) {
        return jsonResponse(
          { error: 'Autentikasi admin diperlukan untuk menggunakan AI Agent.' },
          401,
          allowedOrigin,
        );
      }

      const firebaseConfig: FirebaseRuntimeConfig = {
        projectId: env.FIREBASE_PROJECT_ID || 'fifth-reference-sdrm3',
        firestoreDatabaseId:
          env.FIREBASE_DATABASE_ID || 'ai-studio-43c307c7-76db-4985-bc15-632b474aeb4e',
      };

      let claims: VerifiedTokenClaims;
      try {
        claims = await verifyFirebaseAdminToken(tokenMatch[1].trim(), firebaseConfig);
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : 'Sesi admin tidak valid.';
        const status = msg.toLowerCase().includes('forbidden') ? 403 : 401;
        return jsonResponse({ error: msg }, status, allowedOrigin);
      }

      if (!checkSlidingWindowRateLimit(claims.uid)) {
        return jsonResponse(
          { error: 'Terlalu banyak permintaan dalam waktu singkat. Coba lagi beberapa menit lagi.' },
          429,
          allowedOrigin,
        );
      }

      const contentLength = Number(request.headers.get('Content-Length') || '0');
      if (contentLength > MAX_BODY_BYTES) {
        return jsonResponse({ error: 'Ukuran payload melebihi batas 256 KB.' }, 413, allowedOrigin);
      }

      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
        return jsonResponse({ error: 'Ukuran payload melebihi batas 256 KB.' }, 413, allowedOrigin);
      }

      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        return jsonResponse({ error: 'Format JSON tidak valid.' }, 400, allowedOrigin);
      }

      const validated = validateGenerateBody(parsedBody);
      if (typeof validated === 'string') {
        return jsonResponse({ error: validated }, 400, allowedOrigin);
      }

      const draft = await generateTailoredCoverLetter(validated, env.GEMINI_API_KEY);
      return jsonResponse({ draft }, 200, allowedOrigin);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan pada AI Agent.';
      let status = 500;
      if (/RESOURCE_EXHAUSTED|429/i.test(msg)) status = 429;
      else if (/API_KEY_INVALID|PERMISSION_DENIED|403|GEMINI_API_KEY|503|UNAVAILABLE|lonjakan/i.test(msg)) status = 503;
      else if (/400/i.test(msg)) status = 400;

      console.error('Worker cover letter generation error:', msg);
      return jsonResponse({ error: msg }, status, allowedOrigin);
    }
  },
};
