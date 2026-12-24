import type { Language } from './translations';

const CACHE_KEY_PREFIX = 'portfolio_auto_tr';
const CACHE_STORAGE_KEY = 'portfolio_auto_tr_v3';
const CACHE_MAX_ENTRIES = 450;
const API_COOLDOWN_MS = 60_000;
const REQUEST_TIMEOUT_MS = 8_000;
const MAX_CONCURRENCY = 4;
const MAX_CHUNK_CHARS = 400;

/**
 * Terms, acronyms, proper nouns, and brand names that must never be altered
 * by machine translation (longest phrases first).
 */
const PROTECTED_TERMS: ReadonlyArray<{
  pattern: RegExp;
  getReplacement: (matched: string, targetLang: Language) => string;
}> = [
  { pattern: /\bPT Pamapersada Nusantara\b/gi, getReplacement: (m) => m },
  { pattern: /\bUniversitas Muhammadiyah Surakarta\b/gi, getReplacement: (m) => m },
  { pattern: /\bKaltim Prima Coal\b/gi, getReplacement: (m) => m },
  { pattern: /\bManagement Science Dept\.?\s*PAMA\b/gi, getReplacement: (m) => m },
  { pattern: /\bExagama Merapi Sertifikasi\b/gi, getReplacement: (m) => m },
  { pattern: /\bSuggestion System ANNOVA(?:\s+\d{4})?\b/gi, getReplacement: (m) => m },
  { pattern: /\bSpeed Guidance Digital System\b/gi, getReplacement: (m) => m },
  { pattern: /\bAuto Dispatch System\b/gi, getReplacement: (m) => m },
  { pattern: /\bAuto Safety Campaigns?\b/gi, getReplacement: (m) => m },
  { pattern: /\bFatigue Alarm\b/gi, getReplacement: (m) => m },
  { pattern: /\bTailgating Alert\b/gi, getReplacement: (m) => m },
  { pattern: /\bPedayak East Pit\b/gi, getReplacement: (m) => m },
  { pattern: /\bANNOVA 17VERGENT(?:\s+\d{4})?\b/gi, getReplacement: (m) => m },
  { pattern: /\bQCC-Non Teknik\b/gi, getReplacement: (_, lang) => (lang === 'en' ? 'QCC-Non Technical' : 'QCC-Non Teknik') },
  { pattern: /\bQCC-Non Technical\b/gi, getReplacement: (_, lang) => (lang === 'id' ? 'QCC-Non Teknik' : 'QCC-Non Technical') },
  { pattern: /\bPotentially Acid Forming\b/gi, getReplacement: (m) => m },
  { pattern: /\bNon-Acid Forming\b/gi, getReplacement: (m) => m },
  { pattern: /\bSSRS ReportBuilder\b/gi, getReplacement: (m) => m },
  { pattern: /\bKPC Sangatta(?:\s+District)?\b/gi, getReplacement: (m) => m },
  { pattern: /\bValue Stream Mapping\b/gi, getReplacement: (m) => m },
  { pattern: /\bOperations Research\b/gi, getReplacement: (m) => m },
  { pattern: /\bOperation Research\b/gi, getReplacement: (m) => m },
  { pattern: /\bLean Management\b/gi, getReplacement: (m) => m },
  { pattern: /\bFleet Management\b/gi, getReplacement: (m) => m },
  { pattern: /\bAdobe Illustrator\b/gi, getReplacement: (m) => m },
  { pattern: /\bAdobe Photoshop\b/gi, getReplacement: (m) => m },
  { pattern: /\bAdobe Premiere\b/gi, getReplacement: (m) => m },
  { pattern: /\bAffinity Design\b/gi, getReplacement: (m) => m },
  { pattern: /\bMicrosoft Office\b/gi, getReplacement: (m) => m },
  { pattern: /\bApps Script\b/gi, getReplacement: (m) => m },
  { pattern: /\bSQL Server\b/gi, getReplacement: (m) => m },
  { pattern: /\bPower\s*BI\b/gi, getReplacement: () => 'Power BI' },
  { pattern: /\bPowerQuery\b/gi, getReplacement: () => 'PowerQuery' },
  { pattern: /\bJavaScript\b/gi, getReplacement: () => 'JavaScript' },
  { pattern: /\bVBScript\b/gi, getReplacement: () => 'VBScript' },
  { pattern: /\bISO\s*(?:9001|14001|45001)\b/gi, getReplacement: (m) => m },
  { pattern: /\bTOEP\s*\d+\b/gi, getReplacement: (m) => m },
  { pattern: /\bPAF\s*\/\s*NAF\b/g, getReplacement: () => 'PAF/NAF' },
  { pattern: /\bANNOVA\b/g, getReplacement: (m) => m },
  { pattern: /\bBNSP\b/g, getReplacement: (m) => m },
  { pattern: /\bKPCS\b/g, getReplacement: (m) => m },
  { pattern: /\bPAMA\b/g, getReplacement: (m) => m },
  { pattern: /\bKPC\b/g, getReplacement: (m) => m },
  { pattern: /\bUMS\b/g, getReplacement: (m) => m },
  { pattern: /\bPOP\b/g, getReplacement: (m) => m },
  { pattern: /\bQHSE\b/g, getReplacement: (m) => m },
  { pattern: /\bSMK3\b/g, getReplacement: (m) => m },
  { pattern: /\bHAZOP\b/g, getReplacement: (m) => m },
  { pattern: /\bMANRISK\b/g, getReplacement: (m) => m },
  { pattern: /\bBOW TIE\b/g, getReplacement: (m) => m },
  { pattern: /\bFMEA\b/g, getReplacement: (m) => m },
  { pattern: /\bPPIC\b/g, getReplacement: (m) => m },
  { pattern: /\bOPMC\b/g, getReplacement: (m) => m },
  { pattern: /\bReportBuilder\b/g, getReplacement: (m) => m },
  { pattern: /\bAdvizor\b/g, getReplacement: (m) => m },
  { pattern: /\bRevoU\b/g, getReplacement: (m) => m },
  { pattern: /\bCanva\b/g, getReplacement: (m) => m },
  { pattern: /\bPython\b/g, getReplacement: (m) => m },
  { pattern: /\bExcel\b/g, getReplacement: (m) => m },
  { pattern: /\bSQL\b/g, getReplacement: (m) => m },
  { pattern: /\bCAD\b/g, getReplacement: (m) => m },
  { pattern: /\bJSA\b/g, getReplacement: (m) => m },
  { pattern: /\bFTA\b/g, getReplacement: (m) => m },
  { pattern: /\bHTML\b/g, getReplacement: (m) => m },
  { pattern: /\bCSS\b/g, getReplacement: (m) => m },
  { pattern: /\bPAF\b/g, getReplacement: (m) => m },
  { pattern: /\bNAF\b/g, getReplacement: (m) => m },
  { pattern: /\bIPK\b/g, getReplacement: (_, lang) => (lang === 'en' ? 'GPA' : 'IPK') },
  { pattern: /\bGPA\b/g, getReplacement: (_, lang) => (lang === 'id' ? 'IPK' : 'GPA') },
  { pattern: /\bSangatta\b/gi, getReplacement: (m) => m },
  { pattern: /\bSurakarta\b/gi, getReplacement: (m) => m },
];

