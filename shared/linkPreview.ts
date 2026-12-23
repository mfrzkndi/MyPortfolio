export interface LinkPreviewData {
  url: string;
  domain: string;
  title: string;
  description: string;
  siteName: string;
  imageUrl: string;
  faviconUrl: string;
  fetched: boolean;
}

const MAX_URL_LENGTH = 500;
const MAX_REDIRECTS = 3;
const MAX_HTML_BYTES = 65_536; // 64 KB
const FETCH_TIMEOUT_MS = 4500;
const CACHE_OK_TTL_MS = 30 * 60 * 1000;
const CACHE_FALLBACK_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 120;

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 30;
const ipHits = new Map<string, number[]>();

const previewCache = new Map<string, { data: LinkPreviewData; expiresAt: number }>();

export function checkPreviewRateLimit(clientKey: string): boolean {
  const key = clientKey || 'unknown';
  const now = Date.now();
  const prev = (ipHits.get(key) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    ipHits.set(key, prev);
    return false;
  }
  prev.push(now);
  ipHits.set(key, prev);
  if (ipHits.size > 500) {
    const oldestKey = ipHits.keys().next().value;
    if (oldestKey !== undefined) ipHits.delete(oldestKey);
  }
  return true;
}

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  const v4MappedMatch = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (v4MappedMatch) {
    return isPrivateOrReservedIp(v4MappedMatch[1]);
  }

  // IPv4 check
  const v4Parts = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4Parts) {
    const [a, b, c, d] = v4Parts.slice(1).map((n) => Number(n));
    if ([a, b, c, d].some((n) => n < 0 || n > 255)) return true;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local/metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 checks
  if (ip.includes(':')) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // unique local
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    if (ip.startsWith('ff')) return true; // multicast
    if (ip.startsWith('::ffff:')) return true; // hex-encoded mapped IPv4
    return false;
  }

  return true;
}

function isBlockedHostname(hostnameRaw: string): boolean {
  const hostname = hostnameRaw.trim().toLowerCase().replace(/\.+$/, '');
  if (!hostname) return true;
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return true;
  if (hostname.endsWith('.local') || hostname.endsWith('.internal')) return true;
  if (hostname.endsWith('.home.arpa')) return true;
  if (/^\d+$/.test(hostname)) return true; // decimal IPv4
  if (/^0x[0-9a-f]+$/i.test(hostname)) return true; // hex IPv4
  if (/^[0-9.]+$/.test(hostname) && isPrivateOrReservedIp(hostname)) return true;
  if (hostname.includes(':') || hostname.startsWith('[')) {
    return isPrivateOrReservedIp(hostname);
  }
  return false;
}

export function validateExternalPreviewUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return null;
  if (isBlockedHostname(parsed.hostname)) return null;
  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function getTagAttribute(tag: string, attrName: string): string {
  const regex = new RegExp(
    `\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>` + '`' + `]+))`,
    'i',
  );
  const match = tag.match(regex);
  if (!match) return '';
  return match[1] ?? match[2] ?? match[3] ?? '';
}

function extractMetaMap(html: string): {
  metas: Map<string, string>;
  titleTag: string;
  iconHref: string;
} {
  const metas = new Map<string, string>();
  const metaMatches = html.match(/<meta\b[^>]{0,600}>/gi) || [];
  for (const tag of metaMatches) {
    const key = (getTagAttribute(tag, 'property') || getTagAttribute(tag, 'name'))
      .trim()
      .toLowerCase();
    const content = getTagAttribute(tag, 'content').trim();
    if (key && content && !metas.has(key)) {
      metas.set(key, decodeHtmlEntities(content).slice(0, 400));
    }
  }

  const titleMatch = html.match(/<title\b[^>]*>([\s\S]{0,300}?)<\/title>/i);
  const titleTag = titleMatch ? decodeHtmlEntities(titleMatch[1]).slice(0, 200) : '';

  let iconHref = '';
  const linkMatches = html.match(/<link\b[^>]{0,600}>/gi) || [];
  for (const tag of linkMatches) {
    const rel = getTagAttribute(tag, 'rel').toLowerCase();
    if (/\b(?:shortcut\s+)?icon\b|\bapple-touch-icon\b/.test(rel)) {
      const href = getTagAttribute(tag, 'href').trim();
      if (href) {
        iconHref = href;
        break;
      }
    }
  }

  return { metas, titleTag, iconHref };
}

