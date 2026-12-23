import { useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Info,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PORTFOLIO_ITEMS,
  DEFAULT_PROFILE_SECTIONS,
} from '../data/defaultPortfolio';
import {
  resolvePortfolioItemsForLanguage,
  resolveProfileForLanguage,
  resolveSectionsForLanguage,
} from '../i18n/localizeContent';
import type { Language } from '../i18n/translations';
import type {
  CoverLetterDraft,
  CoverLetterGenerateRequest,
  CoverLetterOutputLang,
  CoverLetterPortfolioContext,
  CoverLetterTone,
} from '../types/coverLetter';
import type {
  PortfolioItem,
  ProfileSection,
  SiteProfile,
} from '../types/portfolio';
import {
  buildContactHeaderSegments,
  buildCoverLetterPlainText,
  exportCoverLetterDocx,
  exportCoverLetterPdf,
  formatHeaderLocation,
  formatSubjectLine,
  parseInlineBoldSpans,
} from '../utils/coverLetterExporter';
import { generateTemplateCoverLetter } from '../utils/coverLetterTemplateGenerator';
import {
  buildTailoredCvPlainText,
  exportTailoredCvDocx,
  exportTailoredCvPdf,
} from '../utils/tailoredCvExporter';
import { TailoredCvWorkspace } from './TailoredCvWorkspace';

interface CoverLetterAgentPanelProps {
  user: User;
  siteProfile: SiteProfile;
  portfolioList: PortfolioItem[];
  sectionList: ProfileSection[];
  lang: Language;
}

type DraftSource = 'ai' | 'template';

class StaticBackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaticBackendUnavailableError';
  }
}

function getCoverLetterEndpoint(): string {
  const configuredBase = (import.meta.env.VITE_AI_API_BASE_URL || '')
    .trim()
    .replace(/\/+$/, '');
  return configuredBase
    ? `${configuredBase}/api/cover-letter/generate`
    : '/api/cover-letter/generate';
}

function buildPortfolioContext(
  profile: SiteProfile,
  portfolioList: PortfolioItem[],
  sectionList: ProfileSection[],
): CoverLetterPortfolioContext {
  const sourcePortfolio =
    portfolioList.length > 0 ? portfolioList : DEFAULT_PORTFOLIO_ITEMS;
  const publishedPortfolio = sourcePortfolio.some((p) => p.published)
    ? sourcePortfolio.filter((p) => p.published)
    : sourcePortfolio;

  const sourceSections =
    sectionList.length > 0 ? sectionList : DEFAULT_PROFILE_SECTIONS;
  const publishedSections = sourceSections.some((s) => s.published)
    ? sourceSections.filter((s) => s.published)
    : sourceSections;

  const byType = (type: ProfileSection['sectionType']) =>
    publishedSections.filter((s) => s.sectionType === type);

  return {
    fullName: profile.fullName,
    roleTitle: profile.roleTitle,
    location: profile.location,
    publicEmail: profile.publicEmail,
    phoneDisplay: profile.phoneDisplay,
    linkedinUrl: profile.linkedinUrl,
    portfolioUrl: profile.portfolioUrl,
    headline: profile.headline,
    summary: profile.summary,
    languagesText: profile.languagesText,
    kpis: profile.kpis.slice(0, 6).map((k) => ({
      value: k.value,
      label: k.label,
    })),
    projects: publishedPortfolio.slice(0, 12).map((p) => ({
      title: p.title,
      category: p.category,
      period: p.period,
      organization: p.organization,
      impactMetric: p.impactMetric,
      summary: p.summary,
      description: p.description,
      tools: p.tools.slice(0, 12),
    })),
    experiences: byType('experience').slice(0, 10).map((e) => ({
      title: e.title,
      subtitle: e.subtitle,
      period: e.period,
      location: e.location,
      details: e.details,
    })),
    educations: byType('education').slice(0, 6).map((e) => ({
      title: e.title,
      subtitle: e.subtitle,
      period: e.period,
      location: e.location,
      details: e.details,
    })),
    certifications: byType('certification').slice(0, 10).map((c) => ({
      title: c.title,
      subtitle: c.subtitle,
      period: c.period,
      location: c.location,
      details: c.details,
    })),
    trainings: byType('training').slice(0, 12).map((t) => ({
      title: t.title,
      subtitle: t.subtitle,
      period: t.period,
      details: t.details,
    })),
    achievements: byType('achievement').slice(0, 10).map((a) => ({
      title: a.title,
      subtitle: a.subtitle,
      period: a.period,
      location: a.location,
      details: a.details,
    })),
    skills: byType('skill').slice(0, 10).map((s) => ({
      title: s.title,
      period: s.period,
      details: s.details,
    })),
  };
}

