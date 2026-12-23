import { normalizeSafeHttpUrl } from './coverLetterExporter';

export interface RichTextToken {
  type: 'text' | 'link';
  text: string;
  href?: string;
}

const RICH_LINK_REGEX =
  /\[([^\]\n]{1,120})\]\(([^)\s]{1,500})\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/g;

export function normalizeExternalWebsiteUrl(raw: string): string {
  return normalizeSafeHttpUrl(raw);
}

export function stripMarkdownLinks(text: string): string {
  return text.replace(/\[([^\]\n]{1,120})\]\(([^)\s]{1,500})\)/g, '$1');
}

export function extractDomainLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export function getPlatformHint(url: string, lang: 'id' | 'en'): string {
  const domain = extractDomainLabel(url).toLowerCase();
  if (domain.includes('linkedin.com')) {
    return lang === 'id' ? 'Profil LinkedIn' : 'LinkedIn Profile';
  }
  if (domain.includes('github.com')) {
    return lang === 'id' ? 'Profil / Repositori GitHub' : 'GitHub Profile / Repository';
  }
  if (domain.includes('instagram.com')) {
    return lang === 'id' ? 'Profil Instagram' : 'Instagram Profile';
  }
  if (domain.includes('x.com') || domain.includes('twitter.com')) {
    return lang === 'id' ? 'Profil X / Twitter' : 'X / Twitter Profile';
  }
  if (domain.includes('youtube.com') || domain.includes('youtu.be')) {
    return lang === 'id' ? 'Kanal / Video YouTube' : 'YouTube Channel / Video';
  }
  if (domain.includes('behance.net') || domain.includes('dribbble.com')) {
    return lang === 'id' ? 'Portofolio Desain' : 'Design Portfolio';
  }
  if (domain.includes('medium.com') || domain.includes('notion.site')) {
    return lang === 'id' ? 'Artikel / Dokumentasi' : 'Article / Documentation';
  }
  if (domain.includes('github.io')) {
    return lang === 'id' ? 'Website Portofolio' : 'Portfolio Website';
  }
  return lang === 'id' ? 'Website Eksternal' : 'External Website';
}

export function parseRichTextLinks(raw: string): RichTextToken[] {
  if (!raw) return [];
  const tokens: RichTextToken[] = [];
  let lastIndex = 0;

  RICH_LINK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = RICH_LINK_REGEX.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: 'text',
        text: raw.slice(lastIndex, match.index),
      });
    }

    const mdLabel = match[1];
    const mdRawUrl = match[2];
    const bareUrl = match[3];

    if (mdLabel && mdRawUrl) {
      const safeHref = normalizeExternalWebsiteUrl(mdRawUrl);
      if (safeHref) {
        tokens.push({
          type: 'link',
          text: mdLabel.trim(),
          href: safeHref,
        });
      } else {
        tokens.push({ type: 'text', text: mdLabel });
      }
    } else if (bareUrl) {
      const safeHref = normalizeExternalWebsiteUrl(bareUrl);
      if (safeHref) {
        tokens.push({
          type: 'link',
          text: bareUrl,
          href: safeHref,
        });
      } else {
        tokens.push({ type: 'text', text: bareUrl });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < raw.length) {
    tokens.push({
      type: 'text',
      text: raw.slice(lastIndex),
    });
  }

  return tokens;
}
