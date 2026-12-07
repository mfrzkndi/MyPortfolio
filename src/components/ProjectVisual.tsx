import { BarChart3, Compass, FileSpreadsheet, Gauge, ShieldAlert, Truck } from 'lucide-react';
import type { PortfolioCategory } from '../types/portfolio';

interface ProjectVisualProps {
  visualKey?: string;
  category: PortfolioCategory;
  title: string;
}

export function ProjectVisual({ visualKey, category, title }: ProjectVisualProps) {
  const key = visualKey || category;

  if (key === 'dispatch' || key === 'Operations Research') {
    return (
      <div className="relative w-full h-full bg-slate-900 dark:bg-[#070b17] text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>FLEET DISPATCH TOPOLOGY</span>
          <Truck className="w-4 h-4 text-lime-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <defs>
            <pattern id="grid-dispatch-dv" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="320" height="140" fill="url(#grid-dispatch-dv)" />
          <path d="M 36 105 C 95 105, 110 42, 170 42 C 220 42, 235 88, 284 72" fill="none" stroke="#a3e635" strokeWidth="2.25" strokeDasharray="5 4" />
          <path d="M 36 105 L 156 105 L 284 72" fill="none" stroke="#3b82f6" strokeWidth="1.5" strokeOpacity="0.65" />
          <circle cx="36" cy="105" r="7" fill="#0f172a" stroke="#a3e635" strokeWidth="2" />
          <circle cx="170" cy="42" r="6" fill="#0f172a" stroke="#60a5fa" strokeWidth="2" />
          <circle cx="156" cy="105" r="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
          <circle cx="284" cy="72" r="7" fill="#2563eb" stroke="#d9f99d" strokeWidth="2" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-300 border-t border-slate-800/90 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-lime-400 shrink-0 tabular-nums">[OR-01]</span>
        </div>
      </div>
    );
  }

  if (key === 'safety' || key === 'Safety & Automation') {
    return (
      <div className="relative w-full h-full bg-slate-900 dark:bg-[#070b17] text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>SAFETY TELEMETRY MATRIX</span>
          <ShieldAlert className="w-4 h-4 text-sky-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <circle cx="160" cy="72" r="54" fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
          <circle cx="160" cy="72" r="38" fill="none" stroke="#a3e635" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="4 4" />
          <circle cx="160" cy="72" r="19" fill="rgba(59,130,246,0.18)" stroke="#3b82f6" strokeWidth="1.5" />
          <line x1="76" y1="72" x2="244" y2="72" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
          <line x1="160" y1="12" x2="160" y2="132" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
          <rect x="148" y="64" width="24" height="16" rx="2" fill="#2563eb" />
          <rect x="200" y="42" width="16" height="10" rx="2" fill="#a3e635" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-300 border-t border-slate-800/90 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-sky-400 shrink-0 tabular-nums">[QHSE-02]</span>
        </div>
      </div>
    );
  }

  if (key === 'geospatial' || key === 'Engineering & CAD') {
    return (
      <div className="relative w-full h-full bg-slate-100 dark:bg-[#090e1d] text-slate-900 dark:text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>PAF / NAF GEOSPATIAL STRATA</span>
          <Compass className="w-4 h-4 text-blue-600 dark:text-lime-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <path d="M 20 112 Q 90 36, 165 62 T 300 32 L 300 124 L 20 124 Z" fill="rgba(59,130,246,0.14)" stroke="#3b82f6" strokeWidth="1.75" />
          <path d="M 20 118 Q 110 74, 185 88 T 300 64" fill="none" stroke="#a3e635" strokeWidth="1.5" strokeDasharray="4 3" />
          <circle cx="115" cy="60" r="4.5" fill="#3b82f6" />
          <circle cx="215" cy="54" r="4.5" fill="#a3e635" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-blue-700 dark:text-lime-400 shrink-0 tabular-nums">[GEO-04]</span>
        </div>
      </div>
    );
  }

  if (key === 'speed' || key === 'Achievement') {
    return (
      <div className="relative w-full h-full bg-slate-900 dark:bg-[#070d1f] text-white p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-[11px] font-mono text-sky-300">
          <span>HAULER SPEED GUIDANCE</span>
          <Gauge className="w-4 h-4 text-lime-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <path d="M 24 110 L 82 90 L 140 94 L 198 54 L 256 44 L 298 30" fill="none" stroke="#a3e635" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 24 110 L 82 90 L 140 94 L 198 54 L 256 44 L 298 30 L 298 124 L 24 124 Z" fill="rgba(163,230,53,0.12)" />
          <circle cx="198" cy="54" r="4.5" fill="#3b82f6" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="298" cy="30" r="5" fill="#a3e635" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-200 border-t border-slate-800 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-lime-400 shrink-0 tabular-nums">[ANNOVA]</span>
        </div>
      </div>
    );
  }

  if (key === 'timesheet') {
    return (
      <div className="relative w-full h-full bg-slate-100 dark:bg-[#090e1d] text-slate-900 dark:text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
          <span>DIGITAL RECORDING WORKFLOW</span>
          <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-lime-400" aria-hidden="true" />
        </div>
        <div className="my-2 grid grid-cols-4 gap-2">
          {[72, 92, 64, 98, 84, 96, 76, 88].map((v, idx) => (
            <div key={idx} className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 flex flex-col justify-between h-14">
              <span className="text-[10px] font-mono text-slate-400 tabular-nums">S0{idx + 1}</span>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div
                  className={idx % 3 === 1 ? 'bg-lime-500 dark:bg-lime-400 h-full' : 'bg-blue-600 dark:bg-blue-500 h-full'}
                  style={{ width: `${v}%` }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-blue-700 dark:text-lime-400 shrink-0 tabular-nums">[SSRS-03]</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-slate-100 dark:bg-[#090e1d] text-slate-900 dark:text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
        <span>ANALYTICS & KPI MODEL</span>
        <BarChart3 className="w-4 h-4 text-blue-600 dark:text-lime-400" aria-hidden="true" />
      </div>
      <div className="my-2 flex items-end gap-3 h-32 px-2">
        {[42, 68, 54, 86, 74, 96, 88].map((h, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
            <div
              className={`w-full rounded-t-sm ${
                i === 5
                  ? 'bg-lime-500 dark:bg-lime-400'
                  : i === 3 || i === 6
                    ? 'bg-blue-600 dark:bg-blue-500'
                    : 'bg-slate-300 dark:bg-slate-700'
              }`}
              style={{ height: `${h}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-800 pt-3">
        <span className="truncate pr-2">{title}</span>
        <span className="font-mono text-blue-700 dark:text-lime-400 shrink-0 tabular-nums">[BI-DATA]</span>
      </div>
    </div>
  );
}
