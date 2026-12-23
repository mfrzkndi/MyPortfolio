import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Globe, Link2 } from 'lucide-react';
import type { Language } from '../i18n/translations';
import {
  extractDomainLabel,
  getPlatformHint,
  normalizeExternalWebsiteUrl,
  parseRichTextLinks,
} from '../utils/richLinks';

interface LinkPreviewMeta {
  url: string;
  domain: string;
  title: string;
  description: string;
  siteName: string;
  imageUrl: string;
  faviconUrl: string;
  fetched: boolean;
}

interface ActiveHoverState {
  href: string;
  label: string;
  rect: DOMRect;
}

const previewClientCache = new Map<string, LinkPreviewMeta>();
const inflightPreviewRequests = new Map<string, Promise<LinkPreviewMeta | null>>();

function getLinkPreviewEndpoint(targetUrl: string): string {
  const configuredBase = (import.meta.env.VITE_AI_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  const query = `url=${encodeURIComponent(targetUrl)}`;
  return configuredBase
    ? `${configuredBase}/api/link-preview?${query}`
    : `/api/link-preview?${query}`;
}

async function fetchClientLinkPreview(targetUrl: string): Promise<LinkPreviewMeta | null> {
  const cached = previewClientCache.get(targetUrl);
  if (cached) return cached;

  const inflight = inflightPreviewRequests.get(targetUrl);
  if (inflight) return inflight;

  const task = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(getLinkPreviewEndpoint(targetUrl), {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return null;
      const json = (await res.json()) as { preview?: LinkPreviewMeta };
      if (!json.preview) return null;
      const safeImage = normalizeExternalWebsiteUrl(json.preview.imageUrl || '');
      const safeFavicon = normalizeExternalWebsiteUrl(json.preview.faviconUrl || '');
      const normalized: LinkPreviewMeta = {
        ...json.preview,
        imageUrl: safeImage,
        faviconUrl: safeFavicon,
      };
      previewClientCache.set(targetUrl, normalized);
      return normalized;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
      inflightPreviewRequests.delete(targetUrl);
    }
  })();

  inflightPreviewRequests.set(targetUrl, task);
  return task;
}

interface LinkPreviewCardProps {
  hover: ActiveHoverState;
  lang: Language;
  onCardMouseEnter: () => void;
  onCardMouseLeave: () => void;
}