const ID_INDICATORS = new Set([
  'yang', 'dan', 'atau', 'untuk', 'dengan', 'dari', 'pada', 'ke', 'di',
  'sebagai', 'dalam', 'oleh', 'serta', 'melalui', 'berbasis', 'secara',
  'adalah', 'akan', 'agar', 'guna', 'hingga', 'sampai', 'sejak', 'selama',
  'tentang', 'terhadap', 'antara', 'hampir', 'lebih', 'kurang', 'sebesar',
  'mengubah', 'membangun', 'merancang', 'mengelola', 'mengoptimalkan',
  'meningkatkan', 'mengurangi', 'menurunkan', 'menghasilkan', 'memastikan',
  'menganalisis', 'merencanakan', 'mengimplementasikan', 'mengevaluasi',
  'mengembangkan', 'menggabungkan', 'memberikan', 'menyempurnakan',
  'mendorong', 'memperkuat', 'mempermudah', 'menggantikan', 'mempercepat',
  'mengintegrasikan', 'menerjemahkan', 'terampil', 'berfokus', 'berjalan',
  'berorientasi', 'terpilih', 'terpadu', 'terstruktur', 'otomatis', 'otomasi',
  'tahun', 'bulan', 'minggu', 'hari', 'sekarang', 'aktif',
  'pengalaman', 'pendidikan', 'sertifikasi', 'pelatihan', 'pencapaian',
  'prestasi', 'keahlian', 'kompetensi', 'keterampilan', 'pekerjaan',
  'ringkasan', 'deskripsi', 'portofolio', 'proyek', 'inisiatif',
  'pengawas', 'pertama', 'madya', 'utama', 'resmi', 'nasional', 'provinsi',
  'distrik', 'tingkat', 'bidang', 'jurusan', 'sarjana', 'lulusan',
  'teknik', 'industri', 'tambang', 'pertambangan', 'batubara', 'mineral',
  'operasi', 'operasional', 'riset', 'analisis', 'analitik', 'pelaporan',
  'manajemen', 'pengembangan', 'pengolahan', 'pencatatan', 'penilaian',
  'pemantauan', 'pengawasan', 'keselamatan', 'kecepatan', 'kelelahan',
  'armada', 'alat', 'berat', 'angkut', 'produksi', 'produktivitas',
  'efisiensi', 'akurasi', 'alokasi', 'pemetaan', 'geospasial', 'digitalisasi',
  'pengguna', 'kertas', 'harian', 'objektif', 'transparan', 'kumpulan',
  'dokumentasi', 'foto', 'video', 'kartu', 'detail', 'lengkap', 'singkat',
  'perangkat', 'metode', 'rekayasa', 'bahasa', 'inggris', 'menengah',
  'dasar', 'mahir', 'lanjutan', 'pemula', 'silakan', 'hubungi', 'terbuka',
  'diskusi', 'kolaborasi', 'peluang', 'profesional', 'lainnya', 'maupun',
  'kelola', 'tim', 'kerja', 'sama', 'pemecahan', 'masalah', 'kuat',
  'kutai', 'timur', 'barat', 'utara', 'selatan', 'tengah', 'kalimantan',
  'jawa', 'kabupaten', 'kota', 'juara', 'finalis', 'penghargaan', 'usaha',
  'kegiatan', 'perusahaan', 'keputusan', 'strategis', 'berdampak', 'ketika',
  'januari', 'februari', 'maret', 'mei', 'juni', 'juli', 'agustus', 'oktober',
  'desember', 'agu', 'okt', 'des', 'sekarang',
]);

