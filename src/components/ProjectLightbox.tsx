import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Film, Image as ImageIcon, X } from 'lucide-react';
import type { PortfolioItem } from '../types/portfolio';
import { isVideoMedia } from '../utils/media';
import { MediaPreview } from './MediaPreview';
import { ProjectVisual } from './ProjectVisual';

interface ProjectLightboxProps {
  item: PortfolioItem | null;
  onClose: () => void;
}

export function ProjectLightbox({ item, onClose }: ProjectLightboxProps) {
  const mediaList = useMemo(() => {
    if (!item) return [];
    const urls: string[] = [];
    if (item.videoUrl.trim()) urls.push(item.videoUrl.trim());
    if (item.coverImageUrl.trim()) urls.push(item.coverImageUrl.trim());
    for (const g of item.galleryUrls) {
      if (g.trim() && !urls.includes(g.trim())) urls.push(g.trim());
    }
    return urls;
  }, [item]);

  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    setActiveIdx(0);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const activeMedia = mediaList[activeIdx] || '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
            <span className="font-medium text-blue-700 truncate">{item.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums shrink-0">{item.period}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail proyek"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="aspect-video w-full bg-slate-950 relative">
          {activeMedia ? (
            <MediaPreview
              url={activeMedia}
              alt={`${item.title} — media ${activeIdx + 1}`}
              className="w-full h-full"
            />
          ) : (
            <ProjectVisual
              visualKey={item.visualKey}
              category={item.category}
              title={item.title}
            />
          )}

          {mediaList.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveIdx((prev) => (prev - 1 + mediaList.length) % mediaList.length)
                }
                aria-label="Media sebelumnya"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow hover:bg-white transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIdx((prev) => (prev + 1) % mediaList.length)}
                aria-label="Media berikutnya"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow hover:bg-white transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {mediaList.length > 1 && (
          <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
            {mediaList.map((url, idx) => {
              const video = isVideoMedia(url);
              return (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    idx === activeIdx
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {video ? (
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{video ? `Video ${idx + 1}` : `Foto ${idx + 1}`}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="p-6 sm:p-8 space-y-5 max-h-[45vh] overflow-y-auto">
          <div>
            <h2
              id="lightbox-title"
              className="text-2xl font-semibold text-slate-900 tracking-tight mb-2"
            >
              {item.title}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
              <span>{item.organization}</span>
              {item.impactMetric && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-blue-700">{item.impactMetric}</span>
                </>
              )}
            </div>
          </div>

          <div className="text-[15px] leading-relaxed text-slate-700 whitespace-pre-line">
            {item.description}
          </div>

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500">
              <span className="font-medium text-slate-700 mr-2">Perangkat & Metode:</span>
              {item.tools.join(' · ')}
            </div>
            {activeMedia && (
              <a
                href={activeMedia}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                <span>Buka Media Asli</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
