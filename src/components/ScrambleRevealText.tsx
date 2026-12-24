import { useEffect, useMemo, useRef, useState } from 'react';
import {
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from 'motion/react';
import type { ThemeMode } from '../i18n/translations';

const NARROW_UPPER_GLYPHS = 'I1|![]';
const WIDE_UPPER_GLYPHS = 'MW@#%&';
const STANDARD_UPPER_GLYPHS = 'ABCDEFGHJKNPQRSTUVXYZ23456789#%{}[]';

const NARROW_LOWER_GLYPHS = 'iljtfr';
const WIDE_LOWER_GLYPHS = 'mw';
const STANDARD_LOWER_GLYPHS = 'cegnosuvxz';

function hashIndex(seed: number, salt: number): number {
  let x = (seed + 1) * 374761393 + (salt + 1) * 668265263;
  x = (x ^ (x >> 13)) * 1274126177;
  return Math.abs(x ^ (x >> 16));
}

function getBottomProximityBoost(el: HTMLElement | null): number {
  if (!el || typeof window === 'undefined') return 0;
  const doc = document.documentElement;
  const scrollable = Math.max(0, doc.scrollHeight - window.innerHeight);
  if (scrollable <= 0) return 1;
  const remaining = Math.max(0, scrollable - window.scrollY);
  if (remaining > 200) return 0;
  const rect = el.getBoundingClientRect();
  if (rect.top >= window.innerHeight - 12) return 0;
  return Math.max(0, Math.min(1, 1 - remaining / 200));
}

function getScrambledChar(
  original: string,
  index: number,
  step: number,
): string {
  if (/\s/.test(original)) return original;
  // Preserve structural punctuation & separators cleanly
  if ('[]·:.,;-()&/'.includes(original)) {
    return original;
  }
  const h = hashIndex(index, step);

  if (original >= 'a' && original <= 'z') {
    if (NARROW_LOWER_GLYPHS.includes(original)) {
      return NARROW_LOWER_GLYPHS[h % NARROW_LOWER_GLYPHS.length];
    }
    if (WIDE_LOWER_GLYPHS.includes(original)) {
      return WIDE_LOWER_GLYPHS[h % WIDE_LOWER_GLYPHS.length];
    }
    return STANDARD_LOWER_GLYPHS[h % STANDARD_LOWER_GLYPHS.length];
  }

  if ('I1|!'.includes(original)) {
    return NARROW_UPPER_GLYPHS[h % NARROW_UPPER_GLYPHS.length];
  }
  if ('MW@%&'.includes(original)) {
    return WIDE_UPPER_GLYPHS[h % WIDE_UPPER_GLYPHS.length];
  }
  return STANDARD_UPPER_GLYPHS[h % STANDARD_UPPER_GLYPHS.length];
}

export interface ScrambleRevealTextProps {
  text: string;
  as?: 'span' | 'p' | 'h2' | 'h3';
  className?: string;
  mode?: 'scroll' | 'mount';
  durationMs?: number;
  enableParticles?: boolean;
  particleTone?: 'auto' | 'light';
  resolvedClassName?: string;
  scrambledClassName?: string;
  startOffset?: string;
  endOffset?: string;
  controlledProgress?: number;
}

/**
 * Scroll-progress-driven or mount-driven left-to-right decoding / scramble reveal.
 * Unresolved characters cycle through muted cipher glyphs while resolved
 * characters lock cleanly into high-contrast typography.
 */
export function ScrambleRevealText({
  text,
  as = 'span',
  className = '',
  mode = 'scroll',
  durationMs = 900,
  enableParticles = false,
  particleTone = 'auto',
  resolvedClassName = '',
  scrambledClassName = 'text-slate-400/65 dark:text-slate-500/70',
  startOffset = 'start 95%',
  endOffset = 'start 72%',
  controlledProgress,
}: ScrambleRevealTextProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [progress, setProgress] = useState<number>(() => {
    if (prefersReducedMotion) return 1;
    return 0;
  });

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: [startOffset as 'start 95%', endOffset as 'start 72%'],
  });

  // Sync initial scroll progress & guarantee clean 100% completion near page bottom
  useEffect(() => {
    if (controlledProgress !== undefined) {
      return;
    }
    if (prefersReducedMotion) {
      setProgress(1);
      return;
    }

    if (mode === 'mount') {
      setProgress(0);
      let frameId = 0;
      const delay = 140;
      const start = performance.now() + delay;
      const tick = (now: number) => {
        const elapsed = Math.max(0, now - start);
        const t = Math.min(1, elapsed / durationMs);
        // Gentle steady curve so characters resolve noticeably across full duration
        const eased = 1 - Math.pow(1 - t, 1.45);
        setProgress(eased);
        if (t < 1) {
          frameId = requestAnimationFrame(tick);
        }
      };
      frameId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frameId);
    }

    const syncInitial = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const startY = vh * 0.95;
      const endY = vh * 0.72;
      let raw = 0;
      if (rect.top <= endY) {
        raw = 1;
      } else if (rect.top < startY) {
        raw = (startY - rect.top) / Math.max(1, startY - endY);
      }
      const boost = getBottomProximityBoost(el);
      setProgress(Math.max(0, Math.min(1, Math.max(raw, boost))));
    };

    const syncOnScroll = () => {
      const latest = scrollYProgress.get();
      const boost = getBottomProximityBoost(containerRef.current);
      setProgress(Math.max(0, Math.min(1, Math.max(latest, boost))));
    };

    syncInitial();
    window.addEventListener('scroll', syncOnScroll, { passive: true });
    window.addEventListener('resize', syncOnScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', syncOnScroll);
      window.removeEventListener('resize', syncOnScroll);
    };
  }, [controlledProgress, durationMs, mode, prefersReducedMotion, scrollYProgress, text]);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (controlledProgress !== undefined || prefersReducedMotion || mode !== 'scroll') return;
    const boost = getBottomProximityBoost(containerRef.current);
    setProgress(Math.max(0, Math.min(1, Math.max(latest, boost))));
  });

  const effectiveProgress = prefersReducedMotion
    ? 1
    : controlledProgress !== undefined
      ? Math.max(0, Math.min(1, controlledProgress))
      : progress;

  // Optional crisp frontier stipple particle shimmer
  useEffect(() => {
    if (!enableParticles || prefersReducedMotion) return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const padX = 28;
    const padY = 18;
    const width = container.offsetWidth;
    const height = container.offsetHeight;
    if (width <= 0 || height <= 0) return;

    const cw = width + padX * 2;
    const ch = height + padY * 2;

    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);

    // Particles appear actively during decoding (0.03 .. 0.95)
    if (effectiveProgress <= 0.03 || effectiveProgress >= 0.96) return;

    const useLightParticles =
      particleTone === 'light' || document.documentElement.classList.contains('dark');
    const frontierX = padX + effectiveProgress * width;
    const spreadX = Math.max(84, width * 0.38);
    const count = 68;

    for (let i = 0; i < count; i++) {
      const h1 = hashIndex(i, Math.floor(effectiveProgress * 48));
      const h2 = hashIndex(i + 97, Math.floor(effectiveProgress * 24));
      const offsetRatio = ((h1 % 1000) / 1000 - 0.5) * 2;
      const px = frontierX + offsetRatio * spreadX;
      if (px < 0 || px > cw) continue;

      const pyNorm = (h2 % 1000) / 1000;
      const py = pyNorm * ch;
      const verticalFade = Math.sin(pyNorm * Math.PI);
      const distNorm = Math.abs(px - frontierX) / spreadX;
      const alpha = Math.max(
        0.02,
        (1 - distNorm) * verticalFade * (1 - Math.abs(effectiveProgress - 0.5) * 0.65),
      );
      const size = h1 % 3 === 0 ? 2 : 1.4;

      if (i % 5 === 0) {
        ctx.fillStyle = useLightParticles
          ? `rgba(163, 230, 53, ${alpha.toFixed(2)})`
          : `rgba(37, 99, 235, ${alpha.toFixed(2)})`;
      } else {
        ctx.fillStyle = useLightParticles
          ? `rgba(248, 250, 252, ${(alpha * 0.85).toFixed(2)})`
          : `rgba(15, 23, 42, ${(alpha * 0.7).toFixed(2)})`;
      }
      ctx.fillRect(px, py, size, size);
    }
  }, [effectiveProgress, enableParticles, particleTone, prefersReducedMotion, text]);

  const tokens = useMemo(() => text.split(/(\s+)/), [text]);
  const totalChars = text.length;
  const resolvedCount = prefersReducedMotion || effectiveProgress >= 0.95
    ? totalChars
    : Math.floor(effectiveProgress * totalChars);
  const scrambleStep = Math.floor(effectiveProgress * 44);

  const Tag = as;
  const displayClass = as === 'span' ? 'inline-block' : 'block w-full';
  let runningIndex = 0;

  return (
    <Tag
      ref={containerRef as never}
      aria-label={text}
      className={`relative ${displayClass} ${className}`}
    >
      {/* Invisible real-text base locks exact final line wraps & height so surrounding layout never jumps */}
      <span
        aria-hidden="true"
        className={`invisible select-none block ${as === 'span' ? 'whitespace-nowrap' : ''}`}
      >
        {tokens.map((token, tIdx) =>
          /^\s+$/.test(token) ? (
            <span key={`ivs-${tIdx}`}>{token}</span>
          ) : (
            <span key={`ivw-${tIdx}`} className="inline-block whitespace-nowrap">
              {token}
            </span>
          ),
        )}
      </span>

      <span
        aria-hidden="true"
        className={`absolute inset-0 z-10 ${as === 'span' ? 'whitespace-nowrap' : ''}`}
      >
        {tokens.map((token, tIdx) => {
          const isWhitespace = /^\s+$/.test(token);
          if (isWhitespace) {
            runningIndex += token.length;
            return <span key={`ws-${tIdx}`}>{token}</span>;
          }

          return (
            <span key={`w-${tIdx}`} className="inline-block whitespace-nowrap">
              {Array.from(token).map((ch, cIdx) => {
                const globalIdx = runningIndex++;
                const isResolved = globalIdx < resolvedCount;
                const displayChar = isResolved
                  ? ch
                  : getScrambledChar(ch, globalIdx, scrambleStep);

                return (
                  <span
                    key={`${tIdx}-${cIdx}`}
                    className={
                      isResolved
                        ? resolvedClassName
                        : `${scrambledClassName} transition-colors duration-75`
                    }
                  >
                    {displayChar}
                  </span>
                );
              })}
            </span>
          );
        })}
      </span>

      {enableParticles && !prefersReducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-7 -inset-y-4.5 z-20"
          style={{ width: 'calc(100% + 3.5rem)', height: 'calc(100% + 2.25rem)' }}
        />
      )}
    </Tag>
  );
}