const EN_INDICATORS = new Set([
  'the', 'and', 'or', 'for', 'with', 'from', 'into', 'onto', 'through',
  'using', 'based', 'across', 'between', 'among', 'within', 'during',
  'nearly', 'over', 'more', 'less', 'about', 'against', 'while', 'where',
  'is', 'are', 'was', 'were', 'has', 'have', 'had', 'will', 'can',
  'transforming', 'building', 'designing', 'managing', 'optimizing',
  'improving', 'reducing', 'increasing', 'delivering', 'ensuring',
  'analyzing', 'analysing', 'planning', 'implementing', 'evaluating',
  'developing', 'combining', 'providing', 'refining', 'strengthening',
  'accelerating', 'integrating', 'translating', 'enhancing', 'planned',
  'implemented', 'evaluated', 'developed', 'collaborated', 'optimized',
  'reduced', 'increased', 'enhanced', 'built', 'designed', 'improved',
  'years', 'year', 'months', 'month', 'weeks', 'days', 'present', 'active',
  'experience', 'education', 'certification', 'certifications', 'training',
  'courses', 'achievement', 'achievements', 'skills', 'competency', 'core',
  'summary', 'description', 'portfolio', 'projects', 'project', 'selected',
  'works', 'initiatives', 'supervisor', 'first', 'official', 'national',
  'provincial', 'district', 'level', 'field', 'bachelor', 'degree',
  'graduate', 'engineering', 'industrial', 'mining', 'coal', 'mineral',
  'operations', 'operation', 'operational', 'research', 'analysis',
  'analytics', 'reporting', 'management', 'development', 'processing',
  'recording', 'assessment', 'monitoring', 'safety', 'speed', 'fatigue',
  'fleet', 'heavy', 'equipment', 'haulage', 'production', 'productivity',
  'efficiency', 'accuracy', 'allocation', 'mapping', 'geospatial',
  'digitalization', 'paper', 'daily', 'objective', 'transparent',
  'documentation', 'click', 'card', 'details', 'full', 'tools', 'methods',
  'languages', 'english', 'indonesian', 'intermediate', 'advanced',
  'native', 'fluent', 'basic', 'beginner', 'reach', 'out', 'open',
  'discuss', 'collaboration', 'opportunities', 'professional', 'teams',
  'teamwork', 'problem', 'solving', 'strong', 'decisions', 'strategic',
  'impact', 'high', 'east', 'west', 'north', 'south', 'central', 'regency',
  'winner', 'finalist', 'award', 'honors', 'company', 'expert', 'awareness',
  'intro', 'statistics', 'programming', 'scripting', 'creative', 'office',
  'stack', 'january', 'february', 'march', 'april', 'may', 'june', 'july',
  'august', 'september', 'october', 'november', 'december', 'jan', 'feb',
  'mar', 'apr', 'aug', 'sep', 'oct', 'nov', 'dec',
]);

