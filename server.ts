import 'dotenv/config';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import {
  checkSlidingWindowRateLimit,
  generateTailoredCoverLetter,
  validateGenerateBody,
  verifyFirebaseAdminToken,
  type FirebaseRuntimeConfig,
  type VerifiedTokenClaims,
} from './shared/coverLetterAgent.ts';
import {
  checkPreviewRateLimit,
  fetchLinkPreview,
  isPrivateOrReservedIp,
} from './shared/linkPreview.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function loadFirebaseConfig(): FirebaseRuntimeConfig {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  return JSON.parse(raw) as FirebaseRuntimeConfig;
}

const firebaseConfig = loadFirebaseConfig();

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
        claims = await verifyFirebaseAdminToken(tokenMatch[1].trim(), firebaseConfig);
      } catch (authErr) {
        const msg = authErr instanceof Error ? authErr.message : 'Sesi admin tidak valid.';
        const status = msg.toLowerCase().includes('forbidden') ? 403 : 401;
        res.status(status).json({ error: msg });
        return;
      }

      if (!checkSlidingWindowRateLimit(claims.uid)) {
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

      const draft = await generateTailoredCoverLetter(validated, process.env.GEMINI_API_KEY);
      res.status(200).json({ draft });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan pada AI Agent.';
      let status = 500;
      if (/RESOURCE_EXHAUSTED|429/i.test(msg)) status = 429;
      else if (/API_KEY_INVALID|PERMISSION_DENIED|403|GEMINI_API_KEY|503|UNAVAILABLE|lonjakan/i.test(msg)) status = 503;
      else if (/400/i.test(msg)) status = 400;

      console.error('Cover letter generation error:', msg);
      res.status(status).json({ error: msg });
    }
  });

  app.get('/api/link-preview', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    if (!checkPreviewRateLimit(clientIp)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan pratinjau tautan.' });
      return;
    }

    try {
      const preview = await fetchLinkPreview(rawUrl, {
        assertPublicHost: async (hostname: string) => {
          try {
            const records = await dns.lookup(hostname, { all: true, verbatim: true });
            if (!records.length) return false;
            return records.every((rec) => !isPrivateOrReservedIp(rec.address));
          } catch {
            return false;
          }
        },
      });
      res.setHeader('Cache-Control', preview.fetched ? 'public, max-age=1800' : 'public, max-age=300');
      res.status(200).json({ preview });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat pratinjau tautan.';
      res.status(400).json({ error: msg });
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