function LinkPreviewCard({
  hover,
  lang,
  onCardMouseEnter,
  onCardMouseLeave,
}: LinkPreviewCardProps) {
  const [meta, setMeta] = useState<LinkPreviewMeta | null>(
    () => previewClientCache.get(hover.href) ?? null,
  );
  const [loading, setLoading] = useState(() => !previewClientCache.has(hover.href));
  const [imgFailed, setImgFailed] = useState(false);
  const [faviconFailed, setFaviconFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setImgFailed(false);
    setFaviconFailed(false);

    const existing = previewClientCache.get(hover.href);
    if (existing) {
      setMeta(existing);
      setLoading(false);
      return;
    }

    setMeta(null);
    setLoading(true);
    void fetchClientLinkPreview(hover.href).then((result) => {
      if (!active) return;
      setMeta(result);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [hover.href]);

  const cardWidth = 316;
  const viewportPad = 12;
  const estimatedHeight = meta?.imageUrl && !imgFailed ? 260 : 148;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;

  const showAbove =
    hover.rect.bottom + estimatedHeight + viewportPad > vh &&
    hover.rect.top > estimatedHeight + viewportPad;

  const top = showAbove
    ? Math.max(viewportPad, hover.rect.top - 10)
    : Math.min(vh - viewportPad - 80, hover.rect.bottom + 10);

  const left = Math.max(
    viewportPad,
    Math.min(vw - cardWidth - viewportPad, hover.rect.left + hover.rect.width / 2 - cardWidth / 2),
  );

  const domain = meta?.domain || extractDomainLabel(hover.href);
  const platformHint = getPlatformHint(hover.href, lang);
  const displayTitle =
    meta?.fetched && meta.title && meta.title !== domain
      ? meta.title
      : hover.label && hover.label !== hover.href
        ? hover.label
        : platformHint;

  const displayDescription =
    meta?.fetched && meta.description
      ? meta.description
      : lang === 'id'
        ? `Kunjungi ${platformHint.toLowerCase()} di ${domain} untuk melihat profil, proyek, atau informasi selengkapnya.`
        : `Visit this ${platformHint.toLowerCase()} at ${domain} to view their profile, projects, and details.`;

  const displayUrl = hover.href.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');

  return createPortal(
    <div
      role="tooltip"
      onMouseEnter={onCardMouseEnter}
      onMouseLeave={onCardMouseLeave}
      style={{
        position: 'fixed',
        top: `${top}px`,
        left: `${left}px`,
        width: `${Math.min(cardWidth, vw - viewportPad * 2)}px`,
        transform: showAbove ? 'translateY(-100%)' : 'translateY(0)',
      }}
      className="z-[90] pointer-events-auto"
    >
      <a
        href={hover.href}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-xl overflow-hidden bg-white dark:bg-[#0e1529] border border-slate-200 dark:border-slate-700/90 shadow-2xl transition-colors hover:border-blue-500/70 dark:hover:border-lime-400/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {meta?.imageUrl && !imgFailed && (
          <div className="w-full h-32 bg-slate-100 dark:bg-slate-900 overflow-hidden border-b border-slate-200 dark:border-slate-800">
            <img
              src={meta.imageUrl}
              alt={displayTitle}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {meta?.faviconUrl && !faviconFailed ? (
                <img
                  src={meta.faviconUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setFaviconFailed(true)}
                  className="w-4 h-4 rounded-sm shrink-0 object-contain"
                />
              ) : (
                <span className="w-5 h-5 rounded-md bg-blue-50 dark:bg-lime-400/10 text-blue-700 dark:text-lime-400 flex items-center justify-center shrink-0">
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              )}
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {meta?.siteName && meta.siteName !== displayTitle ? meta.siteName : domain}
              </span>
            </div>
            <ExternalLink
              className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0"
              aria-hidden="true"
            />
          </div>

          {loading ? (
            <div className="space-y-1.5 py-0.5">
              <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                {displayTitle}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                {displayDescription}
              </p>
            </div>
          )}

          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-mono text-blue-700 dark:text-lime-400 truncate">
              {displayUrl}
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
              {lang === 'id' ? 'Buka' : 'Open'}
            </span>
          </div>
        </div>
      </a>
    </div>,
    document.body,
  );
}

interface RichTextWithLinkPreviewProps {
  text: string;
  lang: Language;
  className?: string;
}

export function RichTextWithLinkPreview({
  text,
  lang,
  className = '',
}: RichTextWithLinkPreviewProps) {
  const tokens = useMemo(() => parseRichTextLinks(text), [text]);
  const [activeHover, setActiveHover] = useState<ActiveHoverState | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setActiveHover(null);
      closeTimerRef.current = null;
    }, 160);
  }, []);

  const openForElement = useCallback(
    (el: HTMLElement, href: string, label: string, immediate = false) => {
      clearTimers();
      const show = () => {
        setActiveHover({
          href,
          label,
          rect: el.getBoundingClientRect(),
        });
      };
      if (immediate) {
        show();
      } else {
        openTimerRef.current = window.setTimeout(() => {
          show();
          openTimerRef.current = null;
        }, 160);
      }
    },
    [clearTimers],
  );

  useEffect(() => {
    if (!activeHover) return;
    const closeImmediately = () => {
      clearTimers();
      setActiveHover(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeImmediately();
    };
    window.addEventListener('scroll', closeImmediately, true);
    window.addEventListener('resize', closeImmediately);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', closeImmediately, true);
      window.removeEventListener('resize', closeImmediately);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeHover, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const handleMouseEnter = (
    e: MouseEvent<HTMLAnchorElement>,
    href: string,
    label: string,
  ) => {
    openForElement(e.currentTarget, href, label, Boolean(activeHover));
  };

  const handleFocus = (
    e: FocusEvent<HTMLAnchorElement>,
    href: string,
    label: string,
  ) => {
    openForElement(e.currentTarget, href, label, true);
  };

  return (
    <>
      <span className={className}>
        {tokens.map((token, idx) => {
          if (token.type === 'link' && token.href) {
            return (
              <a
                key={`${token.href}-${idx}`}
                href={token.href}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={(e) => handleMouseEnter(e, token.href!, token.text)}
                onMouseLeave={scheduleClose}
                onFocus={(e) => handleFocus(e, token.href!, token.text)}
                onBlur={scheduleClose}
                className="inline-flex items-baseline gap-1 font-medium text-blue-700 dark:text-lime-400 underline underline-offset-2 decoration-blue-600/45 dark:decoration-lime-400/50 hover:text-blue-800 dark:hover:text-lime-300 hover:decoration-current transition-colors rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <span>{token.text}</span>
                <Link2 className="w-3 h-3 self-center opacity-70 shrink-0" aria-hidden="true" />
              </a>
            );
          }
          return <span key={idx}>{token.text}</span>;
        })}
      </span>

      {activeHover && (
        <LinkPreviewCard
          hover={activeHover}
          lang={lang}
          onCardMouseEnter={clearTimers}
          onCardMouseLeave={scheduleClose}
        />
      )}
    </>
  );
}