const memoryCache = new Map<string, string>();
let storageLoaded = false;
let cooldownUntil = 0;
const inflightRequests = new Map<string, Promise<string | null>>();

const queue: Array<() => void> = [];
let activeCount = 0;

function runQueued<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const exec = () => {
      activeCount++;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeCount--;
          const next = queue.shift();
          if (next) next();
        });
    };
    if (activeCount < MAX_CONCURRENCY) {
      exec();
    } else {
      queue.push(exec);
    }
  });
}

function normalizeCacheText(text: string): string {
  return text.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

export function makeTranslationCacheKey(text: string, targetLang: Language): string {
  return `${targetLang}:${normalizeCacheText(text)}`;
}

function purgeStorageTranslationKeys(includeCurrent: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (key.startsWith(CACHE_KEY_PREFIX) && (includeCurrent || key !== CACHE_STORAGE_KEY)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore restricted/private mode storage errors
  }
}

export function clearTranslationCache(): void {
  memoryCache.clear();
  inflightRequests.clear();
  cooldownUntil = 0;
  storageLoaded = true;
  purgeStorageTranslationKeys(true);
}

function ensureStorageLoaded(): void {
  if (storageLoaded) return;
  storageLoaded = true;
  if (typeof window === 'undefined') return;
  try {
    purgeStorageTranslationKeys(false);
    const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) {
          memoryCache.set(k, v);
        }
      }
    }
  } catch {
    // Ignore corrupt or blocked localStorage
  }
}

function persistCache(): void {
  if (typeof window === 'undefined') return;
  try {
    while (memoryCache.size > CACHE_MAX_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      memoryCache.delete(oldestKey);
    }
    const obj: Record<string, string> = {};
    for (const [k, v] of memoryCache.entries()) {
      obj[k] = v;
    }
    window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota/private mode storage errors
  }
}

export function getCachedTranslation(text: string, targetLang: Language): string | undefined {
  ensureStorageLoaded();
  const key = makeTranslationCacheKey(text, targetLang);
  return memoryCache.get(key);
}

export function getTranslationCacheSnapshot(): ReadonlyMap<string, string> {
  ensureStorageLoaded();
  return new Map(memoryCache);
}