export function CoverLetterAgentPanel({
  user,
  siteProfile,
  portfolioList,
  sectionList,
  lang,
}: CoverLetterAgentPanelProps) {
  const [jobRequirement, setJobRequirement] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [hiringManager, setHiringManager] = useState('');
  const [outputLanguage, setOutputLanguage] =
    useState<CoverLetterOutputLang>('auto');
  const [tone, setTone] = useState<CoverLetterTone>('professional');
  const [customNotes, setCustomNotes] = useState('');

  const [generating, setGenerating] = useState(false);
  const [refining, setRefining] = useState(false);
  const [refinementInstruction, setRefinementInstruction] = useState('');
  const [draft, setDraft] = useState<CoverLetterDraft | null>(null);
  const [draftSource, setDraftSource] = useState<DraftSource>('ai');
  const [activeDoc, setActiveDoc] = useState<'coverLetter' | 'cv'>('coverLetter');
  const [editMode, setEditMode] = useState(false);

  const [errorText, setErrorText] = useState('');
  const [noticeText, setNoticeText] = useState('');
  const [fallbackNotice, setFallbackNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const hasRemoteWorkerConfigured = Boolean(
    (import.meta.env.VITE_AI_API_BASE_URL || '').trim(),
  );

  const targetContextLanguage: Language = useMemo(() => {
    if (outputLanguage === 'en' || outputLanguage === 'id') {
      return outputLanguage;
    }
    const lower = jobRequirement.toLowerCase();
    const idHits = (
      lower.match(
        /\b(dan|yang|untuk|dengan|kualifikasi|tanggung|jawab|pengalaman|perusahaan|kemampuan|diutamakan|lowongan)\b/g,
      ) || []
    ).length;
    const enHits = (
      lower.match(
        /\b(the|and|with|requirements|responsibilities|experience|qualifications|skills|preferred|company|ability)\b/g,
      ) || []
    ).length;
    if (enHits > idHits) return 'en';
    if (idHits > enHits) return 'id';
    return lang;
  }, [outputLanguage, jobRequirement, lang]);

  const portfolioContext = useMemo(() => {
    const localizedProfile = resolveProfileForLanguage(
      siteProfile,
      targetContextLanguage,
    );
    const localizedPortfolio = resolvePortfolioItemsForLanguage(
      portfolioList,
      targetContextLanguage,
    );
    const localizedSections = resolveSectionsForLanguage(
      sectionList,
      targetContextLanguage,
    );
    return buildPortfolioContext(
      localizedProfile,
      localizedPortfolio,
      localizedSections,
    );
  }, [siteProfile, portfolioList, sectionList, targetContextLanguage]);

  const callGenerateApi = async (
    payload: CoverLetterGenerateRequest,
  ): Promise<CoverLetterDraft> => {
    const endpoint = getCoverLetterEndpoint();
    const idToken = await user.getIdToken();

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new StaticBackendUnavailableError(
        lang === 'id'
          ? 'Server proxy AI tidak dapat dijangkau.'
          : 'AI proxy server is unreachable.',
      );
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new StaticBackendUnavailableError(
        lang === 'id'
          ? 'Hosting statis belum terhubung ke proxy Cloudflare Worker.'
          : 'Static hosting is not yet connected to a Cloudflare Worker proxy.',
      );
    }

    const data = (await res.json()) as {
      draft?: CoverLetterDraft;
      error?: string;
    };

    if (!res.ok || !data.draft) {
      throw new Error(
        data.error ||
          (lang === 'id'
            ? 'Gagal menghasilkan cover letter dari server.'
            : 'Failed to generate cover letter from server.'),
      );
    }

    return data.draft;
  };

  const runTemplateGeneration = (reasonNotice?: string) => {
    setErrorText('');
    setNoticeText('');

    if (jobRequirement.trim().length < 15) {
      setErrorText(
        lang === 'id'
          ? 'Masukkan deskripsi atau persyaratan lowongan minimal 15 karakter agar template dapat mencocokkan portofolio Anda.'
          : 'Please paste at least 15 characters of the job requirement to match your portfolio.',
      );
      return;
    }

    const generated = generateTemplateCoverLetter({
      jobRequirement: jobRequirement.trim(),
      targetRole: targetRole.trim(),
      companyName: companyName.trim(),
      hiringManager: hiringManager.trim(),
      outputLanguage,
      tone,
      customNotes: customNotes.trim(),
      portfolioContext,
    });

    setDraft(generated);
    setDraftSource('template');
    setActiveDoc('coverLetter');
    setEditMode(false);
    if (reasonNotice) {
      setFallbackNotice(reasonNotice);
    } else {
      setFallbackNotice('');
      setNoticeText(
        lang === 'id'
          ? 'Cover letter dan CV ATS tersinkron disusun melalui Mode Template Portofolio dan siap diedit atau diunduh ke PDF & DOCX.'
          : 'Synchronized cover letter and ATS CV generated via Portfolio Template Mode and ready for editing or PDF & DOCX export.',
      );
    }
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setNoticeText('');
    setFallbackNotice('');

    if (jobRequirement.trim().length < 15) {
      setErrorText(
        lang === 'id'
          ? 'Masukkan deskripsi atau persyaratan lowongan minimal 15 karakter agar AI dapat menganalisis kebutuhan posisi.'
          : 'Please paste at least 15 characters of the job requirement so the AI agent can analyze the role.',
      );
      return;
    }

    setGenerating(true);
    try {
      const generated = await callGenerateApi({
        jobRequirement: jobRequirement.trim(),
        targetRole: targetRole.trim(),
        companyName: companyName.trim(),
        hiringManager: hiringManager.trim(),
        outputLanguage,
        tone,
        customNotes: customNotes.trim(),
        portfolioContext,
      });
      setDraft(generated);
      setDraftSource('ai');
      setActiveDoc('coverLetter');
      setEditMode(false);
      setNoticeText(
        lang === 'id'
          ? 'Cover letter dan CV ATS berhasil disesuaikan secara sinkron dengan job requirement & portofolio Anda.'
          : 'Cover letter and tailored ATS CV successfully synchronized with your job requirement and portfolio.',
      );
    } catch (err) {
      if (err instanceof StaticBackendUnavailableError) {
        runTemplateGeneration(
          lang === 'id'
            ? 'Backend AI (Cloudflare Worker) belum terhubung di hosting statis ini, sehingga draf dibuat otomatis memakai Mode Template Portofolio. Anda tetap dapat mengedit isi surat dan mengunduh PDF & DOCX.'
            : 'AI backend proxy is not connected on this static host yet, so a draft was generated automatically via Portfolio Template Mode. You can still edit everything and download PDF & DOCX.',
        );
      } else {
        setErrorText(
          err instanceof Error
            ? err.message
            : lang === 'id'
              ? 'Terjadi kesalahan saat memanggil AI Agent.'
              : 'An error occurred while contacting the AI Agent.',
        );
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleRefine = async (instructionText: string) => {
    const cleanInstruction = instructionText.trim();
    if (!draft || !cleanInstruction || refining || generating) return;

    setErrorText('');
    setNoticeText('');
    setFallbackNotice('');
    setRefining(true);
    try {
      const updated = await callGenerateApi({
        jobRequirement: jobRequirement.trim(),
        targetRole: targetRole.trim(),
        companyName: companyName.trim(),
        hiringManager: hiringManager.trim(),
        outputLanguage,
        tone,
        customNotes: customNotes.trim(),
        refinementInstruction: cleanInstruction,
        previousDraft: draft,
        portfolioContext,
      });
      setDraft(updated);
      setDraftSource('ai');
      setRefinementInstruction('');
      setNoticeText(
        lang === 'id'
          ? 'Draf cover letter dan CV ATS tersinkron berhasil diperbarui sesuai instruksi revisi Anda.'
          : 'Synchronized cover letter and tailored ATS CV updated with your refinement instruction.',
      );
    } catch (err) {
      if (err instanceof StaticBackendUnavailableError) {
        setFallbackNotice(
          lang === 'id'
            ? 'Revisi AI memerlukan proxy Cloudflare Worker yang aktif. Gunakan tab "Edit Isi Surat" untuk mengubah paragraf secara langsung.'
            : 'AI follow-up refinement requires an active Cloudflare Worker proxy. Use "Edit Letter" to modify paragraphs directly.',
        );
      } else {
        setErrorText(
          err instanceof Error
            ? err.message
            : lang === 'id'
              ? 'Gagal merevisi draf cover letter.'
              : 'Failed to refine cover letter draft.',
        );
      }
    } finally {
      setRefining(false);
    }
  };

  const handleCopyText = async () => {
    if (!draft) return;
    const isCv = activeDoc === 'cv' && Boolean(draft.tailoredCv);
    const plain = isCv
      ? buildTailoredCvPlainText(draft, draft.tailoredCv!, siteProfile)
      : buildCoverLetterPlainText(draft, siteProfile);
    try {
      await navigator.clipboard.writeText(plain);
      setCopied(true);
      setNoticeText(
        isCv
          ? lang === 'id'
            ? 'Teks CV ATS tersinkron disalin ke clipboard.'
            : 'Tailored ATS CV copied to clipboard.'
          : lang === 'id'
            ? 'Teks cover letter disalin ke clipboard.'
            : 'Cover letter copied to clipboard.',
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorText(
        lang === 'id'
          ? 'Browser membatasi akses clipboard otomatis. Gunakan mode Edit untuk menyalin manual.'
          : 'Browser blocked automatic clipboard access. Switch to Edit mode to copy manually.',
      );
    }
  };

  const handleDownloadPdf = () => {
    if (!draft) return;
    setErrorText('');
    const isCv = activeDoc === 'cv' && Boolean(draft.tailoredCv);
    const filename = isCv
      ? exportTailoredCvPdf(draft, draft.tailoredCv!, siteProfile)
      : exportCoverLetterPdf(draft, siteProfile);
    setNoticeText(
      lang === 'id'
        ? `File PDF berhasil dibuat (${filename}).`
        : `PDF exported (${filename}).`,
    );
  };

  const handleDownloadBothPdf = () => {
    if (!draft) return;
    setErrorText('');
    const letterFile = exportCoverLetterPdf(draft, siteProfile);
    if (draft.tailoredCv) {
      const cvFile = exportTailoredCvPdf(draft, draft.tailoredCv, siteProfile);
      setNoticeText(
        lang === 'id'
          ? `Paket 2 PDF berhasil diunduh: ${letterFile} & ${cvFile}.`
          : `Downloaded both PDFs: ${letterFile} & ${cvFile}.`,
      );
    } else {
      setNoticeText(
        lang === 'id'
          ? `File PDF berhasil dibuat (${letterFile}).`
          : `PDF exported (${letterFile}).`,
      );
    }
  };

  const handleDownloadDocx = async () => {
    if (!draft || exportingDocx) return;
    setErrorText('');
    setExportingDocx(true);
    try {
      const isCv = activeDoc === 'cv' && Boolean(draft.tailoredCv);
      const filename = isCv
        ? await exportTailoredCvDocx(draft, draft.tailoredCv!, siteProfile)
        : await exportCoverLetterDocx(draft, siteProfile);
      setNoticeText(
        lang === 'id'
          ? `File Word DOCX berhasil dibuat (${filename}).`
          : `Word DOCX exported (${filename}).`,
      );
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal membuat file DOCX.'
            : 'Failed to generate DOCX file.',
      );
    } finally {
      setExportingDocx(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600';

  const quickRefinements =
    lang === 'id'
      ? [
          {
            label: 'Buat lebih ringkas',
            prompt:
              'Persingkat draf agar lebih padat, lugas, dan nyaman dibaca di satu halaman A4 tanpa menghilangkan bukti proyek utama.',
          },
          {
            label: 'Tonjolkan dampak metrik & ROI',
            prompt:
              'Perkuat penekanan pada pencapaian terukur, efisiensi armada, serta hasil proyek nyata dari portofolio.',
          },
          {
            label: 'Tulis ulang dalam Bahasa Inggris',
            prompt:
              'Ubah seluruh surat lamaran ini menjadi Bahasa Inggris profesional yang natural dan persuasif.',
          },
          {
            label: 'Tulis ulang dalam Bahasa Indonesia',
            prompt:
              'Ubah seluruh surat lamaran ini menjadi Bahasa Indonesia formal profesional sambil menjaga istilah teknis asli.',
          },
        ]
      : [
          {
            label: 'Make more concise',
            prompt:
              'Tighten the cover letter to be sharper and fit comfortably on a single A4 page while preserving key portfolio evidence.',
          },
          {
            label: 'Emphasize measurable impact',
            prompt:
              'Place stronger emphasis on operational outcomes, quantifiable fleet efficiency, and verified project results.',
          },
          {
            label: 'Rewrite in English',
            prompt: 'Rewrite the entire cover letter in polished, persuasive business English.',
          },
          {
            label: 'Rewrite in Indonesian',
            prompt:
              'Rewrite the entire cover letter in polished formal Indonesian while keeping technical terms intact.',
          },
        ];

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {lang === 'id'
              ? 'AI Cover Letter & CV ATS'
              : 'AI Cover Letter & ATS CV'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {lang === 'id'
              ? 'Tempel job requirement lowongan kerja. AI Agent atau Mode Template Portofolio menyusun Cover Letter dan CV ATS secara sinkron berdasarkan proyek, pengalaman, serta sertifikasi Anda—siap ekspor PDF & DOCX.'
              : 'Paste any job requirement. The AI agent or Portfolio Template Mode builds a synchronized Cover Letter and tailored ATS CV grounded in your portfolio—ready for PDF & DOCX export.'}
          </p>
        </div>
      </div>

      {errorText && (
        <div className="p-4 rounded-xl border bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200 text-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 flex-1 min-w-[240px]">
            <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-red-700 dark:text-red-400" />
            <span>{errorText}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {jobRequirement.trim().length >= 15 && (
              <button
                type="button"
                onClick={() => runTemplateGeneration()}
                className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-red-300 dark:border-red-700 text-xs font-medium text-red-900 dark:text-red-100 hover:bg-white dark:hover:bg-slate-900 cursor-pointer"
              >
                {lang === 'id' ? 'Pakai Mode Template' : 'Use Template Mode'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setErrorText('')}
              className="text-xs font-medium underline shrink-0 cursor-pointer"
            >
              {lang === 'id' ? 'Tutup' : 'Dismiss'}
            </button>
          </div>
        </div>
      )}

      {fallbackNotice && (
        <div className="p-4 rounded-xl border bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-sm flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <span>{fallbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setFallbackNotice('')}
            className="text-xs font-medium underline shrink-0 cursor-pointer"
          >
            {lang === 'id' ? 'Tutup' : 'Dismiss'}
          </button>
        </div>
      )}

      {noticeText && (
        <div className="p-4 rounded-xl border bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-sm flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{noticeText}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeText('')}
            className="text-xs font-medium underline shrink-0 cursor-pointer"
          >
            {lang === 'id' ? 'Tutup' : 'Dismiss'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Job Requirement Form & Portfolio Context Strip */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
        >
          {/* Context summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Sumber Data Portofolio Aktif'
                : 'Active Portfolio Knowledge Base'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {portfolioContext.fullName} · {portfolioContext.projects.length}{' '}
              {lang === 'id' ? 'proyek' : 'projects'} ·{' '}
              {portfolioContext.experiences.length}{' '}
              {lang === 'id' ? 'pengalaman' : 'experiences'} ·{' '}
              {portfolioContext.certifications.length}{' '}
              {lang === 'id' ? 'sertifikasi' : 'certifications'}
            </p>
            {hasRemoteWorkerConfigured && (
              <p className="text-[11px] font-mono text-emerald-700 dark:text-lime-400">
                {lang === 'id'
                  ? 'Proxy AI Cloudflare Worker terhubung'
                  : 'Cloudflare Worker AI proxy connected'}
              </p>
            )}
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {lang === 'id'
                ? 'Job Requirement / Deskripsi Lowongan *'
                : 'Job Requirement / Posting Description *'}
            </span>
            <textarea
              rows={7}
              required
              value={jobRequirement}
              onChange={(e) => setJobRequirement(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Tempel kualifikasi, tanggung jawab, dan skill yang diminta dari lowongan kerja di sini...'
                  : 'Paste responsibilities, qualifications, and required tools from the job posting here...'
              }
              className={inputCls}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {lang === 'id'
                  ? 'Posisi Target (Opsional)'
                  : 'Target Role (Optional)'}
              </span>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Contoh: Senior Data Analyst'
                    : 'e.g. Senior Data Analyst'
                }
                className={inputCls}
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {lang === 'id'
                  ? 'Nama Perusahaan (Opsional)'
                  : 'Company Name (Optional)'}
              </span>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Contoh: PT Adaro Energy'
                    : 'e.g. PT Adaro Energy'
                }
                className={inputCls}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {lang === 'id' ? 'Kepada / HR (Opsional)' : 'Recipient (Optional)'}
              </span>
              <input
                type="text"
                value={hiringManager}
                onChange={(e) => setHiringManager(e.target.value)}
                placeholder={lang === 'id' ? 'Tim Rekrutmen' : 'Hiring Manager'}
                className={inputCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {lang === 'id' ? 'Bahasa Surat' : 'Letter Language'}
              </span>
              <select
                value={outputLanguage}
                onChange={(e) =>
                  setOutputLanguage(e.target.value as CoverLetterOutputLang)
                }
                className={inputCls}
              >
                <option value="auto">
                  {lang === 'id'
                    ? 'Otomatis ikuti lowongan'
                    : 'Auto-match posting'}
                </option>
                <option value="id">Bahasa Indonesia</option>
                <option value="en">English</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {lang === 'id' ? 'Gaya Bahasa' : 'Tone'}
              </span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as CoverLetterTone)}
                className={inputCls}
              >
                <option value="professional">
                  {lang === 'id' ? 'Profesional' : 'Professional'}
                </option>
                <option value="executive">
                  {lang === 'id' ? 'Eksekutif & Strategis' : 'Executive'}
                </option>
                <option value="technical">
                  {lang === 'id' ? 'Teknis & Analitis' : 'Technical'}
                </option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {lang === 'id'
                ? 'Catatan Fokus Tambahan (Opsional)'
                : 'Custom Focus Notes (Optional)'}
            </span>
            <textarea
              rows={2}
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Contoh: Tekankan proyek Auto Dispatch System, sertifikasi BNSP POP, dan kesiapan penempatan site...'
                  : 'e.g. Highlight Auto Dispatch System, BNSP POP certification, and readiness for site rotation...'
              }
              className={inputCls}
            />
          </label>

          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={generating || refining}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-700 dark:bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>
                {generating
                  ? lang === 'id'
                    ? 'Menyusun Cover Letter & CV ATS...'
                    : 'Drafting Cover Letter & ATS CV...'
                  : lang === 'id'
                    ? 'Buat Cover Letter & CV ATS'
                    : 'Generate Cover Letter & ATS CV'}
              </span>
            </button>

            <button
              type="button"
              disabled={generating || refining}
              onClick={() => runTemplateGeneration()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {lang === 'id'
                  ? 'Buat Cepat via Template Portofolio (Tanpa AI)'
                  : 'Quick Draft via Portfolio Template (Offline)'}
              </span>
            </button>
          </div>
        </form>

        {/* RIGHT COLUMN: Analysis, Refinement, Preview/Edit & Export */}
        <div className="lg:col-span-7 space-y-5">
          {!draft ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  {lang === 'id' ? 'Alur Kerja Agent' : 'Agent Workflow'}
                </p>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Cover Letter & CV ATS Tersinkron'
                    : 'Synchronized Cover Letter & ATS CV'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'id'
                    ? 'Satu kali generate menghasilkan dua dokumen yang selaras (bahasa, posisi target, proyek unggulan, dan kata kunci ATS). Jika backend AI belum aktif, Mode Template Portofolio tetap membuat keduanya secara otomatis.'
                    : 'One generation creates two aligned documents (same language, target positioning, top projects, and ATS keywords). If the AI proxy is offline, Portfolio Template Mode still generates both automatically.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-lime-400">
                    01
                  </span>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Pemetaan Bukti & ATS'
                      : 'Evidence & Keyword Match'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {lang === 'id'
                      ? 'Menyelaraskan kata kunci lowongan dengan proyek dan pengalaman nyata tanpa mengarang data.'
                      : 'Aligns job keywords with verified projects and experience with zero fabrication.'}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-lime-400">
                    02
                  </span>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Edit Surat & CV' : 'Edit Letter & CV'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {lang === 'id'
                      ? 'Revisi serentak dengan AI atau sunting langsung tiap bagian Cover Letter dan CV ATS.'
                      : 'Refine both together via AI or edit every Cover Letter and ATS CV section inline.'}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <span className="font-mono text-xs font-semibold text-blue-700 dark:text-lime-400">
                    03
                  </span>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Ekspor Paket Lengkap' : 'Export Full Packet'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {lang === 'id'
                      ? 'Unduh PDF & DOCX masing-masing dokumen atau paket 2 PDF siap kirim sekaligus.'
                      : 'Download individual PDF & DOCX files or grab both PDFs together in one click.'}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Match & Evidence Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      {draft.detectedCompany} · {draft.detectedRole} ·{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        {draftSource === 'ai'
                          ? lang === 'id'
                            ? 'AI Agent'
                            : 'AI Agent'
                          : lang === 'id'
                            ? 'Mode Template Portofolio'
                            : 'Portfolio Template Mode'}
                      </span>
                    </p>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {lang === 'id'
                        ? 'Analisis Kecocokan Portofolio'
                        : 'Portfolio Alignment Analysis'}
                    </h2>
                  </div>
                  <div className="px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-right">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id' ? 'Skor Kesesuaian' : 'Match Score'}
                    </p>
                    <p className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-lime-400">
                      {draft.matchScore}%
                    </p>
                  </div>
                </div>

                {draft.agentSummary && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {draft.agentSummary}
                  </p>
                )}

                {draft.matchedHighlights.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {lang === 'id'
                        ? 'Pemetaan Kebutuhan Lowongan ke Bukti Portofolio:'
                        : 'Requirement-to-Portfolio Evidence Mapping:'}
                    </p>
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/70 dark:bg-slate-950/60">
                      {draft.matchedHighlights.map((item, idx) => (
                        <div key={idx} className="p-3 text-xs space-y-1">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {item.requirement}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">
                            {item.portfolioEvidence}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {draft.selectedProjectTitles.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <strong className="text-slate-700 dark:text-slate-200">
                      {lang === 'id' ? 'Proyek disorot: ' : 'Highlighted projects: '}
                    </strong>
                    {draft.selectedProjectTitles.join(' · ')}
                  </p>
                )}

                {draft.tailoredCv && draft.tailoredCv.atsKeywords.length > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <strong className="text-slate-700 dark:text-slate-200">
                      {lang === 'id' ? 'Kata kunci ATS sinkron: ' : 'Synced ATS keywords: '}
                    </strong>
                    <span className="font-mono text-[11px] text-blue-700 dark:text-lime-400">
                      {draft.tailoredCv.atsKeywords.join(', ')}
                    </span>
                  </p>
                )}
              </div>

              {/* Quick AI Refinement Card (shown when AI mode or proxy configured) */}
              {draftSource === 'ai' ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'id'
                      ? 'Instruksi Revisi Lanjutan (Memperbarui Surat & CV ATS Sekaligus)'
                      : 'Follow-up AI Refinement (Updates Both Letter & ATS CV)'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {quickRefinements.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={refining || generating}
                        onClick={() => void handleRefine(preset.prompt)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-600 dark:hover:border-blue-500 disabled:opacity-50 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={refinementInstruction}
                      onChange={(e) => setRefinementInstruction(e.target.value)}
                      placeholder={
                        lang === 'id'
                          ? 'Contoh: Tambahkan penekanan pada pengalaman SQL & dashboard Power BI...'
                          : 'e.g. Emphasize SQL Server data pipelines and Power BI executive dashboards...'
                      }
                      className={inputCls}
                    />
                    <button
                      type="button"
                      disabled={refining || generating || !refinementInstruction.trim()}
                      onClick={() => void handleRefine(refinementInstruction)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 border border-transparent dark:border-slate-700 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${refining ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {refining
                          ? lang === 'id'
                            ? 'Merevisi...'
                            : 'Refining...'
                          : lang === 'id'
                            ? 'Terapkan Revisi'
                            : 'Apply Revision'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {lang === 'id'
                      ? 'Ubah Bahasa Surat atau Gaya Bahasa di form kiri lalu klik perbarui template, atau klik "Edit Isi Surat" di bawah untuk menyunting langsung.'
                      : 'Adjust Letter Language or Tone on the left to refresh the template, or click "Edit Letter" below to customize paragraphs directly.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => runTemplateGeneration()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {lang === 'id' ? 'Perbarui Template' : 'Refresh Template'}
                    </span>
                  </button>
                </div>
              )}

              {/* Action Bar + Synced Document Workspace */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {/* Document Switcher Strip */}
                {draft.tailoredCv && (
                  <div className="px-4 sm:px-6 pt-3.5 pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900">
                    <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setActiveDoc('coverLetter')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          activeDoc === 'coverLetter'
                            ? 'bg-blue-700 text-white dark:bg-lime-400 dark:text-slate-950 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cover Letter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDoc('cv')}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          activeDoc === 'cv'
                            ? 'bg-blue-700 text-white dark:bg-lime-400 dark:text-slate-950 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {lang === 'id' ? 'CV ATS (Tersinkron)' : 'Tailored ATS CV'}
                        </span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadBothPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {lang === 'id' ? 'Unduh Paket (2 PDF)' : 'Download Both (PDF)'}
                      </span>
                    </button>
                  </div>
                )}

                <div className="p-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/60">
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                        !editMode
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {lang === 'id' ? 'Pratinjau Dokumen' : 'Preview'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditMode(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                        editMode
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {activeDoc === 'cv'
                          ? lang === 'id'
                            ? 'Edit Isi CV'
                            : 'Edit CV'
                          : lang === 'id'
                            ? 'Edit Isi Surat'
                            : 'Edit Letter'}
                      </span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyText()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {copied
                          ? lang === 'id'
                            ? 'Tersalin'
                            : 'Copied'
                          : lang === 'id'
                            ? 'Salin Teks'
                            : 'Copy Text'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 border border-transparent dark:border-slate-700 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {activeDoc === 'cv' ? 'PDF CV ATS' : 'Download PDF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingDocx}
                      onClick={() => void handleDownloadDocx()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs font-medium hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {exportingDocx
                          ? 'DOCX...'
                          : activeDoc === 'cv'
                            ? 'DOCX CV ATS'
                            : 'Download DOCX'}
                      </span>
                    </button>
                  </div>
                </div>

                {activeDoc === 'cv' && draft.tailoredCv ? (
                  <TailoredCvWorkspace
                    draft={draft}
                    cv={draft.tailoredCv}
                    siteProfile={siteProfile}
                    editMode={editMode}
                    lang={lang}
                    inputCls={inputCls}
                    onChangeCv={(nextCv) =>
                      setDraft({ ...draft, tailoredCv: nextCv })
                    }
                  />
                ) : editMode ? (
                  <div className="p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id' ? 'Perihal / Subject' : 'Subject Line'}
                        </span>
                        <input
                          type="text"
                          value={draft.subjectLine}
                          onChange={(e) =>
                            setDraft({ ...draft, subjectLine: e.target.value })
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id' ? 'Tanggal Surat' : 'Date Line'}
                        </span>
                        <input
                          type="text"
                          value={draft.dateLine}
                          onChange={(e) =>
                            setDraft({ ...draft, dateLine: e.target.value })
                          }
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id'
                            ? 'Alamat / Penerima (1 baris per entri)'
                            : 'Recipient Lines (one per line)'}
                        </span>
                        <textarea
                          rows={3}
                          value={draft.recipientLines.join('\n')}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              recipientLines: e.target.value
                                .split('\n')
                                .map((l) => l.trimEnd()),
                            })
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id' ? 'Salam Pembuka' : 'Salutation'}
                        </span>
                        <input
                          type="text"
                          value={draft.salutation}
                          onChange={(e) =>
                            setDraft({ ...draft, salutation: e.target.value })
                          }
                          className={inputCls}
                        />
                      </label>
                    </div>

                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Paragraf Pembuka' : 'Opening Paragraph'}
                      </span>
                      <textarea
                        rows={4}
                        value={draft.openingParagraph}
                        onChange={(e) =>
                          setDraft({ ...draft, openingParagraph: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>

                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id'
                          ? 'Paragraf Pengantar Poin Pengalaman'
                          : 'Highlights Bridge Paragraph'}
                      </span>
                      <textarea
                        rows={3}
                        value={draft.highlightsIntroParagraph || ''}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            highlightsIntroParagraph: e.target.value,
                          })
                        }
                        className={inputCls}
                      />
                    </label>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id'
                            ? 'Poin Utama Pengalaman (Bullet Highlights)'
                            : 'Experience Bullet Highlights'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              experienceHighlights: [
                                ...(draft.experienceHighlights || []),
                                {
                                  title:
                                    lang === 'id'
                                      ? 'Kompetensi Utama'
                                      : 'Key Competency',
                                  description: '',
                                },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {lang === 'id' ? 'Tambah Poin' : 'Add Highlight'}
                          </span>
                        </button>
                      </div>

                      {(draft.experienceHighlights || []).map((item, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {lang === 'id'
                                ? `Poin ${idx + 1}`
                                : `Highlight ${idx + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  experienceHighlights: (
                                    draft.experienceHighlights || []
                                  ).filter((_, i) => i !== idx),
                                })
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                              <span>{lang === 'id' ? 'Hapus' : 'Remove'}</span>
                            </button>
                          </div>
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => {
                              const next = [
                                ...(draft.experienceHighlights || []),
                              ];
                              next[idx] = { ...item, title: e.target.value };
                              setDraft({ ...draft, experienceHighlights: next });
                            }}
                            placeholder={
                              lang === 'id'
                                ? 'Judul Poin (Tebal)'
                                : 'Bold Lead-in Title'
                            }
                            className={inputCls}
                          />
                          <textarea
                            rows={3}
                            value={item.description}
                            onChange={(e) => {
                              const next = [
                                ...(draft.experienceHighlights || []),
                              ];
                              next[idx] = {
                                ...item,
                                description: e.target.value,
                              };
                              setDraft({ ...draft, experienceHighlights: next });
                            }}
                            placeholder={
                              lang === 'id'
                                ? 'Uraian bukti pengalaman & dampak...'
                                : 'Concise evidence & impact description...'
                            }
                            className={inputCls}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3">
                      {draft.bodyParagraphs.map((para, idx) => (
                        <label key={idx} className="block space-y-1 text-xs">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {lang === 'id'
                              ? `Paragraf Kesesuaian & Komitmen ${draft.bodyParagraphs.length > 1 ? idx + 1 : ''}`
                              : `Alignment Paragraph ${draft.bodyParagraphs.length > 1 ? idx + 1 : ''}`}
                          </span>
                          <textarea
                            rows={3}
                            value={para}
                            onChange={(e) => {
                              const next = [...draft.bodyParagraphs];
                              next[idx] = e.target.value;
                              setDraft({ ...draft, bodyParagraphs: next });
                            }}
                            className={inputCls}
                          />
                        </label>
                      ))}
                    </div>

                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Paragraf Penutup' : 'Closing Paragraph'}
                      </span>
                      <textarea
                        rows={3}
                        value={draft.closingParagraph}
                        onChange={(e) =>
                          setDraft({ ...draft, closingParagraph: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id' ? 'Salam Penutup' : 'Sign-off'}
                        </span>
                        <input
                          type="text"
                          value={draft.signOff}
                          onChange={(e) =>
                            setDraft({ ...draft, signOff: e.target.value })
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className="block space-y-1 text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {lang === 'id' ? 'Nama Pengirim' : 'Applicant Name'}
                        </span>
                        <input
                          type="text"
                          value={draft.applicantName}
                          onChange={(e) =>
                            setDraft({ ...draft, applicantName: e.target.value })
                          }
                          className={inputCls}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  /* Reference-Matched Executive Times New Roman Document Preview */
                  <div className="p-4 sm:p-8 bg-slate-100/80 dark:bg-slate-950/70">
                    <article className="bg-white text-black rounded-xl shadow-sm border border-slate-200 p-8 sm:p-14 font-['Times_New_Roman',Times,serif] text-[15px] leading-[1.35] max-w-[760px] mx-auto space-y-4">
                      {/* Header (Left-aligned, Title Case, NO border rule, NO role subtitle) */}
                      <header className="leading-[1.3]">
                        <p className="font-bold text-black">
                          {draft.applicantName || siteProfile.fullName}
                        </p>
                        {formatHeaderLocation(siteProfile, draft.detectedLanguage) && (
                          <p className="text-black">
                            {formatHeaderLocation(siteProfile, draft.detectedLanguage)}
                          </p>
                        )}
                        {(() => {
                          const contactSegments = buildContactHeaderSegments(siteProfile);
                          if (contactSegments.length === 0) return null;
                          return (
                            <p className="text-black">
                              {contactSegments.map((seg, idx) => (
                                <span key={`${seg.text}-${idx}`}>
                                  {idx > 0 && ' | '}
                                  {seg.href ? (
                                    <a
                                      href={seg.href}
                                      target={seg.href.startsWith('mailto:') ? undefined : '_blank'}
                                      rel={seg.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                                      className="text-black no-underline hover:underline"
                                    >
                                      {seg.text}
                                    </a>
                                  ) : (
                                    seg.text
                                  )}
                                </span>
                              ))}
                            </p>
                          );
                        })()}
                      </header>

                      {draft.dateLine && (
                        <p className="text-black">{draft.dateLine}</p>
                      )}

                      {draft.recipientLines.filter(Boolean).length > 0 && (
                        <div className="text-black leading-[1.3]">
                          {draft.recipientLines.filter(Boolean).map((line, i) => (
                            <p key={i} className={i === 0 ? 'font-bold' : ''}>
                              {line}
                            </p>
                          ))}
                        </div>
                      )}

                      {formatSubjectLine(draft) && (
                        <p className="font-bold text-black">
                          {formatSubjectLine(draft)}
                        </p>
                      )}

                      {/* Salutation immediately above opening paragraph */}
                      <div>
                        {draft.salutation && (
                          <p className="text-black">{draft.salutation}</p>
                        )}
                        {draft.openingParagraph && (
                          <p className="text-black text-justify">
                            {parseInlineBoldSpans(
                              draft.openingParagraph,
                              draft.detectedRole,
                            ).map((span, idx) =>
                              span.bold ? (
                                <strong key={idx} className="font-bold">
                                  {span.text}
                                </strong>
                              ) : (
                                <span key={idx}>{span.text}</span>
                              ),
                            )}
                          </p>
                        )}
                      </div>

                      {/* Highlights Intro + Hanging-Indent Bullets */}
                      {(draft.highlightsIntroParagraph ||
                        (draft.experienceHighlights &&
                          draft.experienceHighlights.length > 0)) && (
                        <div className="space-y-1.5">
                          {draft.highlightsIntroParagraph && (
                            <p className="text-black text-justify">
                              {parseInlineBoldSpans(
                                draft.highlightsIntroParagraph,
                              ).map((span, idx) =>
                                span.bold ? (
                                  <strong key={idx} className="font-bold">
                                    {span.text}
                                  </strong>
                                ) : (
                                  <span key={idx}>{span.text}</span>
                                ),
                              )}
                            </p>
                          )}
                          {draft.experienceHighlights &&
                            draft.experienceHighlights.length > 0 && (
                              <ul className="space-y-1.5 pl-9 list-disc marker:text-black">
                                {draft.experienceHighlights
                                  .filter((h) => h.title && h.description)
                                  .map((item, idx) => (
                                    <li
                                      key={idx}
                                      className="pl-2 text-black text-justify"
                                    >
                                      <strong className="font-bold">
                                        {item.title.replace(/:+$/, '')}:
                                      </strong>{' '}
                                      {parseInlineBoldSpans(
                                        item.description,
                                      ).map((span, sIdx) =>
                                        span.bold ? (
                                          <strong
                                            key={sIdx}
                                            className="font-bold"
                                          >
                                            {span.text}
                                          </strong>
                                        ) : (
                                          <span key={sIdx}>{span.text}</span>
                                        ),
                                      )}
                                    </li>
                                  ))}
                              </ul>
                            )}
                        </div>
                      )}

                      {draft.bodyParagraphs.filter(Boolean).map((para, idx) => (
                        <p key={idx} className="text-black text-justify">
                          {parseInlineBoldSpans(para).map((span, sIdx) =>
                            span.bold ? (
                              <strong key={sIdx} className="font-bold">
                                {span.text}
                              </strong>
                            ) : (
                              <span key={sIdx}>{span.text}</span>
                            ),
                          )}
                        </p>
                      ))}

                      {draft.closingParagraph && (
                        <p className="text-black text-justify">
                          {parseInlineBoldSpans(draft.closingParagraph).map(
                            (span, sIdx) =>
                              span.bold ? (
                                <strong key={sIdx} className="font-bold">
                                  {span.text}
                                </strong>
                              ) : (
                                <span key={sIdx}>{span.text}</span>
                              ),
                          )}
                        </p>
                      )}

                      <footer className="leading-[1.3]">
                        <p className="text-black">{draft.signOff}</p>
                        <p className="font-bold text-black">
                          {draft.applicantName || siteProfile.fullName}
                        </p>
                      </footer>
                    </article>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
