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
      <div className="relative w-full h-full bg-slate-900 dark:bg-slate-950 text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400">
          <span>FLEET DISPATCH TOPOLOGY</span>
          <Truck className="w-4 h-4 text-blue-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <defs>
            <pattern id="grid-dispatch" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="320" height="140" fill="url(#grid-dispatch)" />
          <path d="M 36 105 C 95 105, 110 42, 170 42 C 220 42, 235 88, 284 72" fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeDasharray="5 4" />
          <path d="M 36 105 L 156 105 L 284 72" fill="none" stroke="rgba(148,163,184,0.4)" strokeWidth="1.5" />
          <circle cx="36" cy="105" r="7" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2" />
          <circle cx="170" cy="42" r="6" fill="#0f172a" stroke="#60a5fa" strokeWidth="2" />
          <circle cx="156" cy="105" r="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
          <circle cx="284" cy="72" r="7" fill="#2563eb" stroke="#bfdbfe" strokeWidth="2" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-300 border-t border-slate-800 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-blue-400 shrink-0 tabular-nums">OR · 01</span>
        </div>
      </div>
    );
  }

  if (key === 'safety' || key === 'Safety & Automation') {
    return (
      <div className="relative w-full h-full bg-slate-900 dark:bg-slate-950 text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-xs font-mono text-slate-400">
          <span>SAFETY TELEMETRY MATRIX</span>
          <ShieldAlert className="w-4 h-4 text-amber-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <circle cx="160" cy="72" r="54" fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
          <circle cx="160" cy="72" r="36" fill="none" stroke="rgba(251,191,36,0.35)" strokeWidth="1.5" strokeDasharray="4 3" />
          <circle cx="160" cy="72" r="18" fill="rgba(37,99,235,0.2)" stroke="#3b82f6" strokeWidth="1.5" />
          <line x1="80" y1="72" x2="240" y2="72" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
          <line x1="160" y1="14" x2="160" y2="130" stroke="rgba(148,163,184,0.2)" strokeWidth="1" />
          <rect x="148" y="64" width="24" height="16" rx="3" fill="#2563eb" />
          <rect x="202" y="42" width="18" height="12" rx="2" fill="#f59e0b" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-300 border-t border-slate-800 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-amber-400 shrink-0 tabular-nums">QHSE · 02</span>
        </div>
      </div>
    );
  }

  if (key === 'geospatial' || key === 'Engineering & CAD') {
    return (
      <div className="relative w-full h-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
          <span>PAF / NAF GEOSPATIAL STRATA</span>
          <Compass className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <path d="M 20 112 Q 90 36, 165 62 T 300 32 L 300 124 L 20 124 Z" fill="rgba(37,99,235,0.16)" stroke="#3b82f6" strokeWidth="1.75" />
          <path d="M 20 118 Q 110 74, 185 88 T 300 64" fill="none" stroke="#94a3b8" strokeWidth="1.25" strokeDasharray="3 3" />
          <circle cx="115" cy="60" r="4" fill="#3b82f6" />
          <circle cx="215" cy="54" r="4" fill="#60a5fa" />
        </svg>
        <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-700 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-blue-700 dark:text-blue-400 shrink-0 tabular-nums">GEO · 04</span>
        </div>
      </div>
    );
  }

  if (key === 'speed' || key === 'Achievement') {
    return (
      <div className="relative w-full h-full bg-blue-950 text-white p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-xs font-mono text-blue-200">
          <span>HAULER SPEED GUIDANCE</span>
          <Gauge className="w-4 h-4 text-blue-300" aria-hidden="true" />
        </div>
        <svg viewBox="0 0 320 140" className="w-full h-36 my-2" aria-hidden="true">
          <path d="M 24 110 L 82 90 L 140 94 L 198 54 L 256 44 L 298 30" fill="none" stroke="#60a5fa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M 24 110 L 82 90 L 140 94 L 198 54 L 256 44 L 298 30 L 298 124 L 24 124 Z" fill="rgba(96,165,250,0.16)" />
          <circle cx="198" cy="54" r="5" fill="#ffffff" />
          <circle cx="298" cy="30" r="5" fill="#93c5fd" />
        </svg>
        <div className="flex items-center justify-between text-xs text-blue-100 border-t border-blue-900 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-blue-300 shrink-0 tabular-nums">ANNOVA</span>
        </div>
      </div>
    );
  }

  if (key === 'timesheet') {
    return (
      <div className="relative w-full h-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
        <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
          <span>DIGITAL RECORDING WORKFLOW</span>
          <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        </div>
        <div className="my-2 grid grid-cols-4 gap-2">
          {[72, 92, 64, 98, 84, 96, 76, 88].map((v, idx) => (
            <div key={idx} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 flex flex-col justify-between h-14">
              <span className="text-[10px] font-mono text-slate-400 tabular-nums">S0{idx + 1}</span>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div className="bg-blue-600 dark:bg-blue-500 h-full" style={{ width: `${v}%` }} />
              </div>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-700 pt-3">
          <span className="truncate pr-2">{title}</span>
          <span className="font-mono text-blue-700 dark:text-blue-400 shrink-0 tabular-nums">SSRS · 03</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-6 flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
        <span>ANALYTICS & KPI MODEL</span>
        <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
      </div>
      <div className="my-2 flex items-end gap-3 h-32 px-2">
        {[42, 68, 54, 86, 74, 96, 88].map((h, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
            <div
              className={`w-full rounded-t-md ${i === 5 ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-300 dark:bg-slate-700'}`}
              style={{ height: `${h}%` }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 border-t border-slate-200 dark:border-slate-700 pt-3">
        <span className="truncate pr-2">{title}</span>
        <span className="font-mono text-blue-700 dark:text-blue-400 shrink-0 tabular-nums">BI · DATA</span>
      </div>
    </div>
  );
}
