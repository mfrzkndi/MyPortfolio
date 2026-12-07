import { motion, useScroll, useSpring } from 'motion/react';

/**
 * Spring-interpolated top hairline reading/scroll progress indicator.
 * Uses GPU scaleX transform only.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="h-[2px] w-full origin-left bg-gradient-to-r from-blue-600 via-sky-400 to-lime-400"
    />
  );
}

/**
 * Architectural coordinate grid + subtle orbital constellation background.
 * Masked radially so text readability stays crisp.
 */
export function DataverseBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Masked coordinate grid */}
      <div
        className="absolute inset-0 dataverse-grid opacity-80 dark:opacity-100"
        style={{
          maskImage:
            'radial-gradient(ellipse 85% 65% at 50% 24%, rgba(0,0,0,1) 25%, rgba(0,0,0,0.2) 70%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 65% at 50% 24%, rgba(0,0,0,1) 25%, rgba(0,0,0,0.2) 70%, transparent 100%)',
        }}
      />

      {/* Ambient Dataverse starfield specks */}
      <div className="absolute inset-0 dataverse-starfield opacity-55 dark:opacity-75" />

      {/* Luminous Cobalt & Volt atmospheric radial washes */}
      <div className="absolute -top-40 right-[-10%] w-[540px] h-[540px] rounded-full bg-blue-600/10 dark:bg-blue-600/14 blur-[110px]" />
      <div className="absolute top-[34%] -left-40 w-[440px] h-[440px] rounded-full bg-lime-400/10 dark:bg-lime-400/8 blur-[120px]" />

      {/* Subtle architectural constellation SVG in upper viewport */}
      <svg
        viewBox="0 0 1200 700"
        className="absolute top-0 left-1/2 -translate-x-1/2 w-[1200px] max-w-none h-[700px] text-slate-300/40 dark:text-slate-700/35"
        fill="none"
      >
        <circle
          cx="920"
          cy="240"
          r="290"
          stroke="currentColor"
          strokeWidth="0.75"
          strokeDasharray="3 9"
        />
        <circle
          cx="920"
          cy="240"
          r="210"
          stroke="currentColor"
          strokeWidth="0.5"
        />
        <path
          d="M 110 190 L 380 120 L 650 260 L 920 240"
          stroke="currentColor"
          strokeWidth="0.6"
          strokeDasharray="4 6"
        />
        <rect x="107" y="187" width="6" height="6" transform="rotate(45 110 190)" stroke="currentColor" strokeWidth="1" />
        <rect x="377" y="117" width="6" height="6" transform="rotate(45 380 120)" stroke="currentColor" strokeWidth="1" />
        <rect x="647" y="257" width="6" height="6" transform="rotate(45 650 260)" stroke="currentColor" strokeWidth="1" />
      </svg>
    </div>
  );
}

/**
 * Editorial registration crosshairs (+) placed at corners of Dataverse cards/frames.
 */
export function CornerCrosshairs({ className = '' }: { className?: string }) {
  const mark = (pos: string) => (
    <svg
      aria-hidden="true"
      viewBox="0 0 12 12"
      className={`pointer-events-none absolute ${pos} w-3 h-3 text-slate-400/80 dark:text-slate-600 ${className}`}
      fill="none"
    >
      <path d="M6 1V11M1 6H11" stroke="currentColor" strokeWidth="1" />
    </svg>
  );

  return (
    <>
      {mark('top-2 left-2')}
      {mark('top-2 right-2')}
      {mark('bottom-2 left-2')}
      {mark('bottom-2 right-2')}
    </>
  );
}
