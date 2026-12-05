import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  LogOut,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  PRIMARY_ADMIN_EMAIL,
  signInAdminWithGoogle,
  signOutAdmin,
  uploadMediaFile,
} from '../firebase';
import {
  createPortfolioItem,
  createProfileSection,
  deletePortfolioItem,
  deleteProfileSection,
  fetchAllAdminPortfolio,
  fetchAllAdminSections,
  fetchSiteProfile,
  saveSiteProfile,
  seedInitialCvData,
  updatePortfolioItem,
  updateProfileSection,
} from '../services/portfolioService';
import {
  PORTFOLIO_CATEGORIES,
  SCHEMA_LIMITS,
  SECTION_TYPES,
  validatePortfolioItemInput,
  validateProfileSectionInput,
  validateSiteProfileInput,
  type PortfolioCategory,
  type PortfolioItem,
  type PortfolioItemInput,
  type ProfileSection,
  type ProfileSectionInput,
  type SectionType,
  type SiteProfile,
} from '../types/portfolio';
import { DEFAULT_SITE_PROFILE } from '../data/defaultPortfolio';
import { MediaPreview } from './MediaPreview';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  onBackPublic: () => void;
  onDataChanged: () => Promise<void>;
}

type AdminTab = 'portfolio' | 'sections' | 'profile';
type SectionFilter = 'all' | SectionType;

const EMPTY_PORTFOLIO_FORM: PortfolioItemInput = {
  title: '',
  category: 'Operations Research',
  period: '',
  organization: 'PT Pamapersada Nusantara — KPC Sangatta District',
  summary: '',
  description: '',
  impactMetric: '',
  tools: ['SQL', 'Power BI'],
  coverImageUrl: '',
  videoUrl: '',
  galleryUrls: [],
  featured: false,
  published: true,
  sortOrder: 100,
};

const EMPTY_SECTION_FORM: ProfileSectionInput = {
  sectionType: 'experience',
  title: '',
  subtitle: '',
  period: '',
  location: '',
  details: '',
  mediaUrl: '',
  published: true,
  sortOrder: 10,
};

const SECTION_LABELS: Record<SectionType, string> = {
  experience: 'Pengalaman Kerja',
  education: 'Pendidikan',
  certification: 'Sertifikasi',
  training: 'Pelatihan / Kursus',
  achievement: 'Pencapaian / Prestasi',
  skill: 'Keahlian / Skills',
};