function setCachedTranslation(text: string, targetLang: Language, translated: string): void {
  ensureStorageLoaded();
  const key = makeTranslationCacheKey(text, targetLang);
  memoryCache.delete(key);
  memoryCache.set(key, translated);
  persistCache();
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function protectTerms(
  input: string,
  targetLang: Language,
): { masked: string; tokens: string[]; residualLetters: number } {
  let working = input;
  const tokens: string[] = [];

  // Preserve Markdown links [Label](https://...) verbatim so names and URLs never break during translation
  working = working.replace(/\[[^\]\n]{1,120}\]\([^)\s]{1,500}\)/g, (matched) => {
    const idx = tokens.length;
    tokens.push(matched);
    return `_K${idx}_`;
  });

  // Preserve standalone http/https URLs verbatim
  working = working.replace(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/gi, (matched) => {
    const idx = tokens.length;
    tokens.push(matched);
    return `_K${idx}_`;
  });

  for (const rule of PROTECTED_TERMS) {
    working = working.replace(rule.pattern, (matched) => {
      const idx = tokens.length;
      tokens.push(rule.getReplacement(matched, targetLang));
      return `_K${idx}_`;
    });
  }

  // Preserve bracketed uppercase tags/codes verbatim (e.g. [DATAVERSE], [KPI-01], [ANALYTICS])
  working = working.replace(/\[([A-Z0-9._\-/]{2,32})\](?!\()/g, (matched, inner: string) => {
    if (ID_INDICATORS.has(inner.toLowerCase())) return matched;
    const idx = tokens.length;
    tokens.push(matched);
    return `_K${idx}_`;
  });

  // Also protect standalone ALL-CAPS acronyms of 2..6 chars (e.g. KPI, ROI, ERP, SOP)
  working = working.replace(/\b[A-Z]{2,6}\b/g, (matched) => {
    const idx = tokens.length;
    tokens.push(matched);
    return `_K${idx}_`;
  });

  const residual = working.replace(/_K\d+_/g, '').replace(/[^a-zA-Z]/g, '');
  return { masked: working, tokens, residualLetters: residual.length };
}

function restoreTerms(translated: string, tokens: string[]): string {
  let out = decodeHtmlEntities(translated);
  out = out.replace(/_\s*K\s*(\d+)\s*_/gi, (full, idxStr) => {
    const idx = Number(idxStr);
    return idx >= 0 && idx < tokens.length ? tokens[idx] : full;
  });
  return out.replace(/\s{2,}/g, ' ').trim();
}

function scoreLanguageIndicators(text: string): { idScore: number; enScore: number } {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let idScore = 0;
  let enScore = 0;

  for (const w of words) {
    if (ID_INDICATORS.has(w)) idScore += 2;
    else if (EN_INDICATORS.has(w)) enScore += 2;
    else if (/^(meng|meny|mem|men|ber|peng|peny|pem|pen|ter|ke)[a-z]{4,}$/.test(w)) {
      idScore += 1;
    } else if (/^[a-z]{4,}(kan|nya)$/.test(w)) {
      idScore += 1;
    }
  }

  return { idScore, enScore };
}

export function shouldAutoTranslate(text: string, targetLang: Language): boolean {
  // Default site/admin data is Indonesian with intentional English/mixed terms;
  // never auto-translate English text back into Indonesian.
  if (targetLang === 'id') return false;

  const trimmed = normalizeCacheText(text);
  if (trimmed.length < 3) return false;

  // Skip URLs, emails, phone strings, pure numbers, credential codes
  if (/^https?:\/\//i.test(trimmed)) return false;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  if (/^[+\d\s().\-/:%×~]+$/.test(trimmed)) return false;
  if (/^No\.?\s*[\d\s./-]+$/i.test(trimmed)) return false;

  // Skip standalone bracketed tags (e.g. [DATAVERSE]) or single ALL-CAPS brand/label tokens
  if (/^\[[^\]\n]+\]$/.test(trimmed) && scoreLanguageIndicators(trimmed).idScore === 0) {
    return false;
  }
  if (/^[A-Z][A-Z0-9._-]{1,}$/.test(trimmed) && !ID_INDICATORS.has(trimmed.toLowerCase())) {
    return false;
  }

  // Check if everything in the string is already covered by protected glossary/acronyms
  const { residualLetters } = protectTerms(trimmed, targetLang);
  if (residualLetters < 3) return false;

  const { idScore, enScore } = scoreLanguageIndicators(trimmed);

  // If any Indonesian word/affix is present (even in mixed ID/EN text), translate to English
  if (idScore > 0) return true;

  // Purely English phrases should stay intact without calling the translation API
  if (enScore >= 2) return false;

  return true;
}

