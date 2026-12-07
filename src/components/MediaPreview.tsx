import { useEffect, useState } from 'react';
import { Film, ImageOff } from 'lucide-react';
import { parseMediaUrl } from '../utils/media';

interface MediaPreviewProps {
  url: string;
  alt: string;
  className?: string;
  compact?: boolean;
  objectFit?: 'cover' | 'contain';
  objectPosition?: 'center' | 'top' | 'bottom';
}

export function MediaPreview({
  url,
  alt,
  className = 'w-full h-full',
  compact = false,
  objectFit = 'cover',
  objectPosition = 'center',
}: MediaPreviewProps) {
  const [imgError, setImgError] = useState(false);
  const parsed = parseMediaUrl(url);

  useEffect(() => {
    setImgError(false);
  }, [url]);

  if (!url || parsed.kind === 'unknown') {
    return null;
  }

  if (parsed.kind === 'youtube' || parsed.kind === 'vimeo' || parsed.kind === 'gdrive') {
    if (compact) {
      return (
        <div className={`${className} bg-slate-900 text-white flex flex-col items-center justify-center p-4 gap-2`}>
          <Film className="w-8 h-8 text-blue-400" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-200 text-center line-clamp-2">
            Video ({parsed.kind === 'youtube' ? 'YouTube' : parsed.kind === 'vimeo' ? 'Vimeo' : 'Google Drive'})
          </span>
        </div>
      );
    }
    return (
      <div className={`${className} bg-black relative overflow-hidden`}>
        <iframe
          src={parsed.src}
          title={alt}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (parsed.kind === 'video-file') {
    return (
      <div className={`${className} bg-black relative overflow-hidden flex items-center justify-center`}>
        <video
          src={parsed.src}
          controls={!compact}
          muted={compact}
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (imgError) {
    return (
      <div className={`${className} bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex flex-col items-center justify-center p-4 gap-2 border border-slate-200 dark:border-slate-700`}>
        <ImageOff className="w-6 h-6 text-slate-400" aria-hidden="true" />
        <span className="text-xs text-center line-clamp-2">{alt}</span>
      </div>
    );
  }

  const posClass =
    objectPosition === 'top'
      ? 'object-top'
      : objectPosition === 'bottom'
        ? 'object-bottom'
        : 'object-center';

  const fitClass =
    objectFit === 'contain'
      ? `object-contain ${objectPosition === 'center' ? 'object-bottom' : posClass}`
      : `object-cover ${posClass}`;

  return (
    <img
      src={parsed.src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${className} ${fitClass}`}
      loading="lazy"
    />
  );
}
