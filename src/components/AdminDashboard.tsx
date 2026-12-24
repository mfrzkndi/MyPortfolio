import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Languages,
  Link2,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  PRIMARY_ADMIN_EMAIL,
  signInAdminWithGoogle,
  signOutAdmin,
  uploadMediaFile,
} from '../firebase';
import { DEFAULT_SITE_PROFILE } from '../data/defaultPortfolio';
import {
  clearTranslationCache,
  getTranslationCacheSnapshot,
  translateDynamicText,
} from '../i18n/autoTranslate';
import {
  collectPendingTranslationTexts,
  resolvePortfolioItemsForLanguage,
  resolveProfileForLanguage,
  resolveSectionsForLanguage,
} from '../i18n/localizeContent';
import { UI_TEXT, type Language, type ThemeMode } from '../i18n/translations';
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
import { generateAtsCvPdf } from '../utils/atsPdfGenerator';
import {
  compressImageToDataUrl,
  fileHasTransparency,
  imageUrlToFile,
  removePhotoBackgroundToPng,
} from '../utils/cutout';
import { normalizeExternalWebsiteUrl } from '../utils/richLinks';
import { CoverLetterAgentPanel } from './CoverLetterAgentPanel';
import { MediaPreview } from './MediaPreview';
import { RichTextWithLinkPreview } from './RichTextWithLinkPreview';

interface AdminDashboardProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackPublic: () => void;
  onDataChanged: () => Promise<void>;
  onClearTranslationCache?: () => void;
}

type AdminTab = 'portfolio' | 'sections' | 'profile' | 'coverLetter';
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

const SECTION_LABELS: Record<Language, Record<SectionType, string>> = {
  id: {
    experience: 'Pengalaman Kerja',
    education: 'Pendidikan',
    certification: 'Sertifikasi',
    training: 'Pelatihan / Kursus',
    achievement: 'Pencapaian / Prestasi',
    skill: 'Keahlian / Skills',
  },
  en: {
    experience: 'Working Experience',
    education: 'Education',
    certification: 'Certifications',
    training: 'Courses & Training',
    achievement: 'Achievements',
    skill: 'Skills',
  },
};