function splitLongLine(line: string): string[] {
  if (line.length <= MAX_CHUNK_CHARS) return [line];

  const sentences = line.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= MAX_CHUNK_CHARS) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);

  // Hard split if a single sentence still exceeds MAX_CHUNK_CHARS
  const safeChunks: string[] = [];
  for (const chunk of chunks) {
    if (chunk.length <= MAX_CHUNK_CHARS) {
      safeChunks.push(chunk);
      continue;
    }
    const words = chunk.split(/\s+/);
    let buf = '';
    for (const word of words) {
      if (!buf) buf = word;
      else if (buf.length + 1 + word.length <= MAX_CHUNK_CHARS) buf = `${buf} ${word}`;
      else {
        safeChunks.push(buf);
        buf = word;
      }
    }
    if (buf) safeChunks.push(buf);
  }
  return safeChunks;
}

async function fetchMyMemoryChunk(
  chunk: string,
  sourceLang: Language,
  targetLang: Language,
): Promise<string | null> {
  if (Date.now() < cooldownUntil) return null;

  const { masked, tokens, residualLetters } = protectTerms(chunk, targetLang);
  if (residualLetters < 2) {
    return restoreTerms(masked, tokens);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const params = new URLSearchParams({
      q: masked,
      langpair: `${sourceLang}|${targetLang}`,
    });
    const res = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`, {
      signal: controller.signal,
    });

    if (res.status === 429) {
      cooldownUntil = Date.now() + API_COOLDOWN_MS;
      return null;
    }
    if (!res.ok) return null;

    const json = (await res.json()) as {
      responseStatus?: number;
      quotaFinished?: boolean;
      responseData?: { translatedText?: string };
    };

    if (json.quotaFinished) {
      cooldownUntil = Date.now() + API_COOLDOWN_MS * 10;
      return null;
    }

    if (json.responseStatus !== 200 || !json.responseData?.translatedText) {
      return null;
    }

    const translated = restoreTerms(json.responseData.translatedText, tokens);
    // Reject obvious error messages from API
    if (/^(MYMEMORY WARNING|PLEASE SELECT|INVALID LANGUAGE)/i.test(translated)) {
      return null;
    }
    return translated;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function translateSingleLine(
  line: string,
  targetLang: Language,
): Promise<string | null> {
  const cached = getCachedTranslation(line, targetLang);
  if (cached !== undefined) return cached;

  if (!shouldAutoTranslate(line, targetLang)) {
    return line;
  }

  const key = makeTranslationCacheKey(line, targetLang);
  const existing = inflightRequests.get(key);
  if (existing) return existing;

  const sourceLang: Language = targetLang === 'en' ? 'id' : 'en';

  const task = runQueued(async () => {
    const chunks = splitLongLine(line.trim());
    const results: string[] = [];

    for (const chunk of chunks) {
      const translated = await fetchMyMemoryChunk(chunk, sourceLang, targetLang);
      if (!translated) {
        return null;
      }
      results.push(translated);
    }

    const joined = results.join(' ').trim();
    if (joined) {
      setCachedTranslation(line, targetLang, joined);
      return joined;
    }
    return null;
  }).finally(() => {
    inflightRequests.delete(key);
  });

  inflightRequests.set(key, task);
  return task;
}

/**
 * Translates an arbitrary string (supporting multi-line bullets/paragraphs)
 * and persists results in localStorage. Returns null if API is unavailable.
 */
export async function translateDynamicText(
  text: string,
  targetLang: Language,
): Promise<string | null> {
  if (targetLang === 'id') return text;

  const fullCached = getCachedTranslation(text, targetLang);
  if (fullCached !== undefined) return fullCached;

  if (!text.includes('\n')) {
    return translateSingleLine(text, targetLang);
  }

  const lines = text.split('\n');
  const translatedLines = await Promise.all(
    lines.map(async (line) => {
      if (!line.trim()) return line;
      if (!shouldAutoTranslate(line, targetLang)) return line;
      const res = await translateSingleLine(line, targetLang);
      return res ?? line;
    }),
  );

  const joined = translatedLines.join('\n');
  if (joined !== text) {
    setCachedTranslation(text, targetLang, joined);
  }
  return joined;
}
