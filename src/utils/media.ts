export type ParsedMediaKind = 'image' | 'video-file' | 'youtube' | 'vimeo' | 'gdrive' | 'unknown';

export interface ParsedMedia {
  kind: ParsedMediaKind;
  src: string;
  originalUrl: string;
}

export function parseMediaUrl(rawUrl: string): ParsedMedia {
  const url = rawUrl.trim();
  if (!url) {
    return { kind: 'unknown', src: '', originalUrl: '' };
  }

  // YouTube
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  if (ytMatch && ytMatch[1]) {
    return {
      kind: 'youtube',
      src: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0`,
      originalUrl: url,
    };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      kind: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      originalUrl: url,
    };
  }

  // Google Drive preview
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return {
      kind: 'gdrive',
      src: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      originalUrl: url,
    };
  }

  const lower = url.toLowerCase().split('?')[0];
  if (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.mov') ||
    lower.endsWith('.m4v') ||
    lower.includes('portfolio%2fvideos%2f') ||
    lower.includes('/videos/')
  ) {
    return { kind: 'video-file', src: url, originalUrl: url };
  }

  if (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp') ||
    lower.endsWith('.gif') ||
    lower.endsWith('.avif') ||
    lower.includes('portfolio%2fimages%2f') ||
    lower.includes('/images/') ||
    url.startsWith('data:image/')
  ) {
    return { kind: 'image', src: url, originalUrl: url };
  }

  // Default external URL fallback to image if not explicitly video host
  return { kind: 'image', src: url, originalUrl: url };
}

export function isVideoMedia(url: string): boolean {
  const parsed = parseMediaUrl(url);
  return (
    parsed.kind === 'video-file' ||
    parsed.kind === 'youtube' ||
    parsed.kind === 'vimeo' ||
    parsed.kind === 'gdrive'
  );
}