function resolveSafeAssetUrl(candidate: string, baseUrl: URL): string {
  if (!candidate) return '';
  if (/^(javascript|data|vbscript|file):/i.test(candidate.trim())) return '';
  try {
    const resolved = new URL(candidate, baseUrl);
    const checked = validateExternalPreviewUrl(resolved.toString());
    return checked ? checked.toString() : '';
  } catch {
    return '';
  }
}

function buildFallbackPreview(parsedUrl: URL): LinkPreviewData {
  const domain = parsedUrl.hostname.replace(/^www\./i, '');
  return {
    url: parsedUrl.toString(),
    domain,
    title: domain,
    description: '',
    siteName: domain,
    imageUrl: '',
    faviconUrl: '',
    fetched: false,
  };
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    return text.slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - total;
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        total += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

export async function fetchLinkPreview(
  rawUrl: string,
  options?: {
    assertPublicHost?: (hostname: string) => Promise<boolean>;
  },
): Promise<LinkPreviewData> {
  const initialUrl = validateExternalPreviewUrl(rawUrl);
  if (!initialUrl) {
    throw new Error('URL tidak valid atau tidak diizinkan.');
  }

  const cacheKey = initialUrl.toString();
  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let currentUrl = initialUrl;
    let finalResponse: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (options?.assertPublicHost) {
        const isSafe = await options.assertPublicHost(currentUrl.hostname);
        if (!isSafe) {
          throw new Error('Host tujuan tidak diizinkan.');
        }
      }

      const res = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PortfolioLinkPreview/1.0)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
          'Accept-Language': 'en-US,en;q=0.8,id;q=0.7',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        await res.body?.cancel().catch(() => {});
        if (!location || hop === MAX_REDIRECTS) {
          break;
        }
        const nextUrl = validateExternalPreviewUrl(new URL(location, currentUrl).toString());
        if (!nextUrl) {
          throw new Error('Redirect menuju URL yang tidak diizinkan.');
        }
        currentUrl = nextUrl;
        continue;
      }

      finalResponse = res;
      break;
    }

    if (!finalResponse || !finalResponse.ok) {
      await finalResponse?.body?.cancel().catch(() => {});
      const fallback = buildFallbackPreview(currentUrl);
      storeCache(cacheKey, fallback, CACHE_FALLBACK_TTL_MS);
      return fallback;
    }

    const contentType = (finalResponse.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      await finalResponse.body?.cancel().catch(() => {});
      const fallback = buildFallbackPreview(currentUrl);
      storeCache(cacheKey, fallback, CACHE_FALLBACK_TTL_MS);
      return fallback;
    }

    const html = await readLimitedText(finalResponse, MAX_HTML_BYTES);
    const { metas, titleTag, iconHref } = extractMetaMap(html);

    const domain = currentUrl.hostname.replace(/^www\./i, '');
    const title = (
      metas.get('og:title') ||
      metas.get('twitter:title') ||
      titleTag ||
      domain
    ).slice(0, 140);
    const description = (
      metas.get('og:description') ||
      metas.get('twitter:description') ||
      metas.get('description') ||
      ''
    ).slice(0, 240);
    const siteName = (metas.get('og:site_name') || domain).slice(0, 80);
    const imageUrl = resolveSafeAssetUrl(
      metas.get('og:image') || metas.get('twitter:image') || '',
      currentUrl,
    );
    const faviconUrl = resolveSafeAssetUrl(iconHref || '/favicon.ico', currentUrl);

    const data: LinkPreviewData = {
      url: currentUrl.toString(),
      domain,
      title,
      description,
      siteName,
      imageUrl,
      faviconUrl,
      fetched: true,
    };

    storeCache(cacheKey, data, CACHE_OK_TTL_MS);
    return data;
  } catch (err) {
    if (err instanceof Error && /tidak diizinkan|tidak valid/i.test(err.message)) {
      throw err;
    }
    const fallback = buildFallbackPreview(initialUrl);
    storeCache(cacheKey, fallback, CACHE_FALLBACK_TTL_MS);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

function storeCache(key: string, data: LinkPreviewData, ttlMs: number): void {
  if (previewCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey !== undefined) previewCache.delete(oldestKey);
  }
  previewCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}