interface MorphParticle {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  size: number;
  charRatio: number;
  accent: boolean;
}

export interface ParticleMorphStatementProps {
  text: string;
  eyebrow?: string;
  caption?: string;
  theme: ThemeMode;
}

/**
 * Full-width [cafeteria]-inspired Dataverse Particle Morph + Cipher Decode banner.
 * Samples exact glyph silhouettes into crisp stipple dots that swirl and assemble
 * left-to-right directly from scroll progress before snapping into sharp display type.
 */
export function ParticleMorphStatement({
  text,
  eyebrow,
  caption,
  theme,
}: ParticleMorphStatementProps) {
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<MorphParticle[]>([]);
  const dimsRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const glyphBottomRef = useRef<number | null>(null);
  const syncProgressRef = useRef<() => void>(() => undefined);

  const [progress, setProgress] = useState<number>(() => (prefersReducedMotion ? 1 : 0));
  const [layoutTick, setLayoutTick] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setProgress(1);
      return;
    }

    let rafId = 0;

    const computeAndSet = () => {
      rafId = 0;
      const stage = stageRef.current;
      if (!stage) return;

      const stageRect = stage.getBoundingClientRect();
      const textBottom = glyphBottomRef.current !== null
        ? stageRect.top + glyphBottomRef.current
        : (textRef.current?.getBoundingClientRect().bottom ?? stageRect.bottom);
      const vh = window.innerHeight || 800;

      // Stay strictly at 0 until the bottom bounding box of Main Particle Text touches viewport bottom
      if (textBottom > vh) {
        setProgress(0);
        return;
      }

      const startY = vh;
      const endY = vh * 0.52;
      const travel = Math.max(120, startY - endY);
      const raw = (startY - textBottom) / travel;

      // Only apply bottom-of-page completion boost after Main Particle Text bottom has entered viewport
      const doc = document.documentElement;
      const scrollable = Math.max(0, doc.scrollHeight - vh);
      const remaining = Math.max(0, scrollable - window.scrollY);
      const bottomBoost = scrollable <= 0
        ? 1
        : remaining <= 200
          ? Math.max(0, Math.min(1, 1 - remaining / 200))
          : 0;

      setProgress(Math.max(0, Math.min(1, Math.max(raw, bottomBoost))));
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(computeAndSet);
    };

    syncProgressRef.current = computeAndSet;
    computeAndSet();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
    };
  }, [prefersReducedMotion, text]);

  // Sample glyph silhouette coordinates whenever text/viewport changes
  useEffect(() => {
    if (prefersReducedMotion) return;
    const stage = stageRef.current;
    if (!stage) return;

    const padX = 112;
    const padY = 88;

    const buildParticles = () => {
      const width = stage.offsetWidth;
      const height = stage.offsetHeight;
      if (width <= 0 || height <= 0) return;

      const cw = width + padX * 2;
      const ch = height + padY * 2;
      dimsRef.current = { w: cw, h: ch };

      const offscreen = document.createElement('canvas');
      offscreen.width = cw;
      offscreen.height = ch;
      const octx = offscreen.getContext('2d');
      if (!octx) return;

      // Measure & fit bold display text cleanly within stage width
      const horizontalPad = width * 0.04;
      const maxTextWidth = width - horizontalPad * 2;
      let fontSize = Math.min(height * 0.66, Math.max(40, width * 0.125));
      octx.font = `800 ${fontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
      const measured = octx.measureText(text).width;
      if (measured > maxTextWidth && measured > 0) {
        fontSize = fontSize * (maxTextWidth / measured);
      }

      octx.clearRect(0, 0, cw, ch);
      octx.font = `800 ${fontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      octx.fillStyle = '#ffffff';
      octx.fillText(text, cw / 2, ch / 2);

      const imageData = octx.getImageData(0, 0, cw, ch).data;
      const step = 2;
      const nextParticles: MorphParticle[] = [];

      // Estimate text horizontal bounds for clean left-to-right charRatio
      const textWidth = Math.min(maxTextWidth, octx.measureText(text).width || width * 0.8);
      const startX = (cw - textWidth) / 2;
      let maxGlyphY = -1;

      for (let y = 0; y < ch; y += step) {
        for (let x = 0; x < cw; x += step) {
          const alpha = imageData[(y * cw + x) * 4 + 3];
          if (alpha > 105) {
            if (y > maxGlyphY) maxGlyphY = y;
            const idx = nextParticles.length;
            const hA = hashIndex(idx, 11);
            const hB = hashIndex(idx, 37);
            const angle = ((hA % 360) * Math.PI) / 180;
            const u = (hB % 1000) / 1000;
            const radius = 16 + u * u * 124;
            const sx = x + Math.cos(angle) * radius * 1.25;
            const sy = y + Math.sin(angle) * radius * 0.9;
            const charRatio = Math.max(0, Math.min(1, (x - startX) / Math.max(1, textWidth)));

            nextParticles.push({
              tx: x,
              ty: y,
              sx,
              sy,
              size: hA % 4 === 0 ? 2.1 : 1.5,
              charRatio,
              accent: hB % 11 === 0,
            });
          }
        }
      }

      glyphBottomRef.current = maxGlyphY >= 0 ? Math.max(0, Math.min(height, maxGlyphY - padY)) : null;
      particlesRef.current = nextParticles;
      syncProgressRef.current();
      setLayoutTick((t) => t + 1);
    };

    buildParticles();

    // Re-build once webfont finishes loading
    if (document.fonts?.ready) {
      document.fonts.ready.then(buildParticles).catch(() => undefined);
    }

    const observer = new ResizeObserver(buildParticles);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [prefersReducedMotion, text]);

  // Draw particle assembly synced to scroll progress
  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    const { w, h } = dimsRef.current;
    if (!canvas || w <= 0 || h <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const isDark = theme === 'dark';
    const sweep = progress * 1.18; // slightly leads particle lock

    const pts = particlesRef.current;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      // Local progress for this horizontal slice [0..1]
      const rawLocal = (sweep - p.charRatio * 0.78) / 0.36;
      const localP = Math.max(0, Math.min(1, rawLocal));
      // Ease out cubic for crisp snap-to-glyph
      const eased = 1 - Math.pow(1 - localP, 3);

      const cx = p.sx + (p.tx - p.sx) * eased;
      const cy = p.sy + (p.ty - p.sy) * eased;
      if (cx <= 0 || cx >= w || cy <= 0 || cy >= h) continue;

      const edgeX = Math.min(cx, w - cx) / 36;
      const edgeY = Math.min(cy, h - cy) / 36;
      const edgeFade = Math.max(0, Math.min(1, Math.min(edgeX, edgeY)));

      // Particles stay crisp and high-contrast permanently once settled
      const baseAlpha = (0.28 + eased * 0.7) * (eased > 0.9 ? 1 : edgeFade);

      if (p.accent && localP > 0.15 && localP < 0.92) {
        ctx.fillStyle = isDark
          ? `rgba(163, 230, 53, ${Math.min(1, baseAlpha * 1.05).toFixed(2)})`
          : `rgba(37, 99, 235, ${Math.min(1, baseAlpha * 1.05).toFixed(2)})`;
      } else {
        ctx.fillStyle = isDark
          ? `rgba(255, 255, 255, ${baseAlpha.toFixed(2)})`
          : `rgba(11, 17, 32, ${baseAlpha.toFixed(2)})`;
      }

      ctx.fillRect(cx, cy, p.size, p.size);
    }
  }, [layoutTick, prefersReducedMotion, progress, text, theme]);

  const finalTextOpacity = prefersReducedMotion ? 1 : 0;

  return (
    <section
      ref={sectionRef}
      aria-label={text}
      className="relative border-b border-slate-200 dark:border-slate-800/90 bg-slate-100/90 dark:bg-[#03050c] overflow-hidden py-14 sm:py-20"
    >
      {/* Subtle cosmic starfield speckles echoing the Dataverse void */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 dataverse-starfield opacity-70 dark:opacity-100"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
        {eyebrow && (
          <ScrambleRevealText
            as="p"
            text={eyebrow}
            controlledProgress={Math.min(1, progress * 1.15)}
            className="font-mono text-xs text-blue-700 dark:text-lime-400 text-center tracking-wide"
            scrambledClassName="text-blue-700/45 dark:text-lime-400/45"
          />
        )}

        {/* Pure Particle Morph Stage -> Smooth Reveal of Final Assembled Text */}
        <div
          ref={stageRef}
          className="relative w-full min-h-[88px] sm:min-h-[136px] md:min-h-[168px] flex items-center justify-center select-none"
        >
          <p
            ref={textRef}
            aria-hidden="true"
            className="font-display font-extrabold tracking-tight text-center leading-none whitespace-nowrap text-[clamp(1.85rem,7.2vw,5.4rem)] text-slate-900 dark:text-white"
            style={{ opacity: finalTextOpacity }}
          >
            {text}
          </p>

          {/* Stipple Particle Morph Overlay (padded beyond stage for wide organic scatter) */}
          {!prefersReducedMotion && (
            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-28 -inset-y-[88px]"
              style={{ width: 'calc(100% + 14rem)', height: 'calc(100% + 11rem)' }}
            />
          )}
        </div>

        {caption && (
          <ScrambleRevealText
            as="p"
            text={caption}
            controlledProgress={progress}
            className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 text-center max-w-xl mx-auto"
            scrambledClassName="text-slate-400/55 dark:text-slate-500/55"
          />
        )}
      </div>
    </section>
  );
}