export function AdminDashboard({
  user,
  authReady,
  isAdmin,
  lang,
  onChangeLang,
  theme,
  onToggleTheme,
  onBackPublic,
  onDataChanged,
  onClearTranslationCache,
}: AdminDashboardProps) {
  const t = UI_TEXT[lang];
  const sectionLabels = SECTION_LABELS[lang];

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
  const descriptionTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const descriptionSelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const [showLinkComposer, setShowLinkComposer] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [previewDescription, setPreviewDescription] = useState(false);

  // Upload & Cutout State
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [uploadTarget, setUploadTarget] = useState<string>('');
  const [autoCutoutAvatar, setAutoCutoutAvatar] = useState(false);
  const [cutoutDownloadUrl, setCutoutDownloadUrl] = useState<string | null>(null);
  const [originalAvatarUrl, setOriginalAvatarUrl] = useState<string | null>(null);
  const [removingBg, setRemovingBg] = useState(false);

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

  useEffect(() => {
    return () => {
      if (cutoutDownloadUrl) {
        URL.revokeObjectURL(cutoutDownloadUrl);
      }
    };
  }, [cutoutDownloadUrl]);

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
      setSiteProfile(prof ?? DEFAULT_SITE_PROFILE);
      setHasCloudProfile(Boolean(prof));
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

  const persistAvatarProfile = async (
    nextAvatarUrl: string,
    successText: string,
    fallbackText: string,
  ) => {
    const nextProfile: SiteProfile = { ...siteProfile, avatarUrl: nextAvatarUrl };
    setSiteProfile(nextProfile);

    const validationError = validateSiteProfileInput(nextProfile);
    if (!validationError) {
      await saveSiteProfile(nextProfile);
      setHasCloudProfile(true);
      await loadAdminData();
      await onDataChanged();
      setStatusMessage({ type: 'success', text: successText });
    } else {
      setStatusMessage({ type: 'success', text: fallbackText });
    }
  };

  const handleRemoveHeroAvatar = async () => {
    if (cutoutDownloadUrl) {
      URL.revokeObjectURL(cutoutDownloadUrl);
      setCutoutDownloadUrl(null);
    }
    setOriginalAvatarUrl(null);
    const nextProfile: SiteProfile = { ...siteProfile, avatarUrl: '' };
    setSiteProfile(nextProfile);
    if (!validateSiteProfileInput(nextProfile)) {
      try {
        await saveSiteProfile(nextProfile);
        setHasCloudProfile(true);
        await onDataChanged();
        setStatusMessage({
          type: 'success',
          text:
            lang === 'id'
              ? 'Foto profil Hero berhasil dihapus dari halaman utama.'
              : 'Hero profile photo has been removed from the homepage.',
        });
      } catch {
        setStatusMessage({
          type: 'success',
          text:
            lang === 'id'
              ? 'Foto dihapus dari pratinjau. Klik "Simpan Seluruh Pengaturan Halaman" untuk memperbarui cloud.'
              : 'Photo cleared from preview. Click "Save All Page Settings" to update the cloud.',
        });
      }
    }
  };

  const applyCutoutToExistingAvatar = async (sourceUrl: string) => {
    if (!sourceUrl.trim() || removingBg) return;
    setRemovingBg(true);
    setStatusMessage(null);
    try {
      const baseSourceUrl = originalAvatarUrl || sourceUrl;
      if (!originalAvatarUrl) {
        setOriginalAvatarUrl(sourceUrl);
      }

      const sourceFile = await imageUrlToFile(baseSourceUrl, 'hero-profile.png');
      const result = await removePhotoBackgroundToPng(sourceFile);
      if (cutoutDownloadUrl) URL.revokeObjectURL(cutoutDownloadUrl);
      setCutoutDownloadUrl(result.previewUrl);

      let resolvedUrl = '';
      try {
        resolvedUrl = await uploadMediaFile(result.file, 'images');
      } catch {
        resolvedUrl = await compressImageToDataUrl(result.file, 280000);
      }

      await persistAvatarProfile(
        resolvedUrl,
        'Latar belakang foto berhasil dihapus otomatis dan langsung diperbarui di Professional Profile Hero.',
        'Latar belakang foto berhasil dihapus. Klik "Simpan Semua Perubahan" untuk menyimpan ke cloud.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMessage({
        type: 'error',
        text: `Gagal menghapus latar belakang foto (${msg}).`,
      });
    } finally {
      setRemovingBg(false);
    }
  };

  const handleToggleAutoCutout = async (checked: boolean) => {
    setAutoCutoutAvatar(checked);
    const currentUrl = siteProfile.avatarUrl.trim();
    if (!currentUrl) return;

    if (checked) {
      await applyCutoutToExistingAvatar(currentUrl);
    } else if (originalAvatarUrl) {
      setRemovingBg(true);
      try {
        if (cutoutDownloadUrl) {
          URL.revokeObjectURL(cutoutDownloadUrl);
          setCutoutDownloadUrl(null);
        }
        const restored = originalAvatarUrl;
        setOriginalAvatarUrl(null);
        await persistAvatarProfile(
          restored,
          'Foto dikembalikan ke versi asli dengan latar belakang.',
          'Foto dikembalikan ke versi asli. Klik "Simpan Semua Perubahan" untuk memperbarui cloud.',
        );
      } finally {
        setRemovingBg(false);
      }
    }
  };

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    folder: 'images' | 'videos',
    target: 'cover' | 'video' | 'gallery' | 'avatar' | 'sectionMedia',
  ) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;

    setStatusMessage(null);
    setUploadTarget(target);
    setUploadPercent(0);

    let fileToUpload = rawFile;

    try {
      if (target === 'avatar') {
        if (cutoutDownloadUrl) {
          URL.revokeObjectURL(cutoutDownloadUrl);
          setCutoutDownloadUrl(null);
        }
        const rawFallbackUrl = await compressImageToDataUrl(rawFile, 280000).catch(() => null);
        const alreadyTransparent = await fileHasTransparency(rawFile).catch(() => false);
        const shouldRemoveBg = autoCutoutAvatar && !alreadyTransparent;

        if (shouldRemoveBg) {
          setOriginalAvatarUrl(rawFallbackUrl);
          const result = await removePhotoBackgroundToPng(rawFile);
          fileToUpload = result.file;
          setCutoutDownloadUrl(result.previewUrl);
        } else {
          setOriginalAvatarUrl(null);
        }

        let resolvedUrl = '';
        try {
          resolvedUrl = await uploadMediaFile(fileToUpload, folder, (pct) =>
            setUploadPercent(pct),
          );
        } catch {
          // If Firebase Storage is not provisioned/active, compress cleanly and persist directly in Firestore
          setUploadPercent(85);
          resolvedUrl =
            !autoCutoutAvatar && rawFallbackUrl
              ? rawFallbackUrl
              : await compressImageToDataUrl(fileToUpload, 280000);
        }

        await persistAvatarProfile(
          resolvedUrl,
          autoCutoutAvatar
            ? `Foto "${rawFile.name}" berhasil dihapus latarnya dan langsung ditampilkan pada bagian Professional Profile Hero.`
            : `Foto "${rawFile.name}" berhasil diunggah dan langsung ditampilkan pada bagian Professional Profile Hero.`,
          `Foto "${rawFile.name}" siap dipasang. Lengkapi kolom profil yang wajib diisi lalu klik "Simpan Semua Perubahan".`,
        );
        return;
      }

      const url = await uploadMediaFile(fileToUpload, folder, (pct) => setUploadPercent(pct));
      if (target === 'cover') {
        setPortfolioForm((prev) => ({ ...prev, coverImageUrl: url }));
      } else if (target === 'video') {
        setPortfolioForm((prev) => ({ ...prev, videoUrl: url }));
      } else if (target === 'gallery') {
        setPortfolioForm((prev) => ({
          ...prev,
          galleryUrls: [...prev.galleryUrls, url].slice(0, 8),
        }));
      } else if (target === 'sectionMedia') {
        setSectionForm((prev) => ({ ...prev, mediaUrl: url }));
      }
      setStatusMessage({
        type: 'success',
        text: `File "${fileToUpload.name}" berhasil diunggah ke cloud storage.`,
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
    setShowLinkComposer(false);
    setLinkLabel('');
    setLinkUrl('');
    setLinkError(null);
    setPreviewDescription(false);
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
    setShowLinkComposer(false);
    setLinkLabel('');
    setLinkUrl('');
    setLinkError(null);
    setPreviewDescription(false);
    setShowPortfolioForm(true);
    setStatusMessage(null);
  };

  const handleToggleLinkComposer = () => {
    if (showLinkComposer) {
      setShowLinkComposer(false);
      setLinkError(null);
      return;
    }

    const textarea = descriptionTextareaRef.current;
    const text = portfolioForm.description;
    const start = textarea ? textarea.selectionStart : text.length;
    const end = textarea ? textarea.selectionEnd : text.length;
    descriptionSelectionRef.current = { start, end };
    const selectedText = text.slice(start, end).replace(/\s+/g, ' ').trim();

    setLinkLabel(selectedText);
    setLinkUrl('');
    setLinkError(null);
    setPreviewDescription(false);
    setShowLinkComposer(true);
  };

  const handleInsertTeamLink = () => {
    const cleanLabel = linkLabel.replace(/[\r\n[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleanLabel) {
      setLinkError('Masukkan nama anggota tim terlebih dahulu.');
      return;
    }

    const normalizedUrl = normalizeExternalWebsiteUrl(linkUrl);
    if (!normalizedUrl) {
      setLinkError('Masukkan URL website yang valid (http:// atau https://).');
      return;
    }

    const markdownLink = `[${cleanLabel}](${normalizedUrl})`;
    const currentText = portfolioForm.description;
    const { start, end } = descriptionSelectionRef.current;
    const safeStart = Math.max(0, Math.min(start, currentText.length));
    const safeEnd = Math.max(safeStart, Math.min(end, currentText.length));
    const updatedText = `${currentText.slice(0, safeStart)}${markdownLink}${currentText.slice(safeEnd)}`;
    const nextCursor = safeStart + markdownLink.length;

    setPortfolioForm((prev) => ({ ...prev, description: updatedText }));
    setShowLinkComposer(false);
    setLinkLabel('');
    setLinkUrl('');
    setLinkError(null);

    requestAnimationFrame(() => {
      const el = descriptionTextareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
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
    if (siteProfile.avatarUrl.length > SCHEMA_LIMITS.siteProfile.avatarUrlMax) {
      setStatusMessage({
        type: 'error',
        text: `URL foto profil maksimal ${SCHEMA_LIMITS.siteProfile.avatarUrlMax} karakter.`,
      });
      return;
    }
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
        text:
          lang === 'id'
            ? 'Pengaturan profil & halaman utama tersimpan ke cloud.'
            : 'Profile & page settings saved to cloud.',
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

  const inputCls =
    'w-full px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600';

  const preferenceControls = (
    <div className="flex items-center gap-2">
      <div
        role="group"
        aria-label="Language switcher"
        className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium"
      >
        <Languages className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 mx-1.5" aria-hidden="true" />
        <button
          type="button"
          onClick={() => onChangeLang('id')}
          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
            lang === 'id'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-lime-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          ID
        </button>
        <button
          type="button"
          onClick={() => onChangeLang('en')}
          className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
            lang === 'en'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-lime-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          EN
        </button>
      </div>
      <button
        type="button"
        onClick={onToggleTheme}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
  );

  // Auth loading
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {lang === 'id' ? 'Memeriksa sesi administrator...' : 'Checking administrator session...'}
        </p>
      </div>
    );
  }

  // Unauthenticated Login Gate
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Admin Portofolio' : 'Portfolio Admin'}
          </span>
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'id' ? 'Kembali ke Portofolio' : 'Back to Portfolio'}</span>
          </button>
        </header>

        <div className="max-w-6xl w-full mx-auto px-6 pt-5 flex justify-end">
          {preferenceControls}
        </div>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                {lang === 'id' ? 'Akses Terbatas' : 'Restricted Access'}
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Masuk ke Panel Admin' : 'Sign in to Admin Console'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'id'
                  ? 'Halaman ini khusus untuk mengatur seluruh isi website, portofolio, pengalaman, pendidikan, keahlian, serta lampiran foto atau video. Hanya akun administrator terverifikasi ('
                  : 'This area manages website content, projects, experience, education, skills, and media attachments. Only verified administrator ('}
                <span className="font-mono text-xs text-slate-800 dark:text-slate-200">{PRIMARY_ADMIN_EMAIL}</span>
                {lang === 'id' ? ') yang diizinkan.' : ') is permitted.'}
              </p>
            </div>

            {authError && (
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              disabled={authBusy}
              className="w-full py-3 px-5 bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-700 dark:hover:bg-blue-500 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {authBusy
                ? lang === 'id'
                  ? 'Menghubungkan ke Google...'
                  : 'Connecting to Google...'
                : lang === 'id'
                  ? 'Masuk dengan Google'
                  : 'Sign in with Google'}
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Signed in, but NOT Admin
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 h-16 flex items-center justify-between">
          <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Admin Portofolio' : 'Portfolio Admin'}
          </span>
          <button
            type="button"
            onClick={onBackPublic}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'id' ? 'Kembali ke Portofolio' : 'Back to Portfolio'}</span>
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-red-700 dark:text-red-400">
              <ShieldAlert className="w-6 h-6 shrink-0" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold">
                {lang === 'id' ? 'Akses Ditolak' : 'Access Denied'}
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'id' ? 'Akun ' : 'Account '}
              <span className="font-mono text-slate-900 dark:text-white">{user.email}</span>
              {lang === 'id'
                ? ` tidak memiliki izin administrator. Silakan keluar dan masuk menggunakan akun administrator utama (${PRIMARY_ADMIN_EMAIL}).`
                : ` does not have administrator permission. Please sign out and use the primary administrator account (${PRIMARY_ADMIN_EMAIL}).`}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 py-2.5 px-4 bg-slate-900 dark:bg-red-600 text-white text-sm font-medium rounded-xl hover:bg-slate-800 cursor-pointer"
              >
                {lang === 'id' ? 'Keluar Akun' : 'Sign Out'}
              </button>
              <button
                type="button"
                onClick={onBackPublic}
                className="flex-1 py-2.5 px-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                {lang === 'id' ? 'Lihat Portofolio' : 'View Portfolio'}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6fb] dark:bg-[#050811] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Admin Top Bar: 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-[#080d1a]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackPublic}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'id' ? 'Kelola Portofolio' : 'Manage Portfolio'}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setActiveTab('portfolio')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'portfolio'
                  ? 'text-blue-700 dark:text-lime-400 underline underline-offset-4'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'id' ? 'Proyek & Media' : 'Projects & Media'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'sections'
                  ? 'text-blue-700 dark:text-lime-400 underline underline-offset-4'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'id' ? 'CV, Pendidikan & Keahlian' : 'CV, Education & Skills'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'text-blue-700 dark:text-lime-400 underline underline-offset-4'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'id' ? 'Hero, KPI, Teks & Kontak' : 'Hero, KPI, Copy & Contact'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('coverLetter')}
              className={`whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'coverLetter'
                  ? 'text-blue-700 dark:text-lime-400 underline underline-offset-4'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'id' ? 'Cover Letter & CV AI' : 'Cover Letter & CV AI'}
            </button>
            <button
              type="button"
              onClick={onBackPublic}
              className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'id' ? 'Lihat Web Publik' : 'View Public Site'}
            </button>
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium rounded-lg hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'id' ? 'Keluar Admin' : 'Sign Out'}</span>
          </button>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto bg-slate-50 dark:bg-slate-950">
          {(
            [
              { id: 'portfolio', label: lang === 'id' ? 'Proyek & Media' : 'Projects' },
              { id: 'sections', label: lang === 'id' ? 'CV & Keahlian' : 'CV & Skills' },
              { id: 'profile', label: lang === 'id' ? 'Hero, KPI & Kontak' : 'Hero & Contact' },
              { id: 'coverLetter', label: 'Cover Letter & CV AI' },
            ] as const
          ).map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setActiveTab(tabItem.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === tabItem.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onBackPublic}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0 ml-auto"
          >
            {lang === 'id' ? 'Web Publik' : 'Public Site'}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        {/* Compact Preferences & Session Info Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Admin: <span className="font-mono text-slate-800 dark:text-slate-200">{user.email}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={async () => {
                let cache = getTranslationCacheSnapshot();
                const pending = collectPendingTranslationTexts(
                  siteProfile,
                  portfolioList,
                  sectionList,
                  lang,
                  cache,
                );
                if (pending.length > 0) {
                  await Promise.all(pending.map((text) => translateDynamicText(text, lang)));
                  cache = getTranslationCacheSnapshot();
                }
                generateAtsCvPdf({
                  profile: resolveProfileForLanguage(siteProfile, lang, cache),
                  items: resolvePortfolioItemsForLanguage(portfolioList, lang, cache),
                  sections: resolveSectionsForLanguage(sectionList, lang, cache),
                  lang,
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-600 dark:hover:border-blue-500 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.downloadCvFull}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (onClearTranslationCache) {
                  onClearTranslationCache();
                } else {
                  clearTranslationCache();
                }
                setStatusMessage({
                  type: 'success',
                  text:
                    lang === 'id'
                      ? 'Cache terjemahan lama untuk seluruh konten website telah dihapus. Terjemahan bahasa Inggris akan diperbarui ulang secara otomatis.'
                      : 'Old translation cache for all website content has been cleared. English translations will be refreshed automatically.',
                });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-500 dark:hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'id' ? 'Hapus Cache Terjemahan' : 'Clear Translation Cache'}</span>
            </button>
            {preferenceControls}
          </div>
        </div>

        {/* Status Banner */}
        {statusMessage && (
          <div
            className={`p-4 rounded-xl border text-sm flex items-start justify-between gap-4 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-900 dark:text-red-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-red-700 dark:text-red-400" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs font-medium underline shrink-0 cursor-pointer"
            >
              {lang === 'id' ? 'Tutup' : 'Dismiss'}
            </button>
          </div>
        )}

        {/* Sync Missing Default Content to Cloud Prompt */}
        {needsInitialSync && (
          <div className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Salin Konten Bawaan ke Cloud Agar Bisa Diedit'
                  : 'Sync Default Content to Cloud for Editing'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'id'
                  ? 'Sebagian konten bawaan website (seperti proyek, pendidikan, atau keahlian) belum tersimpan di Cloud Firestore. Klik tombol di samping untuk menyalin bagian yang belum ada tanpa menimpa data yang sudah Anda edit.'
                  : 'Some default website sections are not yet saved in Cloud Firestore. Click the button to copy missing items without overwriting your existing edits.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSeedCv}
              disabled={seedingCv}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 dark:bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Database className="w-4 h-4" aria-hidden="true" />
              <span>
                {seedingCv
                  ? lang === 'id'
                    ? 'Menyinkronkan...'
                    : 'Syncing...'
                  : lang === 'id'
                    ? 'Salin Konten ke Cloud'
                    : 'Sync Content to Cloud'}
              </span>
            </button>
          </div>
        )}

        {/* TAB 1: PORTFOLIO & MEDIA */}
        {activeTab === 'portfolio' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {lang === 'id' ? 'Manajemen Konten Portofolio' : 'Portfolio Content Manager'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'id'
                    ? 'Tambah, ubah, publikasikan, atau hapus proyek beserta lampiran foto dan video.'
                    : 'Add, edit, publish, or remove projects along with photo and video attachments.'}
                </p>
              </div>
              <button
                type="button"
                onClick={openCreatePortfolio}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 dark:bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'id' ? 'Tambah Konten' : 'Add Project'}</span>
              </button>
            </div>

            {loadingCloud ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
                {lang === 'id' ? 'Memuat konten dari Firestore...' : 'Loading content from Firestore...'}
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
                {portfolioList.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    {lang === 'id'
                      ? 'Belum ada proyek tersimpan di cloud. Klik "Salin Konten ke Cloud" di atas atau klik "Tambah Konten".'
                      : 'No projects saved in the cloud yet. Click "Sync Content to Cloud" above or "Add Project".'}
                  </div>
                ) : (
                  portfolioList.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div className="w-24 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                          {item.coverImageUrl ? (
                            <MediaPreview
                              url={item.coverImageUrl}
                              alt={item.title}
                              className="w-full h-full"
                              compact
                            />
                          ) : item.videoUrl ? (
                            <Film className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-blue-700 dark:text-blue-400">{item.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{item.period}</span>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                item.published
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              {item.published ? (lang === 'id' ? 'Publik' : 'Published') : 'Draft'}
                            </span>
                            {item.featured && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-900 dark:text-white font-medium">
                                  {lang === 'id' ? 'Unggulan' : 'Featured'}
                                </span>
                              </>
                            )}
                          </div>
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">{item.summary}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePublishPortfolio(item)}
                          title={item.published ? 'Set Draft' : 'Publish'}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {item.published ? (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {item.published
                              ? lang === 'id'
                                ? 'Sembunyikan'
                                : 'Hide'
                              : lang === 'id'
                                ? 'Publikasikan'
                                : 'Publish'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPortfolio(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 rounded-lg text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{lang === 'id' ? 'Hapus' : 'Delete'}</span>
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
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Manajemen Pengalaman, Pendidikan, Sertifikasi & Keahlian'
                    : 'Experience, Education, Certifications & Skills Manager'}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'id'
                    ? 'Kelola seluruh bagian riwayat karier, pendidikan, sertifikasi BNSP, pelatihan, prestasi, hingga daftar kompetensi teknis.'
                    : 'Manage your career history, education, BNSP certifications, training courses, awards, and technical competencies.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openCreateSection()}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-700 dark:bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'id' ? 'Tambah Entri' : 'Add Entry'}</span>
              </button>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 dark:bg-slate-800/90 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setSectionFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  sectionFilter === 'all'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.portfolio.all} ({sectionList.length})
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
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {sectionLabels[st]} ({count})
                  </button>
                );
              })}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
              {filteredSections.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Belum ada entri pada kategori ini. Klik "Salin Konten ke Cloud" di atas atau "Tambah Entri".'
                    : 'No entries in this category yet. Click "Sync Content to Cloud" above or "Add Entry".'}
                </div>
              ) : (
                filteredSections.map((sec) => (
                  <div
                    key={sec.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-blue-700 dark:text-blue-400">
                          {sectionLabels[sec.sectionType]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{sec.period}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            sec.published
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          {sec.published ? (lang === 'id' ? 'Publik' : 'Published') : 'Draft'}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {sec.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                        {sec.subtitle || sec.details.replace(/\n/g, ' · ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => togglePublishSection(sec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {sec.published ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {sec.published
                            ? lang === 'id'
                              ? 'Sembunyikan'
                              : 'Hide'
                            : lang === 'id'
                              ? 'Tampilkan'
                              : 'Show'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditSection(sec)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 rounded-lg text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{lang === 'id' ? 'Hapus' : 'Delete'}</span>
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
            <form onSubmit={handleSaveProfile} className="lg:col-span-8 space-y-6">
              {/* Card 1: Identitas & Hero Utama */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Hero, Identitas & Foto Profil Tanpa Latar Belakang'
                      : 'Hero, Identity & Cutout Profile Portrait'}
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    {lang === 'id'
                      ? 'Atur judul utama, ringkasan pembuka, nama navbar, serta foto profil pada kartu Professional Profile Hero.'
                      : 'Configure main headline, summary, navbar brand, and portrait inside the Professional Profile Hero card.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Nama Brand (Navbar)' : 'Brand Name (Navbar)'}
                    </span>
                    <input
                      type="text"
                      value={siteProfile.brandName}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, brandName: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Nama Lengkap' : 'Full Name'}
                    </span>
                    <input
                      type="text"
                      required
                      value={siteProfile.fullName}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, fullName: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Jabatan / Peran' : 'Role / Title'}
                    </span>
                    <input
                      type="text"
                      required
                      value={siteProfile.roleTitle}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, roleTitle: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                </div>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'id' ? 'Headline Utama' : 'Main Headline'}
                  </span>
                  <input
                    type="text"
                    required
                    value={siteProfile.headline}
                    onChange={(e) =>
                      setSiteProfile({ ...siteProfile, headline: e.target.value })
                    }
                    className={inputCls}
                  />
                </label>

                <label className="block space-y-1.5 text-sm">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {lang === 'id' ? 'Ringkasan Profil' : 'Profile Summary'}
                  </span>
                  <textarea
                    rows={4}
                    required
                    value={siteProfile.summary}
                    onChange={(e) =>
                      setSiteProfile({ ...siteProfile, summary: e.target.value })
                    }
                    className={inputCls}
                  />
                </label>

                {/* Hero Professional Profile Photo Controls */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                      {lang === 'id'
                        ? 'Foto Profil Hero (Bagian Professional Profile)'
                        : 'Hero Profile Photo (Professional Profile Card)'}
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoCutoutAvatar}
                        disabled={removingBg}
                        onChange={(e) => void handleToggleAutoCutout(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-600"
                      />
                      <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      <span>
                        {removingBg
                          ? lang === 'id'
                            ? 'Menghapus latar belakang...'
                            : 'Removing background...'
                          : lang === 'id'
                            ? 'Hapus Latar Belakang Otomatis (untuk foto JPG)'
                            : 'Auto Remove Background (for JPG photos)'}
                      </span>
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    {siteProfile.avatarUrl.startsWith('data:image/') ? (
                      <div className="flex-1 flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800/70 rounded-xl text-xs text-emerald-700 dark:text-emerald-300">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          {lang === 'id'
                            ? 'Foto terunggah langsung & siap tampil di Professional Profile Hero'
                            : 'Photo uploaded & ready to display in Professional Profile Hero'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOriginalAvatarUrl(null);
                            setSiteProfile({ ...siteProfile, avatarUrl: '' });
                          }}
                          className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline shrink-0 cursor-pointer"
                        >
                          {lang === 'id' ? 'Pakai URL' : 'Use URL'}
                        </button>
                      </div>
                    ) : (
                      <input
                        type="text"
                        placeholder={
                          lang === 'id'
                            ? 'Atau tempel URL foto profil (https://...)'
                            : 'Or paste profile photo URL (https://...)'
                        }
                        value={siteProfile.avatarUrl}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, avatarUrl: e.target.value })
                        }
                        className="flex-1 px-3.5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    )}
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0">
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {uploadTarget === 'avatar' && uploadPercent !== null
                          ? `${uploadPercent}%`
                          : lang === 'id'
                            ? 'Unggah Foto'
                            : 'Upload Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleFileUpload(e, 'images', 'avatar')}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {(cutoutDownloadUrl || siteProfile.avatarUrl.trim()) && (
                    <div className="flex flex-col sm:flex-row items-center gap-4 pt-2">
                      <div className="w-28 h-28 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:10px_10px] flex items-center justify-center shrink-0">
                        <MediaPreview
                          url={siteProfile.avatarUrl.trim() || cutoutDownloadUrl || ''}
                          alt="Pratinjau Foto Profil Hero"
                          objectFit="contain"
                          objectPosition="bottom"
                          className="w-full h-full"
                        />
                      </div>
                      <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <p>
                          {lang === 'id' ? (
                            <>
                              Pratinjau foto profil. Foto akan langsung tampil di kartu{' '}
                              <strong>Professional Profile</strong> pada bagian Hero halaman utama portofolio.
                            </>
                          ) : (
                            <>
                              Profile photo preview. Displays directly inside the{' '}
                              <strong>Professional Profile</strong> card in the Hero section.
                            </>
                          )}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          {siteProfile.avatarUrl.trim() && (
                            <button
                              type="button"
                              disabled={removingBg}
                              onClick={() =>
                                void applyCutoutToExistingAvatar(siteProfile.avatarUrl.trim())
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer disabled:opacity-50"
                            >
                              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {removingBg
                                  ? lang === 'id'
                                    ? 'Memproses...'
                                    : 'Processing...'
                                  : lang === 'id'
                                    ? 'Hapus Latar Sekarang'
                                    : 'Remove Background Now'}
                              </span>
                            </button>
                          )}
                          {cutoutDownloadUrl && (
                            <a
                              href={cutoutDownloadUrl}
                              download="profile-cutout.png"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-medium hover:bg-blue-700"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{lang === 'id' ? 'Unduh PNG Transparan' : 'Download Transparent PNG'}</span>
                            </a>
                          )}
                          {siteProfile.avatarUrl.trim() && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveHeroAvatar()}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {lang === 'id' ? 'Hapus Foto Hero' : 'Remove Hero Photo'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Kartu Profil Kanan */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? 'Detail Profil Kanan (Organisasi, Fokus & Badge)'
                      : 'Right Profile Card Details (Organization, Focus & Badge)'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Organisasi / Tempat Kerja' : 'Organization / Workplace'}
                      </span>
                      <input
                        type="text"
                        value={siteProfile.heroOrgLabel}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroOrgLabel: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Fokus Utama' : 'Core Focus'}
                      </span>
                      <input
                        type="text"
                        value={siteProfile.heroFocusValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroFocusValue: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Pendidikan Singkat' : 'Short Education'}
                      </span>
                      <input
                        type="text"
                        value={siteProfile.heroEducationValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroEducationValue: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Sertifikasi Singkat' : 'Short Certification'}
                      </span>
                      <input
                        type="text"
                        value={siteProfile.heroCertValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroCertValue: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Stack Inti' : 'Core Stack'}
                      </span>
                      <input
                        type="text"
                        value={siteProfile.heroStackValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroStackValue: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {lang === 'id' ? 'Label Pojok Bawah (misal TOEP 510)' : 'Bottom Corner Badge (e.g. TOEP 510)'}
                      </span>
                      <input
                        type="text"
                        value={siteProfile.heroBadgeValue}
                        onChange={(e) =>
                          setSiteProfile({ ...siteProfile, heroBadgeValue: e.target.value })
                        }
                        className={inputCls}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Card 1B: Banner Animasi Partikel Hero */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Banner Animasi Partikel Hero' : 'Hero Particle Banner'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'id'
                      ? 'Mengatur teks label atas, teks utama animasi partikel, dan keterangan bawah pada bagian banner hero. Klik Simpan Seluruh Pengaturan Halaman untuk menerapkan perubahan.'
                      : 'Controls the eyebrow label, main particle-morph text, and bottom caption on the hero banner. Click Save All Page Settings to apply changes.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Label Atas (Eyebrow)' : 'Top Label (Eyebrow)'}
                    </span>
                    <input
                      type="text"
                      value={siteProfile.heroStatementEyebrow ?? ''}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, heroStatementEyebrow: e.target.value })
                      }
                      maxLength={SCHEMA_LIMITS.siteProfile.heroStatementEyebrowMax}
                      placeholder="[DATAVERSE] · RISET OPERASI & ANALITIK"
                      className={inputCls}
                    />
                  </label>

                  <label className="block space-y-1 text-xs">
                    <span className="flex items-center justify-between gap-2 font-medium text-slate-700 dark:text-slate-300">
                      <span>{lang === 'id' ? 'Teks Utama Partikel' : 'Main Particle Text'}</span>
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                        {(siteProfile.heroStatementText ?? '').length}/
                        {SCHEMA_LIMITS.siteProfile.heroStatementTextMax}
                      </span>
                    </span>
                    <input
                      type="text"
                      value={siteProfile.heroStatementText ?? ''}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, heroStatementText: e.target.value })
                      }
                      maxLength={SCHEMA_LIMITS.siteProfile.heroStatementTextMax}
                      placeholder={lang === 'id' ? 'DATA KE KEPUTUSAN' : 'DATA TO DECISIONS'}
                      className={inputCls}
                    />
                  </label>

                  <label className="block space-y-1 text-xs md:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'id' ? 'Keterangan Bawah (Caption)' : 'Bottom Caption'}
                    </span>
                    <input
                      type="text"
                      value={siteProfile.heroStatementCaption ?? ''}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, heroStatementCaption: e.target.value })
                      }
                      maxLength={SCHEMA_LIMITS.siteProfile.heroStatementCaptionMax}
                      placeholder={
                        siteProfile.heroStackValue
                          ? `${siteProfile.heroFocusValue} · ${siteProfile.heroStackValue}`
                          : siteProfile.heroFocusValue
                      }
                      className={inputCls}
                    />
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {lang === 'id'
                        ? 'Biarkan kosong untuk otomatis menggunakan gabungan Fokus Utama & Stack Inti.'
                        : 'Leave empty to automatically fall back to Core Focus & Core Stack.'}
                    </span>
                  </label>
                </div>

                {/* Live compact preview */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#03050c] px-4 py-6 text-center space-y-2">
                  {(siteProfile.heroStatementEyebrow ?? '').trim() && (
                    <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.2em] uppercase text-blue-700 dark:text-lime-400 break-words">
                      {siteProfile.heroStatementEyebrow}
                    </p>
                  )}
                  <p className="font-display font-bold tracking-wider uppercase text-2xl sm:text-3xl text-slate-900 dark:text-white break-words">
                    {(siteProfile.heroStatementText ?? '').trim() ||
                      (lang === 'id' ? 'DATA KE KEPUTUSAN' : 'DATA TO DECISIONS')}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                    {(siteProfile.heroStatementCaption ?? '').trim() ||
                      (siteProfile.heroStackValue
                        ? `${siteProfile.heroFocusValue} · ${siteProfile.heroStackValue}`
                        : siteProfile.heroFocusValue)}
                  </p>
                </div>
              </div>

              {/* Card 2: Kartu KPI */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Kartu KPI Utama (Di Bawah Hero)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl"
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
                        className="sm:col-span-4 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-medium text-slate-900 dark:text-slate-100"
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
                        className="sm:col-span-7 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100"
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
                        className="sm:col-span-1 h-9 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card 3: Teks Berjalan (Marquee) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Teks Berjalan (Marquee Kanan ke Kiri)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Daftar kata kunci yang berjalan di pita pemisah halaman (maksimal {SCHEMA_LIMITS.siteProfile.marqueeMaxCount} item).
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMarqueeText}
                    onChange={(e) => setNewMarqueeText(e.target.value)}
                    placeholder="Tambah topik teks berjalan..."
                    className={inputCls}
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
                    className="px-4 py-2 bg-slate-900 dark:bg-blue-600 text-white text-xs font-medium rounded-xl hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer shrink-0"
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
                        className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100"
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
                        className="p-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Card 4: Judul Seksi, Bahasa, CV & Kontak */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-5">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Teks Seksi, Bahasa, Kontak & File CV
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Judul Seksi Portofolio
                    </span>
                    <input
                      type="text"
                      value={siteProfile.portfolioHeading}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, portfolioHeading: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Subjudul Seksi Portofolio
                    </span>
                    <textarea
                      rows={2}
                      value={siteProfile.portfolioSubtitle}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, portfolioSubtitle: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Subjudul Seksi Keahlian
                    </span>
                    <input
                      type="text"
                      value={siteProfile.skillsSubtitle}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, skillsSubtitle: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Bahasa yang Dikuasai
                    </span>
                    <input
                      type="text"
                      value={siteProfile.languagesText}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, languagesText: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Judul Seksi Kontak
                    </span>
                    <input
                      type="text"
                      value={siteProfile.contactHeading}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, contactHeading: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Deskripsi Ajakan Kontak
                    </span>
                    <textarea
                      rows={2}
                      value={siteProfile.contactDescription}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, contactDescription: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>

                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Lokasi</span>
                    <input
                      type="text"
                      value={siteProfile.location}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, location: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Email Publik</span>
                    <input
                      type="email"
                      value={siteProfile.publicEmail}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, publicEmail: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Nomor Telepon</span>
                    <input
                      type="text"
                      value={siteProfile.phoneDisplay}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, phoneDisplay: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm">
                    <span className="font-medium text-slate-700 dark:text-slate-300">URL LinkedIn</span>
                    <input
                      type="url"
                      value={siteProfile.linkedinUrl}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, linkedinUrl: e.target.value })
                      }
                      className={inputCls}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {lang === 'id'
                        ? 'URL Portofolio (otomatis tercantum di CV ATS & Cover Letter)'
                        : 'Portfolio URL (auto-included in ATS CV & Cover Letter)'}
                    </span>
                    <input
                      type="text"
                      value={siteProfile.portfolioUrl}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, portfolioUrl: e.target.value })
                      }
                      placeholder="https://mfrzkndi.github.io/MyPortfolio"
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </label>
                  <label className="block space-y-1.5 text-sm sm:col-span-2">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Tautan File CV (PDF)
                    </span>
                    <input
                      type="text"
                      value={siteProfile.cvUrl}
                      onChange={(e) =>
                        setSiteProfile({ ...siteProfile, cvUrl: e.target.value })
                      }
                      className={`${inputCls} font-mono text-xs`}
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-6 py-3 bg-blue-700 dark:bg-blue-600 text-white text-sm font-medium rounded-xl hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {savingProfile
                    ? lang === 'id'
                      ? 'Menyimpan...'
                      : 'Saving...'
                    : lang === 'id'
                      ? 'Simpan Seluruh Pengaturan Halaman'
                      : 'Save All Page Settings'}
                </button>
              </div>
            </form>

            {/* Cloud & GitHub Pages Guide */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 sticky top-24">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Sinkronisasi & Hosting GitHub Pages
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Seluruh konten yang Anda ubah di panel admin tersimpan di Cloud Firestore dan langsung tampil tanpa perlu deploy ulang GitHub Pages.
                </p>
                <ol className="text-sm text-slate-700 dark:text-slate-300 space-y-2.5 list-decimal pl-5">
                  <li>
                    Pastikan <strong>Settings → Pages → Source</strong> di repository GitHub Anda disetel ke <strong>GitHub Actions</strong>.
                  </li>
                  <li>
                    Tambahkan domain <span className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">mfrzkndi.github.io</span> di{' '}
                    <a
                      href="https://console.firebase.google.com/project/fifth-reference-sdrm3/authentication/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 dark:text-blue-400 underline hover:text-blue-800 dark:hover:text-blue-300"
                    >
                      Firebase Console → Authentication → Authorized Domains
                    </a>{' '}
                    agar login admin berjalan di{' '}
                    <span className="font-mono text-xs">https://mfrzkndi.github.io/MyPortfolio/</span>.
                  </li>
                </ol>
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleSeedCv}
                    disabled={seedingCv}
                    className="w-full py-2.5 px-4 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {seedingCv ? 'Menyinkronkan...' : 'Salin Konten Bawaan yang Belum Ada'}
                  </button>
                </div>
              </div>
            </aside>
          </section>
        )}

        {/* TAB 4: AI COVER LETTER AGENT */}
        {activeTab === 'coverLetter' && (
          <CoverLetterAgentPanel
            user={user}
            siteProfile={siteProfile}
            portfolioList={portfolioList}
            sectionList={sectionList}
            lang={lang}
          />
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
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full p-6 sm:p-8 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {editingPortfolioId ? 'Edit Konten Portofolio' : 'Tambah Konten Portofolio'}
              </h2>
              <button
                type="button"
                onClick={() => setShowPortfolioForm(false)}
                className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Batal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">Judul Proyek / Konten</span>
                <input
                  type="text"
                  required
                  value={portfolioForm.title}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, title: e.target.value })
                  }
                  placeholder="Contoh: Auto Dispatch System & Fleet Optimization"
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Kategori</span>
                <select
                  value={portfolioForm.category}
                  onChange={(e) =>
                    setPortfolioForm({
                      ...portfolioForm,
                      category: e.target.value as PortfolioCategory,
                    })
                  }
                  className={inputCls}
                >
                  {PORTFOLIO_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Periode / Tanggal</span>
                <input
                  type="text"
                  required
                  value={portfolioForm.period}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, period: e.target.value })
                  }
                  placeholder="Contoh: Mei 2025 atau Nov 2022 – Sekarang"
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Organisasi / Klien</span>
                <input
                  type="text"
                  value={portfolioForm.organization}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, organization: e.target.value })
                  }
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Dampak / Hasil Utama</span>
                <input
                  type="text"
                  value={portfolioForm.impactMetric}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, impactMetric: e.target.value })
                  }
                  placeholder="Contoh: Finalis ANNOVA 2025 / Efisiensi +18%"
                  className={inputCls}
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Ringkasan Singkat (Tampil di Kartu)
              </span>
              <textarea
                rows={2}
                required
                value={portfolioForm.summary}
                onChange={(e) =>
                  setPortfolioForm({ ...portfolioForm, summary: e.target.value })
                }
                className={inputCls}
              />
            </label>

            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="portfolio-description-input"
                  className="font-medium text-slate-700 dark:text-slate-300"
                >
                  Deskripsi Lengkap
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleLinkComposer}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      showLinkComposer
                        ? 'bg-blue-700 border-blue-700 text-white dark:bg-lime-400 dark:border-lime-400 dark:text-slate-950'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sisipkan Tautan Anggota</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDescription((prev) => !prev);
                      setShowLinkComposer(false);
                      setLinkError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      previewDescription
                        ? 'bg-slate-900 border-slate-900 text-white dark:bg-slate-100 dark:border-slate-100 dark:text-slate-950'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{previewDescription ? 'Edit Teks' : 'Pratinjau'}</span>
                  </button>
                </div>
              </div>

              {showLinkComposer && (
                <div className="p-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Nama Anggota Tim
                      </span>
                      <input
                        type="text"
                        value={linkLabel}
                        onChange={(e) => {
                          setLinkLabel(e.target.value);
                          if (linkError) setLinkError(null);
                        }}
                        placeholder="Contoh: Budi Santoso"
                        className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        URL Website
                      </span>
                      <input
                        type="text"
                        value={linkUrl}
                        onChange={(e) => {
                          setLinkUrl(e.target.value);
                          if (linkError) setLinkError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleInsertTeamLink();
                          }
                        }}
                        placeholder="https://website.com atau linkedin.com/in/..."
                        className="w-full px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                  {linkError && (
                    <p className="text-xs text-red-600 dark:text-red-400">{linkError}</p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowLinkComposer(false);
                        setLinkError(null);
                      }}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleInsertTeamLink}
                      className="px-3 py-1 rounded-lg text-xs font-semibold bg-blue-700 text-white hover:bg-blue-800 dark:bg-lime-400 dark:text-slate-950 dark:hover:bg-lime-300"
                    >
                      Sisipkan
                    </button>
                  </div>
                </div>
              )}

              {previewDescription ? (
                <div className="min-h-[112px] p-3.5 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-xl text-sm leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-line">
                  {portfolioForm.description.trim() ? (
                    <RichTextWithLinkPreview text={portfolioForm.description} lang={lang} />
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">
                      Belum ada deskripsi untuk dipratinjau.
                    </span>
                  )}
                </div>
              ) : (
                <textarea
                  id="portfolio-description-input"
                  ref={descriptionTextareaRef}
                  rows={5}
                  required
                  value={portfolioForm.description}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, description: e.target.value })
                  }
                  placeholder="Tulis deskripsi proyek... Gunakan tombol Sisipkan Tautan Anggota atau format [Nama Anggota](https://website.com)."
                  className={inputCls}
                />
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sorot nama lalu klik <span className="font-medium">Sisipkan Tautan Anggota</span>, atau ketik langsung{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono">
                  [Nama Anggota](https://website.com)
                </code>
                . Klik <span className="font-medium">Pratinjau</span> untuk menguji popup tautan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Perangkat / Tools (pisahkan koma)
                </span>
                <input
                  type="text"
                  required
                  value={toolsText}
                  onChange={(e) => setToolsText(e.target.value)}
                  placeholder="SQL Server, Power BI, Python"
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Urutan Tampil</span>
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
                  className={`${inputCls} tabular-nums`}
                />
              </label>
            </div>

            {/* Lampiran Foto & Video */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Lampiran Foto & Video
              </h3>

              {/* Cover Photo */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0">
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
                  <div className="mt-2 h-36 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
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
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0">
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
                  <div className="mt-2 aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-black">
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
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Galeri Tambahan (Maksimal 8 Foto / Video)
                </span>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={newGalleryUrl}
                    onChange={(e) => setNewGalleryUrl(e.target.value)}
                    placeholder="Tempel URL foto atau video tambahan..."
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                    className="px-3.5 py-2 bg-slate-900 dark:bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer shrink-0"
                  >
                    Tambah URL
                  </button>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0">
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
                        className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 group"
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
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-700"
                />
                <span className="text-slate-700 dark:text-slate-300">Publikasikan di halaman utama</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={portfolioForm.featured}
                  onChange={(e) =>
                    setPortfolioForm({ ...portfolioForm, featured: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-700"
                />
                <span className="text-slate-700 dark:text-slate-300">Jadikan proyek unggulan</span>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowPortfolioForm(false)}
                className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingPortfolio}
                className="px-6 py-2.5 bg-blue-700 dark:bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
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
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-5 my-auto max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {editingSectionId ? 'Edit Entri CV / Keahlian' : 'Tambah Entri CV / Keahlian'}
              </h2>
              <button
                type="button"
                onClick={() => setShowSectionForm(false)}
                className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Batal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">Jenis Bagian</span>
                <select
                  value={sectionForm.sectionType}
                  onChange={(e) =>
                    setSectionForm({
                      ...sectionForm,
                      sectionType: e.target.value as SectionType,
                    })
                  }
                  className={inputCls}
                >
                  {SECTION_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {sectionLabels[st]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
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
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm sm:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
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
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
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
                  className={inputCls}
                />
              </label>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Lokasi / No. Sertifikat
                </span>
                <input
                  type="text"
                  value={sectionForm.location}
                  onChange={(e) =>
                    setSectionForm({ ...sectionForm, location: e.target.value })
                  }
                  className={inputCls}
                />
              </label>
            </div>

            <label className="block space-y-1.5 text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">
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
                className={inputCls}
              />
            </label>

            {sectionForm.sectionType !== 'skill' && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="flex-1 px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0">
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
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-blue-700"
                />
                <span className="text-slate-700 dark:text-slate-300">Tampilkan di web publik</span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm">
                <span className="text-slate-600 dark:text-slate-400">Urutan:</span>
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
                  className="w-20 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSectionForm(false)}
                className="px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingSection}
                className="px-6 py-2.5 bg-blue-700 dark:bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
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
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Konfirmasi Hapus Konten
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Apakah Anda yakin ingin menghapus{' '}
              <strong className="text-slate-900 dark:text-white">&ldquo;{confirmDelete.title}&rdquo;</strong>{' '}
              secara permanen dari database cloud?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                disabled={deleting}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
