import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Briefcase,
  Download,
  Film,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  Lock,
  Mail,
  MapPin,
  Menu,
  Moon,
  Phone,
  Sun,
  X,
} from 'lucide-react';
import { CV_PDF_PATH } from '../data/defaultPortfolio';
import {
  UI_TEXT,
  type Language,
  type ThemeMode,
} from '../i18n/translations';
import {
  PORTFOLIO_CATEGORIES,
  type PortfolioCategory,
  type PortfolioItem,
  type ProfileSection,
  type SiteProfile,
} from '../types/portfolio';
import { generateAtsCvPdf } from '../utils/atsPdfGenerator';
import { isVideoMedia } from '../utils/media';
import {
  CornerCrosshairs,
  DataverseBackdrop,
  ScrollProgressBar,
} from './DataverseDecor';
import { MediaPreview } from './MediaPreview';
import { ProjectLightbox } from './ProjectLightbox';
import { ProjectVisual } from './ProjectVisual';
import {
  HeroMorphHeadline,
  ParticleMorphStatement,
  ScrambleRevealText,
} from './ScrambleRevealText';

interface PortfolioViewProps {
  profile: SiteProfile;
  items: PortfolioItem[];
  sections: ProfileSection[];
  isLoading: boolean;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigateAdmin: () => void;
}

type FilterOption = 'ALL' | PortfolioCategory;