export interface HeroMorphHeadlineProps {
  text: string;
  className?: string;
  theme: ThemeMode;
  durationMs?: number;
}

/**
 * Multi-line mount-driven cipher decode + glyph-sampled stipple particle morph
 * specifically engineered for the hero headline so animation runs immediately on page load.
 */
export function HeroMorphHeadline({
  text,
  className = '',
  theme,
  durationMs = 1500,
}: HeroMorphHeadlineProps) {
  const prefersReducedMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<MorphParticle[]>([]);
  const dimsRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const pad = 128;

  const [progress, setProgress] = useState<number>(() => (prefersReducedMotion ? 1 : 0));
  const [layoutTick, setLayoutTick] = useState(0);

  // Immediate mount animation (replays cleanly if language/headline text changes)
  useEffect(() => {
    if (prefersReducedMotion) {
      setProgress(1);
      return;
    }

    setProgress(0);
    let frameId = 0;
    const delay = 160;
    const start = performance.now() + delay;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 1.45);
      setProgress(eased);
      if (t < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [durationMs, prefersReducedMotion, text]);

  // Sample multi-line glyph pixels directly from wrapped [data-word] coordinates
  useEffect(() => {
    if (prefersReducedMotion) return;
    const heading = headingRef.current;
    if (!heading) return;

    const buildParticles = () => {
      const width = heading.offsetWidth;
      const height = heading.offsetHeight;
      if (width <= 0 || height <= 0) return;

      const cw = width + pad * 2;
      const ch = height + pad * 2;
      dimsRef.current = { w: cw, h: ch };

      const offscreen = document.createElement('canvas');
      offscreen.width = cw;
      offscreen.height = ch;
      const octx = offscreen.getContext('2d');
      if (!octx) return;

      const computed = window.getComputedStyle(heading);
      octx.clearRect(0, 0, cw, ch);
      octx.font = `${computed.fontWeight} ${computed.fontSize} ${computed.fontFamily}`;
      const ctxWithSpacing = octx as CanvasRenderingContext2D & { letterSpacing?: string };
      if (
        'letterSpacing' in ctxWithSpacing &&
        computed.letterSpacing &&
        computed.letterSpacing !== 'normal'
      ) {
        ctxWithSpacing.letterSpacing = computed.letterSpacing;
      }
      octx.textAlign = 'left';
      octx.textBaseline = 'middle';
      octx.fillStyle = '#ffffff';

      const hRect = heading.getBoundingClientRect();
      const wordSpans = heading.querySelectorAll<HTMLElement>('[data-word]');
      wordSpans.forEach((span) => {
        const wordText = span.dataset.word;
        if (!wordText) return;
        const wRect = span.getBoundingClientRect();
        const wx = wRect.left - hRect.left + pad;
        const wy = wRect.top - hRect.top + pad + wRect.height * 0.52;
        const measured = octx.measureText(wordText).width;
        if (measured > wRect.width && wRect.width > 0) {
          octx.fillText(wordText, wx, wy, wRect.width);
        } else {
          octx.fillText(wordText, wx, wy);
        }
      });

      const imageData = octx.getImageData(0, 0, cw, ch).data;
      const step = 2;
      const nextParticles: MorphParticle[] = [];

      for (let y = 0; y < ch; y += step) {
        for (let x = 0; x < cw; x += step) {
          const alpha = imageData[(y * cw + x) * 4 + 3];
          if (alpha > 100) {
            const idx = nextParticles.length;
            const hA = hashIndex(idx, 19);
            const hB = hashIndex(idx, 53);
            const angle = ((hA % 360) * Math.PI) / 180;
            const u = (hB % 1000) / 1000;
            const radius = 14 + u * u * 116;
            const sx = x + Math.cos(angle) * radius * 1.2;
            const sy = y + Math.sin(angle) * radius * 0.92;
            const xNorm = Math.max(0, Math.min(1, (x - pad) / Math.max(1, width)));
            const yNorm = Math.max(0, Math.min(1, (y - pad) / Math.max(1, height)));
            const charRatio = xNorm * 0.62 + yNorm * 0.38;

            nextParticles.push({
              tx: x,
              ty: y,
              sx,
              sy,
              size: hA % 4 === 0 ? 2 : 1.5,
              charRatio,
              accent: hB % 9 === 0,
            });
          }
        }
      }

      particlesRef.current = nextParticles;
      setLayoutTick((t) => t + 1);
    };

    buildParticles();

    if (document.fonts?.ready) {
      document.fonts.ready.then(buildParticles).catch(() => undefined);
    }

    const observer = new ResizeObserver(buildParticles);
    observer.observe(heading);
    return () => observer.disconnect();
  }, [prefersReducedMotion, text]);

  // Paint converging stipple particles on mount animation frame
  useEffect(() => {
    if (prefersReducedMotion) return;
    const canvas = canvasRef.current;
    const { w, h } = dimsRef.current;
    if (!canvas || w <= 0 || h <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const isDark = theme === 'dark';
    const sweep = progress * 1.24;
    const pts = particlesRef.current;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const rawLocal = (sweep - p.charRatio * 0.72) / 0.38;
      const localP = Math.max(0, Math.min(1, rawLocal));
      const eased = 1 - Math.pow(1 - localP, 3);

      const cx = p.sx + (p.tx - p.sx) * eased;
      const cy = p.sy + (p.ty - p.sy) * eased;
      if (cx <= 0 || cx >= w || cy <= 0 || cy >= h) continue;

      const edgeX = Math.min(cx, w - cx) / 40;
      const edgeY = Math.min(cy, h - cy) / 40;
      const edgeFade = Math.max(0, Math.min(1, Math.min(edgeX, edgeY)));
      const baseAlpha = (0.28 + eased * 0.7) * (eased > 0.9 ? 1 : edgeFade);

      if (p.accent && localP > 0.12 && localP < 0.92) {
        ctx.fillStyle = isDark
          ? `rgba(163, 230, 53, ${Math.min(1, baseAlpha * 1.05).toFixed(2)})`
          : `rgba(37, 99, 235, ${Math.min(1, baseAlpha * 1.05).toFixed(2)})`;
      } else {
        ctx.fillStyle = isDark
          ? `rgba(255, 255, 255, ${baseAlpha.toFixed(2)})`
          : `rgba(15, 23, 42, ${baseAlpha.toFixed(2)})`;
      }

      ctx.fillRect(cx, cy, p.size, p.size);
    }
  }, [layoutTick, prefersReducedMotion, progress, text, theme]);

  const tokens = useMemo(() => text.split(/(\s+)/), [text]);
  const finalOpacity = prefersReducedMotion ? 1 : 0;

  return (
    <h1 ref={headingRef} aria-label={text} className={`relative ${className}`}>
      <span
        aria-hidden="true"
        className="text-slate-900 dark:text-white"
        style={{ opacity: finalOpacity }}
      >
        {tokens.map((token, tIdx) => {
          if (/^\s+$/.test(token)) {
            return <span key={`ws-${tIdx}`}>{token}</span>;
          }
          return (
            <span
              key={`hw-${tIdx}`}
              data-word={token}
              className="inline-block whitespace-nowrap"
            >
              {token}
            </span>
          );
        })}
      </span>

      {!prefersReducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-32 z-20"
          style={{ width: 'calc(100% + 16rem)', height: 'calc(100% + 16rem)' }}
        />
      )}
    </h1>
  );
}