export function AdminDashboard({
  user,
  authReady,
  isAdmin,
  onBackPublic,
  onDataChanged,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('portfolio');
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('all');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [portfolioList, setPortfolioList] = useState<PortfolioItem[]>([]);
  const [sectionList, setSectionList] = useState<ProfileSection[]>([]);
  const [siteProfile, setSiteProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [hasCloudProfile, setHasCloudProfile] = useState(false);

  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Portfolio Form Modal State
  const [editingPortfolioId, setEditingPortfolioId] = useState<string | null>(null);
  const [showPortfolioForm, setShowPortfolioForm] = useState(false);
  const [portfolioForm, setPortfolioForm] = useState<PortfolioItemInput>(EMPTY_PORTFOLIO_FORM);
  const [toolsText, setToolsText] = useState('SQL, Power BI');
  const [newGalleryUrl, setNewGalleryUrl] = useState('');
  const [savingPortfolio, setSavingPortfolio] = useState(false);

  // Upload Progress
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [uploadTarget, setUploadTarget] = useState<string>('');

  // Section Form Modal State
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [showSectionForm, setShowSectionForm] = useState(false);
  const [sectionForm, setSectionForm] = useState<ProfileSectionInput>(EMPTY_SECTION_FORM);
  const [savingSection, setSavingSection] = useState(false);

  // Profile Save State
  const [savingProfile, setSavingProfile] = useState(false);
  const [seedingCv, setSeedingCv] = useState(false);
  const [newMarqueeText, setNewMarqueeText] = useState('');

  // Delete Confirmation Modal
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'portfolio' | 'section';
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAdminData = async () => {
    setLoadingCloud(true);
    try {
      const [items, secs, prof] = await Promise.all([
        fetchAllAdminPortfolio(),
        fetchAllAdminSections(),
        fetchSiteProfile(),
      ]);
      setPortfolioList(items);
      setSectionList(secs);
      if (prof) {
        setSiteProfile(prof);
        setHasCloudProfile(true);
      } else {
        setSiteProfile(DEFAULT_SITE_PROFILE);
        setHasCloudProfile(false);
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat data cloud.',
      });
    } finally {
      setLoadingCloud(false);
    }
  };

  useEffect(() => {
    if (authReady && user && isAdmin) {
      void loadAdminData();
    }
  }, [authReady, user, isAdmin]);

  const missingSectionTypes = useMemo(() => {
    const present = new Set(sectionList.map((s) => s.sectionType));
    return SECTION_TYPES.filter((st) => !present.has(st));
  }, [sectionList]);

  const needsInitialSync =
    !loadingCloud &&
    (portfolioList.length === 0 || missingSectionTypes.length > 0 || !hasCloudProfile);

  const filteredSections = useMemo(() => {
    if (sectionFilter === 'all') return sectionList;
    return sectionList.filter((s) => s.sectionType === sectionFilter);
  }, [sectionList, sectionFilter]);

  const handleLogin = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan Google. Pastikan pop-up browser tidak diblokir.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin();
    setPortfolioList([]);
    setSectionList([]);
  };

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    folder: 'images' | 'videos',
    target: 'cover' | 'video' | 'gallery' | 'avatar' | 'sectionMedia',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setUploadTarget(target);
    setUploadPercent(0);
    try {
      const url = await uploadMediaFile(file, folder, (pct) => setUploadPercent(pct));
      if (target === 'cover') {
        setPortfolioForm((prev) => ({ ...prev, coverImageUrl: url }));
      } else if (target === 'video') {
        setPortfolioForm((prev) => ({ ...prev, videoUrl: url }));
      } else if (target === 'gallery') {
        setPortfolioForm((prev) => ({
          ...prev,
          galleryUrls: [...prev.galleryUrls, url].slice(0, 8),
        }));
      } else if (target === 'avatar') {
        setSiteProfile((prev) => ({ ...prev, avatarUrl: url }));
      } else if (target === 'sectionMedia') {
        setSectionForm((prev) => ({ ...prev, mediaUrl: url }));
      }
      setStatusMessage({
        type: 'success',
        text: `File "${file.name}" berhasil diunggah ke cloud storage.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({
        type: 'error',
        text: `Unggahan gagal (${msg}). Jika Firebase Storage belum diaktifkan di Firebase Console, Anda tetap dapat menempelkan URL foto atau video (YouTube, Google Drive, atau URL gambar langsung).`,
      });
    } finally {
      setUploadPercent(null);
      setUploadTarget('');
    }
  };

  const openCreatePortfolio = () => {
    setEditingPortfolioId(null);
    setPortfolioForm({
      ...EMPTY_PORTFOLIO_FORM,
      sortOrder: (portfolioList.length + 1) * 10,
    });
    setToolsText('SQL, Power BI');
    setNewGalleryUrl('');
    setShowPortfolioForm(true);
    setStatusMessage(null);
  };

  const openEditPortfolio = (item: PortfolioItem) => {
    setEditingPortfolioId(item.id);
    setPortfolioForm({
      title: item.title,
      category: item.category,
      period: item.period,
      organization: item.organization,
      summary: item.summary,
      description: item.description,
      impactMetric: item.impactMetric,
      tools: item.tools,
      coverImageUrl: item.coverImageUrl,
      videoUrl: item.videoUrl,
      galleryUrls: item.galleryUrls,
      featured: item.featured,
      published: item.published,
      sortOrder: item.sortOrder,
    });
    setToolsText(item.tools.join(', '));
    setNewGalleryUrl('');
    setShowPortfolioForm(true);
    setStatusMessage(null);
  };

  const handleSavePortfolio = async (e: FormEvent) => {
    e.preventDefault();
    const parsedTools = toolsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: PortfolioItemInput = {
      ...portfolioForm,
      tools: parsedTools.length > 0 ? parsedTools : ['Operations Research'],
    };

    const validationError = validatePortfolioItemInput(payload);
    if (validationError) {
      setStatusMessage({ type: 'error', text: validationError });
      return;
    }

    setSavingPortfolio(true);
    setStatusMessage(null);
    try {
      if (editingPortfolioId) {
        await updatePortfolioItem(editingPortfolioId, payload);
        setStatusMessage({ type: 'success', text: 'Konten portofolio berhasil diperbarui.' });
      } else {
        await createPortfolioItem(payload);
        setStatusMessage({ type: 'success', text: 'Konten portofolio baru berhasil ditambahkan.' });
      }
      setShowPortfolioForm(false);
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan portofolio.',
      });
    } finally {
      setSavingPortfolio(false);
    }
  };

  const togglePublishPortfolio = async (item: PortfolioItem) => {
    try {
      await updatePortfolioItem(item.id, {
        title: item.title,
        category: item.category,
        period: item.period,
        organization: item.organization,
        summary: item.summary,
        description: item.description,
        impactMetric: item.impactMetric,
        tools: item.tools,
        coverImageUrl: item.coverImageUrl,
        videoUrl: item.videoUrl,
        galleryUrls: item.galleryUrls,
        featured: item.featured,
        published: !item.published,
        sortOrder: item.sortOrder,
      });
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah status publikasi.',
      });
    }
  };

  const openCreateSection = (presetType?: SectionType) => {
    setEditingSectionId(null);
    setSectionForm({
      ...EMPTY_SECTION_FORM,
      sectionType: presetType || (sectionFilter === 'all' ? 'experience' : sectionFilter),
      period: presetType === 'skill' ? 'Advanced' : '',
      sortOrder: (sectionList.length + 1) * 10,
    });
    setShowSectionForm(true);
    setStatusMessage(null);
  };

  const openEditSection = (sec: ProfileSection) => {
    setEditingSectionId(sec.id);
    setSectionForm({
      sectionType: sec.sectionType,
      title: sec.title,
      subtitle: sec.subtitle,
      period: sec.period,
      location: sec.location,
      details: sec.details,
      mediaUrl: sec.mediaUrl,
      published: sec.published,
      sortOrder: sec.sortOrder,
    });
    setShowSectionForm(true);
    setStatusMessage(null);
  };

  const togglePublishSection = async (sec: ProfileSection) => {
    try {
      await updateProfileSection(sec.id, {
        sectionType: sec.sectionType,
        title: sec.title,
        subtitle: sec.subtitle,
        period: sec.period,
        location: sec.location,
        details: sec.details,
        mediaUrl: sec.mediaUrl,
        published: !sec.published,
        sortOrder: sec.sortOrder,
      });
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah status tampil entri.',
      });
    }
  };

  const handleSaveSection = async (e: FormEvent) => {
    e.preventDefault();
    const normalizedForm: ProfileSectionInput = {
      ...sectionForm,
      period: sectionForm.period.trim() || '-',
    };
    const validationError = validateProfileSectionInput(normalizedForm);
    if (validationError) {
      setStatusMessage({ type: 'error', text: validationError });
      return;
    }

    setSavingSection(true);
    setStatusMessage(null);
    try {
      if (editingSectionId) {
        await updateProfileSection(editingSectionId, normalizedForm);
        setStatusMessage({ type: 'success', text: 'Entri berhasil diperbarui.' });
      } else {
        await createProfileSection(normalizedForm);
        setStatusMessage({ type: 'success', text: 'Entri baru berhasil ditambahkan.' });
      }
      setShowSectionForm(false);
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan entri.',
      });
    } finally {
      setSavingSection(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const validationError = validateSiteProfileInput(siteProfile);
    if (validationError) {
      setStatusMessage({ type: 'error', text: validationError });
      return;
    }

    setSavingProfile(true);
    setStatusMessage(null);
    try {
      await saveSiteProfile(siteProfile);
      setStatusMessage({
        type: 'success',
        text: 'Seluruh pengaturan halaman utama, KPI, teks berjalan, dan kontak berhasil disimpan ke cloud.',
      });
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan profil.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSeedCv = async () => {
    setSeedingCv(true);
    setStatusMessage(null);
    try {
      const res = await seedInitialCvData();
      setStatusMessage({
        type: 'success',
        text: `Sinkronisasi selesai: ${res.portfolioAdded} proyek portofolio & ${res.sectionsAdded} entri CV/Keahlian disalin ke Cloud Firestore.`,
      });
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyinkronkan data CV.',
      });
    } finally {
      setSeedingCv(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.kind === 'portfolio') {
        await deletePortfolioItem(confirmDelete.id);
      } else {
        await deleteProfileSection(confirmDelete.id);
      }
      setConfirmDelete(null);
      setStatusMessage({ type: 'success', text: 'Konten berhasil dihapus permanen.' });
      await loadAdminData();
      await onDataChanged();
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus konten.',
      });
    } finally {
      setDeleting(false);
    }
  };

  // Auth loading
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Memeriksa sesi administrator...</p>
      </div>
    );
  }

  // Unauthenticated Login Gate
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="border-b border-slate-200 bg-white px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold text-slate-900">
            Admin Portofolio
          </span>
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Portofolio</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-blue-700">Akses Terbatas</p>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Masuk ke Panel Admin
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Halaman ini khusus untuk mengatur seluruh isi website, portofolio, pengalaman, pendidikan, keahlian, serta lampiran foto atau video. Hanya akun administrator terverifikasi (
                <span className="font-mono text-xs text-slate-800">{PRIMARY_ADMIN_EMAIL}</span>
                ) yang diizinkan.
              </p>
            </div>

            {authError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              disabled={authBusy}
              className="w-full py-3 px-5 bg-slate-900 text-white text-sm font-medium rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {authBusy ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Signed in, but NOT Admin
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="border-b border-slate-200 bg-white px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold text-slate-900">
            Admin Portofolio
          </span>
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Portofolio</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-red-700">
              <ShieldAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold">Akses Ditolak</h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Akun <span className="font-mono text-slate-900">{user.email}</span> tidak memiliki izin administrator. Silakan keluar dan masuk menggunakan akun administrator utama ({PRIMARY_ADMIN_EMAIL}).
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 py-2.5 px-4 bg-slate-900 text-white text-sm font-medium rounded-xl hover:bg-slate-800 cursor-pointer"
              >
                Keluar Akun
              </button>
              <button
                type="button"
                onClick={onBackPublic}
                className="flex-1 py-2.5 px-4 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Lihat Portofolio
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Admin Top Bar: 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackPublic}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kelola Portofolio
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('portfolio')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'portfolio' ? 'text-blue-700 underline underline-offset-4' : 'hover:text-slate-900'
              }`}
            >
              Proyek & Media
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'sections' ? 'text-blue-700 underline underline-offset-4' : 'hover:text-slate-900'
              }`}
            >
              CV, Pendidikan & Keahlian
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile' ? 'text-blue-700 underline underline-offset-4' : 'hover:text-slate-900'
              }`}
            >
              Hero, KPI, Teks & Kontak
            </button>
            <button
              type="button"
              onClick={onBackPublic}
              className="hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Web Publik
            </button>
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Keluar Admin</span>
          </button>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden border-t border-slate-200 px-4 py-2 flex items-center gap-2 overflow-x-auto bg-slate-50">
          {(
            [
              { id: 'portfolio', label: 'Proyek & Media' },
              { id: 'sections', label: 'CV & Keahlian' },
              { id: 'profile', label: 'Hero, KPI & Kontak' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onBackPublic}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-blue-700 whitespace-nowrap shrink-0 ml-auto"
          >
            Web Publik
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Status Banner */}
        {statusMessage && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-start justify-between gap-4 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
              ) : (
                <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs font-medium underline shrink-0 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Sync Missing Default Content to Cloud Prompt */}
        {needsInitialSync && (
          <div className="bg-white border border-blue-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Salin Konten Bawaan ke Cloud Agar Bisa Diedit
              </h2>
              <p className="text-sm text-slate-600">
                Sebagian konten bawaan website (seperti proyek, pendidikan, atau keahlian) belum tersimpan di Cloud Firestore. Klik tombol di samping untuk menyalin bagian yang belum ada tanpa menimpa data yang sudah Anda edit.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeedCv}
              disabled={seedingCv}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>{seedingCv ? 'Menyinkronkan...' : 'Salin Konten ke Cloud'}</span>
            </button>
          </div>
        )}

        {/* TAB 1: PORTFOLIO & MEDIA */}
        {activeTab === 'portfolio' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Manajemen Konten Portofolio
                </h1>
                <p className="text-sm text-slate-600">
                  Tambah, ubah, publikasikan, atau hapus proyek beserta lampiran foto dan video.
                </p>
              </div>
              <button
                type="button"
                onClick={openCreatePortfolio}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Konten</span>
              </button>
            </div>

            {loadingCloud ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-sm text-slate-500">
                Memuat konten dari Firestore...
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
                {portfolioList.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Belum ada proyek tersimpan di cloud. Klik &ldquo;Salin Konten ke Cloud&rdquo; di atas atau klik &ldquo;Tambah Konten&rdquo;.
                  </div>
                ) : (
                  portfolioList.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="w-24 h-16 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                          {item.coverImageUrl ? (
                            <MediaPreview
                              url={item.coverImageUrl}
                              alt={item.title}
                              className="w-full h-full"
                              compact
                            />
                          ) : item.videoUrl ? (
                            <Film className="w-6 h-6 text-blue-600" />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-medium text-blue-700">{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{item.period}</span>
                            <span aria-hidden="true">·</span>
                            <span className={item.published ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                              {item.published ? 'Publik' : 'Draft'}
                            </span>
                            {item.featured && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-900 font-medium">Unggulan</span>
                              </>
                            )}
                          </div>
                          <h3 className="font-display text-base font-semibold text-slate-900 truncate">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-1">{item.summary}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePublishPortfolio(item)}
                          title={item.published ? 'Jadikan Draft' : 'Publikasikan'}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          {item.published ? (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{item.published ? 'Sembunyikan' : 'Publikasikan'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPortfolio(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              kind: 'portfolio',
                              id: item.id,
                              title: item.title,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-700 rounded-lg text-xs font-medium hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: CV, PENDIDIKAN & KEAHLIAN */}
        {activeTab === 'sections' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Manajemen Pengalaman, Pendidikan, Sertifikasi & Keahlian
                </h1>
                <p className="text-sm text-slate-600">
                  Kelola seluruh bagian riwayat karier, pendidikan, sertifikasi BNSP, pelatihan, prestasi, hingga daftar kompetensi teknis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreateSection()}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 text-white text-sm font-medium rounded-xl hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Entri</span>
              </button>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setSectionFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  sectionFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Semua ({sectionList.length})
              </button>
              {SECTION_TYPES.map((st) => {
                const count = sectionList.filter((s) => s.sectionType === st).length;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSectionFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      sectionFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {SECTION_LABELS[st]} ({count})
                  </button>
                );
              })}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
              {filteredSections.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada entri pada kategori ini. Klik &ldquo;Salin Konten ke Cloud&rdquo; di atas atau &ldquo;Tambah Entri&rdquo;.
                </div>
              ) : (
                filteredSections.map((sec) => (
                  <div
                    key={sec.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-blue-700">
                          {SECTION_LABELS[sec.sectionType]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{sec.period}</span>
                        <span aria-hidden="true">·</span>
                        <span className={sec.published ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                          {sec.published ? 'Publik' : 'Draft'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {sec.title}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-1">
                        {sec.subtitle || sec.details.replace(/\n/g, ' · ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePublishSection(sec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {sec.published ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{sec.published ? 'Sembunyikan' : 'Tampilkan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSection(sec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDelete({
                            kind: 'section',
                            id: sec.id,
                            title: sec.title,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 text-red-700 rounded-lg text-xs font-medium hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* TAB 3: HERO, KPI, TEKS BERJALAN, BAHASA & KONTAK */}
        {activeTab === 'profile' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-8 space-y-6"
            >
              {/* Card 1: Identitas & Hero Utama */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900">
                    Hero, Identitas & Foto Profil
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Atur judul utama, ringkasan pembuka, nama navbar, dan kartu profil di bagian atas halaman.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">Nama Brand (Navbar)</span>
                    <input
                      type="text"
                      value={siteProfile.brandName}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, brandName: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">Nama Lengkap</span>
                    <input
                      type="text"
                      required
                      value={siteProfile.fullName}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, fullName: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Jabatan / Peran</span>
                    <input
                      type="text"
                      required
                      value={siteProfile.roleTitle}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, roleTitle: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                </div>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-slate-700">Headline Utama</span>
                  <input
                    type="text"
                    required
                    value={siteProfile.headline}
                    onChange={(e) =>
                      setSiteProfile({ ...siteProfile, headline: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-slate-700">Ringkasan Profil</span>
                  <textarea
                    rows={4}
                    required
                    value={siteProfile.summary}
                    onChange={(e) =>
                      setSiteProfile({ ...siteProfile, summary: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>

                <div className="space-y-2">
                  <span className="block text-sm font-medium text-slate-700">
                    Foto Profil Hero (Jika diisi, menggantikan kartu profil gelap di kanan)
                  </span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      placeholder="Tempel URL foto atau unggah file..."
                      value={siteProfile.avatarUrl}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, avatarUrl: e.target.value })
                      }
                      className="flex-1 px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 hover:bg-slate-200 cursor-pointer shrink-0">
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {uploadTarget === 'avatar' && uploadPercent !== null
                          ? `${uploadPercent}%`
                          : 'Unggah Foto'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleFileUpload(e, 'images', 'avatar')}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Kartu Profil Kanan */}
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <h2 className="font-display text-base font-semibold text-slate-900">
                    Isi Kartu Profil Kanan (Saat Tanpa Foto Profil)
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700">Organisasi / Tempat Kerja</span>
                      <input
                        type="text"
                        value={siteProfile.heroOrgLabel}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroOrgLabel: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700">Fokus Utama</span>
                      <input
                        type="text"
                        value={siteProfile.heroFocusValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroFocusValue: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700">Pendidikan Singkat</span>
                      <input
                        type="text"
                        value={siteProfile.heroEducationValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroEducationValue: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700">Sertifikasi Singkat</span>
                      <input
                        type="text"
                        value={siteProfile.heroCertValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroCertValue: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700">Stack Inti</span>
                      <input
                        type="text"
                        value={siteProfile.heroStackValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroStackValue: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700">Label Pojok Bawah (misal TOEP 510)</span>
                      <input
                        type="text"
                        value={siteProfile.heroBadgeValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroBadgeValue: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Card 2: 4 Kartu KPI */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      Kartu KPI Utama (Di Bawah Hero)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Maksimal {SCHEMA_LIMITS.siteProfile.kpiMaxCount} metrik ringkasan.
                    </p>
                  </div>
                  {siteProfile.kpis.length < SCHEMA_LIMITS.siteProfile.kpiMaxCount && (
                    <button
                      type="button"
                      onClick={() =>
                        setSiteProfile((prev) => ({
                          ...prev,
                          kpis: [...prev.kpis, { value: 'Baru', label: 'Keterangan KPI' }],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tambah KPI</span>
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {siteProfile.kpis.map((kpi, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <input
                        type="text"
                        value={kpi.value}
                        placeholder="Angka / Nilai"
                        onChange={(e) => {
                          const next = [...siteProfile.kpis];
                          next[idx] = { ...next[idx], value: e.target.value };
                          setSiteProfile({ ...siteProfile, kpis: next });
                        }}
                        className="sm:col-span-4 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium"
                      />
                      <input
                        type="text"
                        value={kpi.label}
                        placeholder="Keterangan singkat"
                        onChange={(e) => {
                          const next = [...siteProfile.kpis];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setSiteProfile({ ...siteProfile, kpis: next });
                        }}
                        className="sm:col-span-7 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSiteProfile((prev) => ({
                            ...prev,
                            kpis: prev.kpis.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Hapus KPI ${idx + 1}`}
                        className="sm:col-span-1 h-9 flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card 3: Teks Berjalan (Marquee) */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Teks Berjalan (Marquee Kanan ke Kiri)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Daftar kata kunci yang berjalan di pita pemisah halaman (maksimal {SCHEMA_LIMITS.siteProfile.marqueeMaxCount} item).
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMarqueeText}
                    onChange={(e) => setNewMarqueeText(e.target.value)}
                    placeholder="Tambah topik teks berjalan..."
                    className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newMarqueeText.trim();
                      if (!clean || siteProfile.marqueeItems.length >= SCHEMA_LIMITS.siteProfile.marqueeMaxCount) {
                        return;
                      }
                      setSiteProfile((prev) => ({
                        ...prev,
                        marqueeItems: [...prev.marqueeItems, clean],
                      }));
                      setNewMarqueeText('');
                    }}
                    className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-xl hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    Tambah
                  </button>
                </div>

                <div className="space-y-2">
                  {siteProfile.marqueeItems.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => {
                          const next = [...siteProfile.marqueeItems];
                          next[idx] = e.target.value;
                          setSiteProfile({ ...siteProfile, marqueeItems: next });
                        }}
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSiteProfile((prev) => ({
                            ...prev,
                            marqueeItems: prev.marqueeItems.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Hapus item marquee ${idx + 1}`}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card 4: Judul Seksi, Bahasa, CV & Kontak */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Teks Seksi, Bahasa, Kontak & File CV
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Judul Seksi Portofolio</span>
                    <input
                      type="text"
                      value={siteProfile.portfolioHeading}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, portfolioHeading: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Subjudul Seksi Portofolio</span>
                    <textarea
                      rows={2}
                      value={siteProfile.portfolioSubtitle}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, portfolioSubtitle: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Subjudul Seksi Keahlian</span>
                    <input
                      type="text"
                      value={siteProfile.skillsSubtitle}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, skillsSubtitle: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Bahasa yang Dikuasai</span>
                    <input
                      type="text"
                      value={siteProfile.languagesText}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, languagesText: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Judul Seksi Kontak</span>
                    <input
                      type="text"
                      value={siteProfile.contactHeading}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, contactHeading: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Deskripsi Ajakan Kontak</span>
                    <textarea
                      rows={2}
                      value={siteProfile.contactDescription}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, contactDescription: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>

                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">Lokasi</span>
                    <input
                      type="text"
                      value={siteProfile.location}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, location: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">Email Publik</span>
                    <input
                      type="email"
                      value={siteProfile.publicEmail}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, publicEmail: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">Nomor Telepon</span>
                    <input
                      type="text"
                      value={siteProfile.phoneDisplay}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, phoneDisplay: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700">URL LinkedIn</span>
                    <input
                      type="url"
                      value={siteProfile.linkedinUrl}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, linkedinUrl: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm"
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700">Tautan File CV (PDF)</span>
                    <input
                      type="text"
                      value={siteProfile.cvUrl}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, cvUrl: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono text-xs"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-6 py-3 bg-blue-700 text-white text-sm font-medium rounded-xl hover:bg-blue-800 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile ? 'Menyimpan...' : 'Simpan Seluruh Pengaturan Halaman'}
                </button>
              </div>
            </form>

            {/* Cloud & GitHub Pages Guide */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 sticky top-24">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Sinkronisasi & Hosting GitHub Pages
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Seluruh konten yang Anda ubah di panel admin tersimpan di Cloud Firestore dan langsung tampil tanpa perlu deploy ulang GitHub Pages.
                </p>
                <ol className="text-sm text-slate-700 space-y-2.5 list-decimal pl-5">
                  <li>
                    Pastikan <strong>Settings → Pages → Source</strong> di repository GitHub Anda disetel ke <strong>GitHub Actions</strong>.
                  </li>
                  <li>
                    Tambahkan domain <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">mfrzkndi.github.io</span> di{' '}
                    <a
                      href="https://console.firebase.google.com/project/fifth-reference-sdrm3/authentication/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 underline hover:text-blue-800"
                    >
                      Firebase Console → Authentication → Authorized Domains
                    </a>{' '}
                    agar login admin berjalan di{' '}
                    <span className="font-mono text-xs">https://mfrzkndi.github.io/MyPortfolio/</span>.
                  </li>
                </ol>
                <div className="pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={handleSeedCv}
                    disabled={seedingCv}
                    className="w-full py-2.5 px-4 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    {seedingCv ? 'Menyinkronkan...' : 'Salin Konten Bawaan yang Belum Ada'}
                  </button>
                </div>
              </div>
            </aside>
          </section>
        )}
      </main>

      {/* PORTFOLIO CREATE/EDIT MODAL */}
      {showPortfolioForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSavePortfolio}
            className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 sm:p-8 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {editingPortfolioId ? 'Edit Konten Portofolio' : 'Tambah Konten Portofolio'}
              </h2>
              <button
                type="button"
                onClick={() => setShowPortfolioForm(false)}
                className="text-sm text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Batal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700">Judul Proyek / Konten</span>
                <input
                  type="text"
                  required
                  value={portfolioForm.title}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, title: e.target.value })
                  }
                  placeholder="Contoh: Auto Dispatch System & Fleet Optimization"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Kategori</span>
                <select
                  value={portfolioForm.category}
                  onChange={(e) =>
                    setPortfolioForm({
                      ...portfolioForm,
                      category: e.target.value as PortfolioCategory,
                    })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {PORTFOLIO_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Periode / Tanggal</span>
                <input
                  type="text"
                  required
                  value={portfolioForm.period}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, period: e.target.value })
                  }
                  placeholder="Contoh: Mei 2025 atau Nov 2022 – Sekarang"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Organisasi / Klien</span>
                <input
                  type="text"
                  value={portfolioForm.organization}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, organization: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Dampak / Hasil Utama</span>
                <input
                  type="text"
                  value={portfolioForm.impactMetric}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, impactMetric: e.target.value })
                  }
                  placeholder="Contoh: Finalis ANNOVA 2025 / Efisiensi +18%"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-700">Ringkasan Singkat (Tampil di Kartu)</span>
              <textarea
                rows={2}
                required
                value={portfolioForm.summary}
                onChange={(e) =>
                  setPortfolioForm({ ...portfolioForm, summary: e.target.value })
                }
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-700">Deskripsi Lengkap</span>
              <textarea
                rows={4}
                required
                value={portfolioForm.description}
                onChange={(e) =>
                  setPortfolioForm({ ...portfolioForm, description: e.target.value })
                }
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700">Perangkat / Tools (pisahkan koma)</span>
                <input
                  type="text"
                  required
                  value={toolsText}
                  onChange={(e) => setToolsText(e.target.value)}
                  placeholder="SQL Server, Power BI, Python"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Urutan Tampil</span>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={portfolioForm.sortOrder}
                  onChange={(e) =>
                    setPortfolioForm({
                      ...portfolioForm,
                      sortOrder: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>
            </div>

            {/* Lampiran Foto & Video */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Lampiran Foto & Video
              </h3>

              {/* Cover Photo */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Foto Sampul (URL Gambar atau Unggah Foto)
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={portfolioForm.coverImageUrl}
                    onChange={(e) =>
                      setPortfolioForm({ ...portfolioForm, coverImageUrl: e.target.value })
                    }
                    placeholder="https://... atau unggah file foto"
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadTarget === 'cover' && uploadPercent !== null
                        ? `${uploadPercent}%`
                        : 'Unggah Foto'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleFileUpload(e, 'images', 'cover')}
                      className="hidden"
                    />
                  </label>
                </div>
                {portfolioForm.coverImageUrl && (
                  <div className="mt-2 h-36 rounded-lg overflow-hidden border border-slate-200 bg-white">
                    <MediaPreview
                      url={portfolioForm.coverImageUrl}
                      alt="Preview Foto Sampul"
                      className="w-full h-full"
                    />
                  </div>
                )}
              </div>

              {/* Primary Video */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Video Proyek (YouTube, Vimeo, Google Drive, MP4/WebM, atau Unggah Video)
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={portfolioForm.videoUrl}
                    onChange={(e) =>
                      setPortfolioForm({ ...portfolioForm, videoUrl: e.target.value })
                    }
                    placeholder="https://youtube.com/watch?v=... atau URL .mp4"
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                    <Film className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadTarget === 'video' && uploadPercent !== null
                        ? `${uploadPercent}%`
                        : 'Unggah Video'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={(e) => void handleFileUpload(e, 'videos', 'video')}
                      className="hidden"
                    />
                  </label>
                </div>
                {portfolioForm.videoUrl && (
                  <div className="mt-2 aspect-video rounded-lg overflow-hidden border border-slate-200 bg-black">
                    <MediaPreview
                      url={portfolioForm.videoUrl}
                      alt="Preview Video"
                      className="w-full h-full"
                    />
                  </div>
                )}
              </div>

              {/* Additional Gallery Attachments */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700">
                  Galeri Tambahan (Maksimal 8 Foto / Video)
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={newGalleryUrl}
                    onChange={(e) => setNewGalleryUrl(e.target.value)}
                    placeholder="Tempel URL foto atau video tambahan..."
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newGalleryUrl.trim();
                      if (!clean) return;
                      if (portfolioForm.galleryUrls.length >= 8) return;
                      setPortfolioForm((prev) => ({
                        ...prev,
                        galleryUrls: [...prev.galleryUrls, clean],
                      }));
                      setNewGalleryUrl('');
                    }}
                    className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    Tambah URL
                  </button>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadTarget === 'gallery' && uploadPercent !== null
                        ? `${uploadPercent}%`
                        : 'Unggah Media'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const folder = file.type.startsWith('video/') ? 'videos' : 'images';
                        void handleFileUpload(e, folder, 'gallery');
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {portfolioForm.galleryUrls.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {portfolioForm.galleryUrls.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 bg-white group"
                      >
                        <MediaPreview
                          url={url}
                          alt={`Galeri ${idx + 1}`}
                          className="w-full h-full"
                          compact
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPortfolioForm((prev) => ({
                              ...prev,
                              galleryUrls: prev.galleryUrls.filter((_, i) => i !== idx),
                            }))
                          }
                          aria-label={`Hapus lampiran ${idx + 1}`}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/80 text-white text-xs flex items-center justify-center hover:bg-red-600 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-sm">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portfolioForm.published}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, published: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                <span className="text-slate-700">Publikasikan di halaman utama</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portfolioForm.featured}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, featured: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                <span className="text-slate-700">Jadikan proyek unggulan</span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowPortfolioForm(false)}
                className="px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingPortfolio}
                className="px-6 py-2.5 bg-blue-700 text-white rounded-xl text-sm font-medium hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {savingPortfolio ? 'Menyimpan...' : 'Simpan Konten'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION CREATE/EDIT MODAL */}
      {showSectionForm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSection}
            className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {editingSectionId ? 'Edit Entri CV / Keahlian' : 'Tambah Entri CV / Keahlian'}
              </h2>
              <button
                type="button"
                onClick={() => setShowSectionForm(false)}
                className="text-sm text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Batal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Jenis Bagian</span>
                <select
                  value={sectionForm.sectionType}
                  onChange={(e) =>
                    setSectionForm({
                      ...sectionForm,
                      sectionType: e.target.value as SectionType,
                    })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {SECTION_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {SECTION_LABELS[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">
                  {sectionForm.sectionType === 'skill'
                    ? 'Label Tingkat (misal: Advanced)'
                    : 'Periode / Tahun'}
                </span>
                <input
                  type="text"
                  required
                  value={sectionForm.period}
                  onChange={(e) =>
                    setSectionForm({ ...sectionForm, period: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700">
                  {sectionForm.sectionType === 'skill'
                    ? 'Nama Kelompok Keahlian (misal: Data & Analytics)'
                    : sectionForm.sectionType === 'education'
                      ? 'Gelar & Program Studi'
                      : 'Judul / Jabatan / Sertifikat'}
                </span>
                <input
                  type="text"
                  required
                  value={sectionForm.title}
                  onChange={(e) =>
                    setSectionForm({ ...sectionForm, title: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">
                  {sectionForm.sectionType === 'education'
                    ? 'Nama Universitas / Institusi'
                    : sectionForm.sectionType === 'skill'
                      ? 'Subjudul (Opsional)'
                      : 'Perusahaan / Penyelenggara'}
                </span>
                <input
                  type="text"
                  value={sectionForm.subtitle}
                  onChange={(e) =>
                    setSectionForm({ ...sectionForm, subtitle: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700">Lokasi / No. Sertifikat</span>
                <input
                  type="text"
                  value={sectionForm.location}
                  onChange={(e) =>
                    setSectionForm({ ...sectionForm, location: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-700">
                {sectionForm.sectionType === 'skill'
                  ? 'Daftar Keahlian (pisahkan tiap item dengan baris baru atau koma)'
                  : sectionForm.sectionType === 'education'
                    ? 'IPK / Keterangan Akademik'
                    : 'Detail / Poin Tugas (pisahkan tiap poin dengan baris baru)'}
              </span>
              <textarea
                rows={4}
                value={sectionForm.details}
                onChange={(e) =>
                  setSectionForm({ ...sectionForm, details: e.target.value })
                }
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </label>

            {sectionForm.sectionType !== 'skill' && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700">
                  Lampiran Foto Sertifikat / Video Dokumentasi (Opsional)
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={sectionForm.mediaUrl}
                    onChange={(e) =>
                      setSectionForm({ ...sectionForm, mediaUrl: e.target.value })
                    }
                    placeholder="URL foto atau video..."
                    className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-200 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {uploadTarget === 'sectionMedia' && uploadPercent !== null
                        ? `${uploadPercent}%`
                        : 'Unggah File'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const folder = file.type.startsWith('video/') ? 'videos' : 'images';
                        void handleFileUpload(e, folder, 'sectionMedia');
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={sectionForm.published}
                  onChange={(e) =>
                    setSectionForm({ ...sectionForm, published: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                <span className="text-slate-700">Tampilkan di web publik</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm">
                <span className="text-slate-600">Urutan:</span>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={sectionForm.sortOrder}
                  onChange={(e) =>
                    setSectionForm({
                      ...sectionForm,
                      sortOrder: Number(e.target.value) || 0,
                    })
                  }
                  className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm tabular-nums"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSectionForm(false)}
                className="px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingSection}
                className="px-6 py-2.5 bg-blue-700 text-white rounded-xl text-sm font-medium hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {savingSection ? 'Menyimpan...' : 'Simpan Entri'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Konfirmasi Hapus Konten
            </h2>
            <p className="text-sm text-slate-600">
              Apakah Anda yakin ingin menghapus <strong className="text-slate-900">&ldquo;{confirmDelete.title}&rdquo;</strong> secara permanen dari database cloud?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={deleting}
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