const EASE_CURVE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function PortfolioView({
  profile,
  items,
  sections,
  isLoading,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  onNavigateAdmin,
}: PortfolioViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<FilterOption>('ALL');
  const [activeProject, setActiveProject] = useState<PortfolioItem | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const t = UI_TEXT[lang];

  const availableCategories = useMemo(() => {
    const used = new Set(items.map((i) => i.category));
    return PORTFOLIO_CATEGORIES.filter((cat) => used.has(cat));
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'ALL') return items;
    return items.filter((item) => item.category === selectedCategory);
  }, [items, selectedCategory]);

  const experiences = useMemo(
    () => sections.filter((s) => s.sectionType === 'experience'),
    [sections],
  );
  const educations = useMemo(
    () => sections.filter((s) => s.sectionType === 'education'),
    [sections],
  );
  const certifications = useMemo(
    () => sections.filter((s) => s.sectionType === 'certification'),
    [sections],
  );
  const trainings = useMemo(
    () => sections.filter((s) => s.sectionType === 'training'),
    [sections],
  );
  const achievements = useMemo(
    () => sections.filter((s) => s.sectionType === 'achievement'),
    [sections],
  );
  const skillGroups = useMemo(
    () => sections.filter((s) => s.sectionType === 'skill'),
    [sections],
  );

  const initials = useMemo(() => {
    const parts = profile.fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'MF';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }, [profile.fullName]);

  const resolvedCvUrl = profile.cvUrl?.trim() || CV_PDF_PATH;
  const linkedinLabel = useMemo(() => {
    const cleaned = profile.linkedinUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    return cleaned || 'LinkedIn';
  }, [profile.linkedinUrl]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const hasAvatar = Boolean(profile.avatarUrl.trim());

  const handleDownloadAtsCv = () => {
    generateAtsCvPdf({
      profile,
      items,
      sections,
      lang,
    });
  };

  return (
    <div className="relative min-h-screen bg-[#f4f6fb] dark:bg-[#050811] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <DataverseBackdrop />

      {/* Top Bar: Strict 3-Zone Contract + Scroll Progress Hairline */}
      <header className="sticky top-0 z-40 bg-[#f4f6fb]/85 dark:bg-[#050811]/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line wordmark */}
          <a
            href="#ringkasan"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('ringkasan');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            {profile.brandName || profile.fullName}
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label={lang === 'id' ? 'Navigasi utama' : 'Primary navigation'}
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#ringkasan"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('ringkasan');
              }}
              className="hover:text-slate-900 dark:hover:text-lime-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.overview}
            </a>
            <a
              href="#portofolio"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('portofolio');
              }}
              className="hover:text-slate-900 dark:hover:text-lime-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.portfolio}
            </a>
            <a
              href="#pengalaman"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('pengalaman');
              }}
              className="hover:text-slate-900 dark:hover:text-lime-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.experience}
            </a>
            <a
              href="#keahlian"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('keahlian');
              }}
              className="hover:text-slate-900 dark:hover:text-lime-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.skills}
            </a>
          </nav>

          {/* Zone 3: Download ATS CV + Admin icon button + mobile menu button */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadAtsCv}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-lime-400 text-white dark:text-slate-950 text-xs font-semibold rounded-lg hover:bg-blue-700 dark:hover:bg-lime-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.downloadCv}</span>
            </button>
            <button
              type="button"
              onClick={onNavigateAdmin}
              aria-label={t.nav.adminPage}
              title={t.nav.adminPage}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 hover:border-blue-600 dark:hover:border-lime-400 hover:text-blue-700 dark:hover:text-lime-400 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.openMenu}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-11 h-11 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        <ScrollProgressBar />

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080d1a] px-4 py-4 space-y-3">
            {[
              { id: 'ringkasan', label: t.nav.overview },
              { id: 'portofolio', label: t.nav.portfolio },
              { id: 'pengalaman', label: t.nav.experience },
              { id: 'keahlian', label: t.nav.skills },
            ].map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => scrollToSection(nav.id)}
                className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 rounded-lg"
              >
                {nav.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateAdmin();
              }}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-blue-700 dark:text-lime-400 hover:bg-blue-50 dark:hover:bg-slate-800/80 rounded-lg"
            >
              {t.nav.adminPage}
            </button>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Language switcher"
                className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5 text-xs font-medium"
              >
                <button
                  type="button"
                  onClick={() => onChangeLang('id')}
                  className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                    lang === 'id'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  ID
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang('en')}
                  className={`px-2.5 py-1.5 rounded-md transition-colors cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  EN
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span>{t.controls.lightMode}</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                    <span>{t.controls.darkMode}</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handleDownloadAtsCv();
              }}
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-slate-900 dark:bg-lime-400 text-white dark:text-slate-950 text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{t.nav.downloadCvFull}</span>
            </button>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* Hero Split */}
        <section
          id="ringkasan"
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16 sm:pt-8 sm:pb-20"
        >
          {/* Compact Page Preferences Strip */}
          <div className="flex items-center justify-between gap-4 pb-5 mb-6 sm:mb-8 border-b border-slate-200/80 dark:border-slate-800/80">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
              <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-lime-400" aria-hidden="true" />
              <span>{profile.location}</span>
            </span>

            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Language"
                className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
              >
                <Languages className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 mx-1.5" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onChangeLang('id')}
                  aria-pressed={lang === 'id'}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    lang === 'id'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-lime-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ID
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang('en')}
                  aria-pressed={lang === 'en'}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    lang === 'en'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-lime-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? t.controls.switchToLight : t.controls.switchToDark}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    <span className="hidden sm:inline">{t.controls.lightMode}</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                    <span className="hidden sm:inline">{t.controls.darkMode}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Typographic Hero */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_CURVE }}
              className="lg:col-span-7 flex flex-col justify-between py-2"
            >
              <div className="space-y-5">
                <ScrambleRevealText
                  as="p"
                  mode="mount"
                  durationMs={2100}
                  enableParticles
                  text={`[00] · ${profile.roleTitle} · ${profile.heroOrgLabel || profile.location}`}
                  className="text-xs font-mono font-medium text-blue-700 dark:text-lime-400 tracking-normal"
                />
                <HeroMorphHeadline
                  text={profile.headline}
                  theme={theme}
                  durationMs={2800}
                  className="font-display text-[clamp(2.25rem,4.1vw,3.6rem)] font-bold text-slate-900 dark:text-white leading-[1.05] tracking-tight text-balance"
                />
                <ScrambleRevealText
                  as="p"
                  mode="mount"
                  durationMs={2200}
                  text={profile.summary}
                  scrambledClassName="text-slate-400/50 dark:text-slate-600/65"
                  className="text-[15px] sm:text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl"
                />
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('portofolio')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-blue-700 dark:bg-lime-400 text-white dark:text-slate-950 text-sm font-semibold rounded-lg hover:bg-blue-800 dark:hover:bg-lime-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <span>{t.hero.explorePortfolio}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <a
                  href="#kontak"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('kontak');
                  }}
                  className="px-6 py-3 bg-white/85 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-medium rounded-lg hover:border-blue-600 dark:hover:border-lime-400 transition-colors whitespace-nowrap shrink-0"
                >
                  {t.hero.contactMe}
                </a>
                <a
                  href={resolvedCvUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-lime-400 transition-colors ml-auto sm:ml-2 whitespace-nowrap shrink-0"
                >
                  <span>{t.hero.viewOriginalCv}</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </motion.div>

            {/* Right Visual Column: Background-Free Portrait / Centerpiece in Dataverse Orbital Stage */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.08, ease: EASE_CURVE }}
              className="lg:col-span-5"
            >
              {hasAvatar ? (
                <div className="relative flex flex-col items-center justify-end pt-4 pb-2">
                  {/* Rotating Dataverse Orbital Rings & Studio Radial Glow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <div className="w-72 h-72 sm:w-80 sm:h-80 rounded-full bg-gradient-to-tr from-blue-600/18 via-sky-400/10 to-lime-400/18 dark:from-blue-500/20 dark:via-cyan-400/10 dark:to-lime-400/15 blur-2xl" />

                    {/* Outer slow clockwise orbit */}
                    <svg
                      viewBox="0 0 380 380"
                      className="animate-orbit-cw absolute w-72 h-72 sm:w-[360px] sm:h-[360px] text-blue-600/35 dark:text-lime-400/35"
                      fill="none"
                    >
                      <circle
                        cx="190"
                        cy="190"
                        r="176"
                        stroke="currentColor"
                        strokeWidth="1"
                        strokeDasharray="6 8"
                      />
                      <rect x="187" y="11" width="6" height="6" transform="rotate(45 190 14)" fill="currentColor" />
                      <rect x="363" y="187" width="6" height="6" transform="rotate(45 366 190)" stroke="currentColor" strokeWidth="1.2" />
                    </svg>

                    {/* Inner counter-clockwise precision vector ring */}
                    <svg
                      viewBox="0 0 320 320"
                      className="animate-orbit-ccw absolute w-60 h-60 sm:w-[290px] sm:h-[290px] text-slate-400/50 dark:text-slate-600/70"
                      fill="none"
                    >
                      <circle
                        cx="160"
                        cy="160"
                        r="142"
                        stroke="currentColor"
                        strokeWidth="0.75"
                        strokeDasharray="2 10"
                      />
                      <path d="M160 12V24M160 296V308M12 160H24M296 160H308" stroke="currentColor" strokeWidth="1.25" />
                    </svg>
                  </div>

                  {/* Background-Free Cutout Portrait */}
                  <div className="relative z-10 w-full max-w-[340px] h-[340px] sm:h-[390px] flex items-end justify-center animate-float-drift">
                    <MediaPreview
                      url={profile.avatarUrl}
                      alt={profile.fullName}
                      objectFit="contain"
                      className="w-full h-full drop-shadow-[0_22px_36px_rgba(15,23,42,0.2)] dark:drop-shadow-[0_26px_46px_rgba(0,0,0,0.85)] transition-transform duration-500 hover:scale-[1.02]"
                    />
                  </div>

                  {/* Horizon Registration Line & Unboxed Architectural Caption */}
                  <div className="relative z-10 w-full max-w-sm border-t border-slate-300/80 dark:border-slate-700/80 pt-3.5 mt-1 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-display text-base font-semibold text-slate-900 dark:text-white leading-tight">
                        {profile.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {profile.heroFocusValue || profile.roleTitle}
                      </p>
                    </div>
                    {profile.heroBadgeValue && (
                      <span className="font-mono text-xs text-blue-700 dark:text-lime-400 tabular-nums shrink-0">
                        {profile.heroBadgeValue}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="relative p-6 sm:p-7 rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white/65 dark:bg-[#0b1020]/70 backdrop-blur-md">
                  <CornerCrosshairs />

                  {/* Subtle rotating orbital SVG behind header */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-4 -right-4 w-44 h-44 opacity-45 dark:opacity-35"
                  >
                    <svg viewBox="0 0 180 180" className="animate-orbit-cw w-full h-full text-blue-600 dark:text-lime-400" fill="none">
                      <circle cx="90" cy="90" r="76" stroke="currentColor" strokeWidth="0.8" strokeDasharray="4 7" />
                      <circle cx="90" cy="90" r="52" stroke="currentColor" strokeWidth="0.6" />
                    </svg>
                  </div>

                  <div className="relative flex items-start justify-between gap-4 pb-6">
                    <div>
                      <p className="font-mono text-[11px] text-blue-700 dark:text-lime-400 mb-1.5">
                        {t.hero.profileLabel}
                      </p>
                      <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                        {profile.fullName}
                      </h2>
                      {profile.heroOrgLabel && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                          {profile.heroOrgLabel}
                        </p>
                      )}
                    </div>
                    <div className="w-13 h-13 rounded-full border border-blue-600/30 dark:border-lime-400/40 bg-white/80 dark:bg-slate-950/90 flex items-center justify-center font-display text-base font-bold text-blue-700 dark:text-lime-400 shrink-0">
                      {initials}
                    </div>
                  </div>

                  <div className="relative space-y-3 border-y border-slate-200 dark:border-slate-800 py-5">
                    {profile.heroFocusValue && (
                      <div className="flex items-center justify-between text-xs gap-4">
                        <span className="text-slate-500 dark:text-slate-400">{t.hero.focus}</span>
                        <span className="text-slate-900 dark:text-slate-100 font-medium text-right">
                          {profile.heroFocusValue}
                        </span>
                      </div>
                    )}
                    {profile.heroEducationValue && (
                      <div className="flex items-center justify-between text-xs gap-4">
                        <span className="text-slate-500 dark:text-slate-400">{t.hero.education}</span>
                        <span className="text-slate-900 dark:text-slate-100 font-medium text-right">
                          {profile.heroEducationValue}
                        </span>
                      </div>
                    )}
                    {profile.heroCertValue && (
                      <div className="flex items-center justify-between text-xs gap-4">
                        <span className="text-slate-500 dark:text-slate-400">{t.hero.certification}</span>
                        <span className="text-slate-900 dark:text-slate-100 font-medium text-right">
                          {profile.heroCertValue}
                        </span>
                      </div>
                    )}
                    {profile.heroStackValue && (
                      <div className="flex items-center justify-between text-xs gap-4">
                        <span className="text-slate-500 dark:text-slate-400">{t.hero.coreStack}</span>
                        <span className="font-mono text-blue-700 dark:text-lime-400 text-right">
                          {profile.heroStackValue}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="relative pt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-lime-400" aria-hidden="true" />
                      <span>{profile.location}</span>
                    </span>
                    {profile.heroBadgeValue && (
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {profile.heroBadgeValue}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </div>

          {/* Full-width Dataverse KPI Matrix Below Hero Split */}
          {profile.kpis.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.16, ease: EASE_CURVE }}
              className={`relative mt-10 grid grid-cols-2 ${
                profile.kpis.length >= 4
                  ? 'lg:grid-cols-4'
                  : profile.kpis.length === 3
                    ? 'lg:grid-cols-3'
                    : 'lg:grid-cols-2'
              } border border-slate-200 dark:border-slate-800/90 bg-white/80 dark:bg-[#0b1020]/85 backdrop-blur-sm rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800/90`}
            >
              <CornerCrosshairs />
              {profile.kpis.map((kpi, idx) => (
                <div
                  key={`${kpi.value}-${idx}`}
                  className="p-5 sm:p-6 transition-colors hover:bg-blue-50/40 dark:hover:bg-slate-900/70"
                >
                  <p className="font-mono text-[11px] text-blue-700/80 dark:text-lime-400/80 tabular-nums mb-1">
                    {`0${idx + 1}`.slice(-2)}
                  </p>
                  <ScrambleRevealText
                    as="p"
                    text={kpi.value}
                    enableParticles
                    startOffset="start 98%"
                    endOffset="center 72%"
                    className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{kpi.label}</p>
                </div>
              ))}
            </motion.div>
          )}
        </section>

        {/* Kinetic [cafeteria]/2027 Directional Ticker Divider (Right-to-Left) */}
        {profile.marqueeItems.length > 0 && (
          <div className="border-y border-slate-200 dark:border-slate-800/90 bg-white/80 dark:bg-[#080d1a] py-3.5 overflow-hidden">
            <div
              className="animate-marquee-rtl text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap select-none"
              style={{
                maskImage:
                  'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
                WebkitMaskImage:
                  'linear-gradient(to right, transparent, black 8%, black 92%, transparent)',
              }}
            >
              {[0, 1].map((dup) => (
                <div
                  key={dup}
                  aria-hidden={dup === 1}
                  className="flex items-center gap-8 pr-8 shrink-0"
                >
                  {profile.marqueeItems.map((text, idx) => (
                    <span key={`${dup}-${idx}`} className="inline-flex items-center gap-8">
                      <span>{text}</span>
                      <span
                        aria-hidden="true"
                        className="text-blue-600 dark:text-lime-400 font-semibold"
                      >
                        →
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* [cafeteria]-Inspired Scroll-Progress Particle Morph & Cipher Showcase */}
        <ParticleMorphStatement
          text={lang === 'id' ? 'DATA KE KEPUTUSAN' : 'DATA TO DECISIONS'}
          eyebrow={
            lang === 'id'
              ? '[DATAVERSE] · RISET OPERASI & ANALITIK'
              : '[DATAVERSE] · OPERATIONS RESEARCH & ANALYTICS'
          }
          caption={
            profile.heroStackValue
              ? `${profile.heroFocusValue} · ${profile.heroStackValue}`
              : profile.heroFocusValue
          }
          theme={theme}
        />

        {/* Portfolio Grid Section */}
        <section id="portofolio" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4, ease: EASE_CURVE }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10"
          >
            <div>
              <ScrambleRevealText
                as="p"
                text={`[01] · ${t.nav.portfolio}`}
                className="font-mono text-xs text-blue-700 dark:text-lime-400 mb-2 tabular-nums"
              />
              <ScrambleRevealText
                as="h2"
                text={profile.portfolioHeading}
                enableParticles
                className="font-display text-3xl font-bold text-slate-900 dark:text-white tracking-tight text-balance"
              />
              {profile.portfolioSubtitle && (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl">
                  {profile.portfolioSubtitle}
                </p>
              )}
            </div>

            {/* Interactive Segmented Filter Buttons */}
            <div
              role="group"
              aria-label={lang === 'id' ? 'Filter kategori portofolio' : 'Filter portfolio category'}
              className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/75 dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'ALL'
                    ? 'bg-white dark:bg-lime-400 text-slate-900 dark:text-slate-950 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.portfolio.all}
              </button>
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white dark:bg-lime-400 text-slate-900 dark:text-slate-950 shadow-sm font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </motion.div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800 rounded-2xl h-80 animate-pulse"
                />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {t.portfolio.empty}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredItems.map((item, idx) => {
                const hasPhoto = Boolean(item.coverImageUrl.trim());
                const hasVideo =
                  Boolean(item.videoUrl.trim()) ||
                  item.galleryUrls.some((u) => isVideoMedia(u));
                const isWide = selectedCategory === 'ALL' && item.featured && idx === 0;
                const indexCode = String(idx + 1).padStart(2, '0');

                return (
                  <motion.article
                    key={item.id}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.08 }}
                    transition={{
                      duration: 0.4,
                      delay: Math.min(idx * 0.05, 0.25),
                      ease: EASE_CURVE,
                    }}
                    className={`relative group bg-white/90 dark:bg-[#0b1020]/90 backdrop-blur-sm border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/70 dark:hover:border-lime-400/60 rounded-2xl overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-1 ${
                      isWide ? 'md:col-span-2' : ''
                    }`}
                  >
                    {isWide && <CornerCrosshairs className="z-20" />}

                    <button
                      type="button"
                      onClick={() => setActiveProject(item)}
                      className="text-left flex flex-col flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                    >
                      <div className="w-full aspect-[16/10] bg-slate-100 dark:bg-[#070b17] overflow-hidden relative border-b border-slate-200/70 dark:border-slate-800/80">
                        {hasPhoto ? (
                          <MediaPreview
                            url={item.coverImageUrl}
                            alt={item.title}
                            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                            compact
                          />
                        ) : item.videoUrl.trim() ? (
                          <MediaPreview
                            url={item.videoUrl}
                            alt={item.title}
                            className="w-full h-full"
                            compact
                          />
                        ) : (
                          <ProjectVisual
                            visualKey={item.visualKey}
                            category={item.category}
                            title={item.title}
                          />
                        )}
                      </div>

                      <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                            <span className="truncate">
                              <span className="font-mono tabular-nums mr-1.5 text-slate-400 dark:text-slate-500">
                                [{indexCode}]
                              </span>
                              <span className="font-medium text-blue-700 dark:text-lime-400">{item.category}</span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{item.period}</span>
                            </span>
                            {(hasPhoto || hasVideo) && (
                              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 shrink-0">
                                {hasPhoto && <ImageIcon className="w-3.5 h-3.5" aria-label={t.portfolio.hasPhoto} />}
                                {hasVideo && <Film className="w-3.5 h-3.5" aria-label={t.portfolio.hasVideo} />}
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug group-hover:text-blue-700 dark:group-hover:text-lime-400 transition-colors">
                            {item.title}
                          </h3>
                          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 line-clamp-3 leading-relaxed">
                            {item.summary}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3 text-xs">
                          <span className="text-slate-500 dark:text-slate-400 truncate font-mono">
                            {item.tools.slice(0, 3).join(' · ')}
                          </span>
                          <span className="font-medium text-slate-900 dark:text-slate-100 inline-flex items-center gap-1 shrink-0 group-hover:text-blue-700 dark:group-hover:text-lime-400">
                            {t.portfolio.detail}
                            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </button>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>

        {/* Working Experience & Achievements */}
        <section
          id="pengalaman"
          className="border-t border-slate-200 dark:border-slate-800/90 bg-white/80 dark:bg-[#080d1a]/90 backdrop-blur-sm py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16">
            {/* Experience */}
            {experiences.length > 0 && (
              <div>
                <div className="flex items-center gap-2.5 text-xs font-mono font-medium text-blue-700 dark:text-lime-400 mb-2">
                  <Briefcase className="w-4 h-4" aria-hidden="true" />
                  <ScrambleRevealText text={`[02] · ${t.sections.careerKicker}`} />
                </div>
                <ScrambleRevealText
                  as="h2"
                  text={t.sections.experienceHeading}
                  enableParticles
                  className="font-display text-3xl font-bold text-slate-900 dark:text-white tracking-tight mb-8"
                />

                <div className="divide-y divide-slate-200 dark:divide-slate-800/90 border-y border-slate-200 dark:border-slate-800/90">
                  {experiences.map((exp, idx) => {
                    const bullets = exp.details
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean);
                    return (
                      <motion.div
                        key={exp.id}
                        initial={{ opacity: 0, y: 14 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.08 }}
                        transition={{ duration: 0.4, delay: idx * 0.05, ease: EASE_CURVE }}
                        className="py-8 grid grid-cols-1 lg:grid-cols-12 gap-6"
                      >
                        <div className="lg:col-span-4 space-y-1">
                          <p className="font-mono text-xs text-blue-700 dark:text-lime-400 tabular-nums">
                            {exp.period}
                          </p>
                          <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                            {exp.title}
                          </h3>
                          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{exp.subtitle}</p>
                          {exp.location && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">{exp.location}</p>
                          )}
                        </div>

                        <div className="lg:col-span-8 space-y-4">
                          <ul className="space-y-2.5 text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-5 marker:text-blue-600 dark:marker:text-lime-400">
                            {bullets.map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                          {exp.mediaUrl && (
                            <div className="pt-2 max-w-md aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                              <MediaPreview url={exp.mediaUrl} alt={exp.title} />
                            </div>
                          )}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Achievements */}
            {achievements.length > 0 && (
              <div>
                <div className="flex items-center gap-2.5 text-xs font-mono font-medium text-blue-700 dark:text-lime-400 mb-2">
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <ScrambleRevealText text={`[03] · ${t.sections.recognitionKicker}`} />
                </div>
                <ScrambleRevealText
                  as="h2"
                  text={t.sections.achievementsHeading}
                  enableParticles
                  className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight mb-8"
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {achievements.map((ach, idx) => (
                    <motion.div
                      key={ach.id}
                      initial={{ opacity: 0, y: 14 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.08 }}
                      transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_CURVE }}
                      className="relative p-6 bg-slate-50/90 dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-3 hover:border-blue-500/60 dark:hover:border-lime-400/50 transition-colors"
                    >
                      <CornerCrosshairs />
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums text-blue-700 dark:text-lime-400">{ach.period}</span>
                        <span>{ach.location}</span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                        {ach.title}
                      </h3>
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{ach.subtitle}</p>
                      {ach.details && (
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{ach.details}</p>
                      )}
                      {ach.mediaUrl && (
                        <div className="mt-3 aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                          <MediaPreview url={ach.mediaUrl} alt={ach.title} />
                        </div>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {/* Education, Certifications & Training */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-8">
                {educations.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono font-medium text-blue-700 dark:text-lime-400 mb-2">
                      <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      <ScrambleRevealText text={t.sections.academicKicker} />
                    </div>
                    <ScrambleRevealText
                      as="h2"
                      text={t.sections.educationHeading}
                      enableParticles
                      className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight mb-4"
                    />
                    <div className="space-y-4">
                      {educations.map((edu) => (
                        <div
                          key={edu.id}
                          className="relative p-6 bg-slate-50/90 dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-2"
                        >
                          <CornerCrosshairs />
                          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span>{edu.location}</span>
                            <span className="font-mono tabular-nums">{edu.period}</span>
                          </div>
                          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                            {edu.title}
                          </h3>
                          {edu.subtitle && (
                            <p className="text-sm text-slate-700 dark:text-slate-300">{edu.subtitle}</p>
                          )}
                          {edu.details && (
                            <p className="font-mono text-sm font-semibold text-blue-700 dark:text-lime-400 pt-1 tabular-nums whitespace-pre-line">
                              {edu.details}
                            </p>
                          )}
                          {edu.mediaUrl && (
                            <div className="mt-3 aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                              <MediaPreview url={edu.mediaUrl} alt={edu.title} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {certifications.length > 0 && (
                  <div>
                    <ScrambleRevealText
                      as="h3"
                      text={t.sections.certificationsHeading}
                      className="font-display text-xl font-bold text-slate-900 dark:text-white mb-4"
                    />
                    <div className="space-y-4">
                      {certifications.map((cert) => (
                        <div
                          key={cert.id}
                          className="relative p-6 bg-slate-50/90 dark:bg-[#0b1020] border border-slate-200 dark:border-slate-800/90 rounded-2xl space-y-2"
                        >
                          <CornerCrosshairs />
                          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span>{cert.subtitle}</span>
                            <span className="font-mono tabular-nums">{cert.period}</span>
                          </div>
                          <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                            {cert.title}
                          </h4>
                          {cert.location && (
                            <p className="font-mono text-xs text-blue-700 dark:text-lime-400">{cert.location}</p>
                          )}
                          {cert.details && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{cert.details}</p>
                          )}
                          {cert.mediaUrl && (
                            <div className="mt-3 aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                              <MediaPreview url={cert.mediaUrl} alt={cert.title} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {trainings.length > 0 && (
                <div className="lg:col-span-7">
                  <ScrambleRevealText
                    as="h2"
                    text={t.sections.trainingsHeading}
                    enableParticles
                    className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight mb-4"
                  />
                  <div className="divide-y divide-slate-200 dark:divide-slate-800/90 border-y border-slate-200 dark:border-slate-800/90">
                    {trainings.map((trn) => (
                      <div key={trn.id} className="py-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1">
                            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {trn.title}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-slate-300">{trn.subtitle}</p>
                            {trn.details && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{trn.details}</p>
                            )}
                          </div>
                          <span className="font-mono text-xs text-blue-700 dark:text-lime-400 whitespace-nowrap shrink-0 tabular-nums">
                            {trn.period}
                          </span>
                        </div>
                        {trn.mediaUrl && (
                          <div className="max-w-sm aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                            <MediaPreview url={trn.mediaUrl} alt={trn.title} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Skills & Languages */}
        <section id="keahlian" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.08 }}
            transition={{ duration: 0.4, ease: EASE_CURVE }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
          >
            <div>
              <ScrambleRevealText
                as="p"
                text={`[04] · ${t.nav.skills}`}
                className="font-mono text-xs text-blue-700 dark:text-lime-400 mb-2 tabular-nums"
              />
              <ScrambleRevealText
                as="h2"
                text={t.sections.skillsHeading}
                enableParticles
                className="font-display text-3xl font-bold text-slate-900 dark:text-white tracking-tight"
              />
              {profile.skillsSubtitle && (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                  {profile.skillsSubtitle}
                </p>
              )}
            </div>
            {profile.languagesText && (
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <span className="font-medium text-slate-900 dark:text-white">
                  {t.sections.languagesLabel}
                </span>{' '}
                {profile.languagesText}
              </div>
            )}
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {skillGroups.map((sg, idx) => {
              const formattedSkills = sg.details
                .split(/\n|,|·/)
                .map((s) => s.trim())
                .filter(Boolean)
                .join(' · ');
              return (
                <motion.div
                  key={sg.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.08 }}
                  transition={{ duration: 0.36, delay: idx * 0.04, ease: EASE_CURVE }}
                  className="group relative bg-white/85 dark:bg-[#0b1020]/90 backdrop-blur-sm border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 dark:hover:border-lime-400/50 rounded-2xl p-6 space-y-3 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-lime-400 transition-colors">
                      {sg.title}
                    </h3>
                    {sg.period && sg.period !== '-' && (
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{sg.period}</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {formattedSkills}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Contact Section: Dataverse Cosmos Showcase */}
        <section
          id="kontak"
          className="relative overflow-hidden border-t border-slate-200 dark:border-slate-800 bg-[#070b17] dark:bg-[#040710] text-white py-16 sm:py-20"
        >
          {/* Ambient Orbital Arc behind Contact */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 300"
            className="pointer-events-none absolute -right-24 top-1/2 -translate-y-1/2 w-[520px] h-[260px] text-blue-500/15 dark:text-lime-400/12"
            fill="none"
          >
            <circle cx="420" cy="150" r="210" stroke="currentColor" strokeWidth="1" strokeDasharray="5 7" />
            <circle cx="420" cy="150" r="145" stroke="currentColor" strokeWidth="0.75" />
          </svg>

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <ScrambleRevealText
                as="p"
                text="[05] · CONTACT"
                particleTone="light"
                scrambledClassName="text-slate-500/70"
                className="font-mono text-xs text-lime-400 tabular-nums"
              />
              <ScrambleRevealText
                as="h2"
                text={profile.contactHeading}
                enableParticles
                particleTone="light"
                scrambledClassName="text-slate-500/70"
                className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance"
              />
              {profile.contactDescription && (
                <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  {profile.contactDescription}
                </p>
              )}
            </div>

            <div className="lg:col-span-5 space-y-3">
              <a
                href={`mailto:${profile.publicEmail}`}
                className="flex items-center justify-between p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-lime-400/70 transition-colors group"
              >
                <span className="flex items-center gap-3 text-sm">
                  <Mail className="w-4 h-4 text-lime-400" aria-hidden="true" />
                  <span>{profile.publicEmail}</span>
                </span>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-lime-400 transition-colors" aria-hidden="true" />
              </a>
              <a
                href={profile.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-4 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-lime-400/70 transition-colors group"
              >
                <span className="flex items-center gap-3 text-sm">
                  <ArrowUpRight className="w-4 h-4 text-lime-400" aria-hidden="true" />
                  <span>{linkedinLabel}</span>
                </span>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-lime-400 transition-colors" aria-hidden="true" />
              </a>
              <div className="flex items-center justify-between p-4 rounded-xl bg-slate-900/40 border border-slate-800/70 text-sm text-slate-300">
                <span className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span className="font-mono tabular-nums">{profile.phoneDisplay}</span>
                </span>
                <span className="text-xs text-slate-400">{profile.location}</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="relative z-10 bg-[#040710] text-slate-400 py-6 border-t border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p>© {new Date().getFullYear()} {profile.fullName}. {t.footer.storedInCloud}</p>
          <div className="flex flex-wrap items-center gap-5">
            <div
              role="group"
              aria-label="Footer language switcher"
              className="inline-flex items-center gap-1 text-slate-400"
            >
              <button
                type="button"
                onClick={() => onChangeLang('id')}
                className={`cursor-pointer transition-colors ${
                  lang === 'id' ? 'text-lime-400 font-semibold' : 'hover:text-slate-200'
                }`}
              >
                ID
              </button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`cursor-pointer transition-colors ${
                  lang === 'en' ? 'text-lime-400 font-semibold' : 'hover:text-slate-200'
                }`}
              >
                EN
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.controls.lightMode}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.controls.darkMode}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadAtsCv}
              className="hover:text-lime-400 transition-colors cursor-pointer"
            >
              {t.footer.downloadAtsCv}
            </button>
            <a
              href={resolvedCvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              {t.footer.cvDocument}
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-1.5 hover:text-lime-400 transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>{t.footer.adminPanel}</span>
            </button>
          </div>
        </div>
      </footer>

      <ProjectLightbox item={activeProject} lang={lang} onClose={() => setActiveProject(null)} />
    </div>
  );
}
