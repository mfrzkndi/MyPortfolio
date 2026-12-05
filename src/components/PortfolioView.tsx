import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Briefcase,
  Download,
  Film,
  GraduationCap,
  Image as ImageIcon,
  Lock,
  Mail,
  MapPin,
  Menu,
  Phone,
  X,
} from 'lucide-react';
import { CV_PDF_PATH } from '../data/defaultPortfolio';
import {
  PORTFOLIO_CATEGORIES,
  type PortfolioCategory,
  type PortfolioItem,
  type ProfileSection,
  type SiteProfile,
} from '../types/portfolio';
import { isVideoMedia } from '../utils/media';
import { MediaPreview } from './MediaPreview';
import { ProjectLightbox } from './ProjectLightbox';
import { ProjectVisual } from './ProjectVisual';

interface PortfolioViewProps {
  profile: SiteProfile;
  items: PortfolioItem[];
  sections: ProfileSection[];
  isLoading: boolean;
  onNavigateAdmin: () => void;
}

type FilterOption = 'Semua' | PortfolioCategory;

export function PortfolioView({
  profile,
  items,
  sections,
  isLoading,
  onNavigateAdmin,
}: PortfolioViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<FilterOption>('Semua');
  const [activeProject, setActiveProject] = useState<PortfolioItem | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const availableCategories = useMemo(() => {
    const used = new Set(items.map((i) => i.category));
    return PORTFOLIO_CATEGORIES.filter((cat) => used.has(cat));
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'Semua') return items;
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-slate-50/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line wordmark */}
          <a
            href="#ringkasan"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('ringkasan');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {profile.brandName || profile.fullName}
          </a>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#ringkasan"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('ringkasan');
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Ringkasan
            </a>
            <a
              href="#portofolio"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('portofolio');
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Portofolio
            </a>
            <a
              href="#pengalaman"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('pengalaman');
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pengalaman
            </a>
            <a
              href="#keahlian"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('keahlian');
              }}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Keahlian
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="hover:text-blue-700 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={resolvedCvUrl}
              download="CV_Muhammad_Fahmi_Rizkiandi.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unduh CV</span>
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden w-11 h-11 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
            {[
              { id: 'ringkasan', label: 'Ringkasan' },
              { id: 'portofolio', label: 'Portofolio' },
              { id: 'pengalaman', label: 'Pengalaman' },
              { id: 'keahlian', label: 'Keahlian' },
            ].map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => scrollToSection(nav.id)}
                className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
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
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-blue-700 hover:bg-blue-50 rounded-lg"
            >
              Halaman Admin
            </button>
            <a
              href={resolvedCvUrl}
              download="CV_Muhammad_Fahmi_Rizkiandi.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Unduh CV (PDF)</span>
            </a>
          </div>
        )}
      </header>

      <main>
        {/* Hero Split */}
        <section id="ringkasan" className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between py-2">
              <div className="space-y-5">
                <p className="text-xs font-medium text-blue-700 tracking-normal">
                  {profile.roleTitle} · {profile.location}
                </p>
                <h1 className="font-display text-[clamp(2.15rem,4vw,3.4rem)] font-bold text-slate-900 leading-[1.08] tracking-tight text-balance">
                  {profile.headline}
                </h1>
                <p className="text-[15px] sm:text-base leading-relaxed text-slate-600 max-w-2xl">
                  {profile.summary}
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('portofolio')}
                  className="px-6 py-3 bg-blue-700 text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Jelajahi Portofolio
                </button>
                <a
                  href="#kontak"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('kontak');
                  }}
                  className="px-6 py-3 bg-white border border-slate-200 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Hubungi Saya
                </a>
                <a
                  href={resolvedCvUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-blue-700 transition-colors ml-auto sm:ml-2 whitespace-nowrap shrink-0"
                >
                  <span>Lihat CV Asli</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Right Visual Column */}
            <div className="lg:col-span-5">
              <div className="h-full min-h-[340px] bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
                {profile.avatarUrl.trim() ? (
                  <div className="relative h-64 lg:h-full min-h-[280px] bg-slate-900">
                    <MediaPreview
                      url={profile.avatarUrl}
                      alt={profile.fullName}
                      className="w-full h-full"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-6 text-white">
                      <p className="font-display text-lg font-semibold">{profile.fullName}</p>
                      <p className="text-xs text-slate-200">{profile.roleTitle}</p>
                    </div>
                  </div>
                ) : (
                  <div className="h-full p-7 bg-slate-900 text-white flex flex-col justify-between">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-xs text-blue-300 mb-1">PROFIL PROFESIONAL</p>
                        <h2 className="font-display text-2xl font-semibold tracking-tight">
                          {profile.fullName}
                        </h2>
                        {profile.heroOrgLabel && (
                          <p className="text-sm text-slate-300 mt-1">
                            {profile.heroOrgLabel}
                          </p>
                        )}
                      </div>
                      <div className="w-12 h-12 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center font-display text-lg font-bold text-blue-300 shrink-0">
                        {initials}
                      </div>
                    </div>

                    <div className="my-6 space-y-3 border-y border-slate-800 py-5">
                      {profile.heroFocusValue && (
                        <div className="flex items-center justify-between text-xs gap-4">
                          <span className="text-slate-400">Fokus Utama</span>
                          <span className="text-slate-100 font-medium text-right">
                            {profile.heroFocusValue}
                          </span>
                        </div>
                      )}
                      {profile.heroEducationValue && (
                        <div className="flex items-center justify-between text-xs gap-4">
                          <span className="text-slate-400">Pendidikan</span>
                          <span className="text-slate-100 font-medium text-right">
                            {profile.heroEducationValue}
                          </span>
                        </div>
                      )}
                      {profile.heroCertValue && (
                        <div className="flex items-center justify-between text-xs gap-4">
                          <span className="text-slate-400">Sertifikasi</span>
                          <span className="text-slate-100 font-medium text-right">
                            {profile.heroCertValue}
                          </span>
                        </div>
                      )}
                      {profile.heroStackValue && (
                        <div className="flex items-center justify-between text-xs gap-4">
                          <span className="text-slate-400">Stack Inti</span>
                          <span className="font-mono text-blue-300 text-right">
                            {profile.heroStackValue}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                        <span>{profile.location}</span>
                      </span>
                      {profile.heroBadgeValue && (
                        <span className="font-mono tabular-nums text-slate-300">
                          {profile.heroBadgeValue}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width KPI Strip Below Hero Split */}
          {profile.kpis.length > 0 && (
            <div
              className={`mt-10 grid grid-cols-2 ${
                profile.kpis.length >= 4
                  ? 'lg:grid-cols-4'
                  : profile.kpis.length === 3
                    ? 'lg:grid-cols-3'
                    : 'lg:grid-cols-2'
              } border border-slate-200 bg-white rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200`}
            >
              {profile.kpis.map((kpi, idx) => (
                <div key={`${kpi.value}-${idx}`} className="p-5 sm:p-6">
                  <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {kpi.value}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{kpi.label}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Subtle Editorial Marquee Divider (Right-to-Left) */}
        {profile.marqueeItems.length > 0 && (
          <div className="border-y border-slate-200 bg-white py-3.5 overflow-hidden">
            <div className="animate-marquee-rtl text-xs text-slate-500 whitespace-nowrap select-none">
              {[0, 1].map((dup) => (
                <div
                  key={dup}
                  aria-hidden={dup === 1}
                  className="flex items-center gap-8 pr-8 shrink-0"
                >
                  {profile.marqueeItems.map((text, idx) => (
                    <span key={`${dup}-${idx}`} className="inline-flex items-center gap-8">
                      <span>{text}</span>
                      <span aria-hidden="true">·</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Portfolio Grid Section */}
        <section id="portofolio" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight text-balance">
                {profile.portfolioHeading || 'Portofolio & Proyek Terpilih'}
              </h2>
              {profile.portfolioSubtitle && (
                <p className="text-sm text-slate-600 mt-2 max-w-2xl">
                  {profile.portfolioSubtitle}
                </p>
              )}
            </div>

            {/* Interactive Segmented Filter Buttons */}
            <div
              role="group"
              aria-label="Filter kategori portofolio"
              className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory('Semua')}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'Semua'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua
              </button>
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-slate-200 rounded-2xl h-80 animate-pulse"
                />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
              <p className="text-sm text-slate-600">
                Belum ada konten portofolio pada kategori ini.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredItems.map((item, idx) => {
                const hasPhoto = Boolean(item.coverImageUrl.trim());
                const hasVideo =
                  Boolean(item.videoUrl.trim()) ||
                  item.galleryUrls.some((u) => isVideoMedia(u));
                const isWide = selectedCategory === 'Semua' && item.featured && idx === 0;

                return (
                  <article
                    key={item.id}
                    className={`group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 ${
                      isWide ? 'md:col-span-2' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveProject(item)}
                      className="text-left flex flex-col flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                    >
                      <div className="w-full aspect-[16/10] bg-slate-100 overflow-hidden relative">
                        {hasPhoto ? (
                          <MediaPreview
                            url={item.coverImageUrl}
                            alt={item.title}
                            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.02]"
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
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-2">
                            <span className="truncate">
                              <span className="font-medium text-blue-700">{item.category}</span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">{item.period}</span>
                            </span>
                            {(hasPhoto || hasVideo) && (
                              <span className="inline-flex items-center gap-1.5 text-slate-600 shrink-0">
                                {hasPhoto && <ImageIcon className="w-3.5 h-3.5" aria-label="Memiliki foto" />}
                                {hasVideo && <Film className="w-3.5 h-3.5" aria-label="Memiliki video" />}
                              </span>
                            )}
                          </div>

                          <h3 className="font-display text-lg font-semibold text-slate-900 leading-snug group-hover:text-blue-700 transition-colors">
                            {item.title}
                          </h3>
                          <p className="text-sm text-slate-600 mt-2 line-clamp-3 leading-relaxed">
                            {item.summary}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
                          <span className="text-slate-500 truncate">
                            {item.tools.slice(0, 3).join(' · ')}
                          </span>
                          <span className="font-medium text-slate-900 inline-flex items-center gap-1 shrink-0 group-hover:text-blue-700">
                            Detail
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Working Experience & Achievements */}
        <section id="pengalaman" className="border-t border-slate-200 bg-white py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-16">
            {/* Experience */}
            {experiences.length > 0 && (
              <div>
                <div className="flex items-center gap-2.5 text-xs font-medium text-blue-700 mb-2">
                  <Briefcase className="w-4 h-4" aria-hidden="true" />
                  <span>Riwayat Karier</span>
                </div>
                <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight mb-8">
                  Pengalaman Kerja
                </h2>

                <div className="divide-y divide-slate-200 border-y border-slate-200">
                  {experiences.map((exp) => {
                    const bullets = exp.details
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean);
                    return (
                      <div key={exp.id} className="py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <div className="lg:col-span-4 space-y-1">
                          <p className="font-mono text-xs text-blue-700 tabular-nums">
                            {exp.period}
                          </p>
                          <h3 className="font-display text-xl font-semibold text-slate-900">
                            {exp.title}
                          </h3>
                          <p className="text-sm font-medium text-slate-700">{exp.subtitle}</p>
                          {exp.location && (
                            <p className="text-xs text-slate-500">{exp.location}</p>
                          )}
                        </div>

                        <div className="lg:col-span-8 space-y-4">
                          <ul className="space-y-2.5 text-[15px] text-slate-700 leading-relaxed list-disc pl-5">
                            {bullets.map((b, i) => (
                              <li key={i}>{b}</li>
                            ))}
                          </ul>
                          {exp.mediaUrl && (
                            <div className="pt-2 max-w-md aspect-video rounded-xl overflow-hidden border border-slate-200">
                              <MediaPreview url={exp.mediaUrl} alt={exp.title} />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Achievements */}
            {achievements.length > 0 && (
              <div>
                <div className="flex items-center gap-2.5 text-xs font-medium text-blue-700 mb-2">
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <span>Rekognisi & Inovasi</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mb-8">
                  Aktivitas & Pencapaian
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {achievements.map((ach) => (
                    <div
                      key={ach.id}
                      className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-blue-700">{ach.period}</span>
                        <span>{ach.location}</span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900">
                        {ach.title}
                      </h3>
                      <p className="text-sm font-medium text-slate-700">{ach.subtitle}</p>
                      {ach.details && (
                        <p className="text-sm text-slate-600 leading-relaxed">{ach.details}</p>
                      )}
                      {ach.mediaUrl && (
                        <div className="mt-3 aspect-video rounded-xl overflow-hidden border border-slate-200">
                          <MediaPreview url={ach.mediaUrl} alt={ach.title} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Education, Certifications & Training */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-8">
                {educations.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-blue-700 mb-2">
                      <GraduationCap className="w-4 h-4" aria-hidden="true" />
                      <span>Akademik</span>
                    </div>
                    <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight mb-4">
                      Pendidikan
                    </h2>
                    <div className="space-y-4">
                      {educations.map((edu) => (
                        <div
                          key={edu.id}
                          className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>{edu.location}</span>
                            <span className="font-mono tabular-nums">{edu.period}</span>
                          </div>
                          <h3 className="font-display text-lg font-semibold text-slate-900">
                            {edu.title}
                          </h3>
                          {edu.subtitle && (
                            <p className="text-sm text-slate-700">{edu.subtitle}</p>
                          )}
                          {edu.details && (
                            <p className="font-mono text-sm font-semibold text-blue-700 pt-1 tabular-nums whitespace-pre-line">
                              {edu.details}
                            </p>
                          )}
                          {edu.mediaUrl && (
                            <div className="mt-3 aspect-video rounded-xl overflow-hidden border border-slate-200">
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
                    <h3 className="font-display text-xl font-bold text-slate-900 mb-4">
                      Sertifikasi Kompetensi
                    </h3>
                    <div className="space-y-4">
                      {certifications.map((cert) => (
                        <div
                          key={cert.id}
                          className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span>{cert.subtitle}</span>
                            <span className="font-mono tabular-nums">{cert.period}</span>
                          </div>
                          <h4 className="font-display text-base font-semibold text-slate-900">
                            {cert.title}
                          </h4>
                          {cert.location && (
                            <p className="font-mono text-xs text-blue-700">{cert.location}</p>
                          )}
                          {cert.details && (
                            <p className="text-xs text-slate-600 leading-relaxed">{cert.details}</p>
                          )}
                          {cert.mediaUrl && (
                            <div className="mt-3 aspect-video rounded-xl overflow-hidden border border-slate-200">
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
                  <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight mb-4">
                    Pelatihan & Pengembangan
                  </h2>
                  <div className="divide-y divide-slate-200 border-y border-slate-200">
                    {trainings.map((trn) => (
                      <div key={trn.id} className="py-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="space-y-1">
                            <h3 className="font-display text-base font-semibold text-slate-900">
                              {trn.title}
                            </h3>
                            <p className="text-xs text-slate-600">{trn.subtitle}</p>
                            {trn.details && (
                              <p className="text-xs text-slate-500 leading-relaxed">{trn.details}</p>
                            )}
                          </div>
                          <span className="font-mono text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                            {trn.period}
                          </span>
                        </div>
                        {trn.mediaUrl && (
                          <div className="max-w-sm aspect-video rounded-xl overflow-hidden border border-slate-200">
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
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display text-3xl font-bold text-slate-900 tracking-tight">
                Kompetensi Teknis & Bahasa
              </h2>
              {profile.skillsSubtitle && (
                <p className="text-sm text-slate-600 mt-2">
                  {profile.skillsSubtitle}
                </p>
              )}
            </div>
            {profile.languagesText && (
              <div className="text-xs text-slate-600">
                <span className="font-medium text-slate-900">Bahasa:</span> {profile.languagesText}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {skillGroups.map((sg) => {
              const formattedSkills = sg.details
                .split(/\n|,|·/)
                .map((s) => s.trim())
                .filter(Boolean)
                .join(' · ');
              return (
                <div
                  key={sg.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {sg.title}
                    </h3>
                    {sg.period && sg.period !== '-' && (
                      <span className="text-xs font-mono text-slate-500">{sg.period}</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {formattedSkills}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Contact Section */}
        <section id="kontak" className="border-t border-slate-200 bg-slate-900 text-white py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                {profile.contactHeading || 'Terbuka untuk Diskusi Optimasi Operasi & Analitik Data'}
              </h2>
              {profile.contactDescription && (
                <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  {profile.contactDescription}
                </p>
              )}
            </div>

            <div className="lg:col-span-5 space-y-3">
              <a
                href={`mailto:${profile.publicEmail}`}
                className="flex items-center justify-between p-4 rounded-xl bg-slate-800/80 border border-slate-700 hover:border-blue-500 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm">
                  <Mail className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>{profile.publicEmail}</span>
                </span>
                <ArrowUpRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </a>
              <a
                href={profile.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-4 rounded-xl bg-slate-800/80 border border-slate-700 hover:border-blue-500 transition-colors"
              >
                <span className="flex items-center gap-3 text-sm">
                  <ArrowUpRight className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>{linkedinLabel}</span>
                </span>
                <ArrowUpRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </a>
              <div className="flex items-center justify-between p-4 rounded-xl bg-slate-800/40 border border-slate-800 text-sm text-slate-300">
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
      <footer className="bg-slate-950 text-slate-400 py-6 border-t border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p>© {new Date().getFullYear()} {profile.fullName}. Disimpan di Cloud Firestore.</p>
          <div className="flex items-center gap-6">
            <a
              href={resolvedCvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              Dokumen CV (PDF)
            </a>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Panel Admin</span>
            </button>
          </div>
        </div>
      </footer>

      <ProjectLightbox item={activeProject} onClose={() => setActiveProject(null)} />
    </div>
  );
}
