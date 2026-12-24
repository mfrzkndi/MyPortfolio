import {
  DEFAULT_PORTFOLIO_ITEMS,
  DEFAULT_PROFILE_SECTIONS,
  DEFAULT_SITE_PROFILE,
} from '../data/defaultPortfolio';
import type {
  KpiMetric,
  PortfolioItem,
  ProfileSection,
  SiteProfile,
} from '../types/portfolio';
import {
  getCachedTranslation,
  makeTranslationCacheKey,
  shouldAutoTranslate,
} from './autoTranslate';
import {
  DEFAULT_PORTFOLIO_ITEMS_EN,
  DEFAULT_PROFILE_SECTIONS_EN,
  DEFAULT_SITE_PROFILE_EN,
  type Language,
} from './translations';

/**
 * Normalizes typography and whitespace differences (newlines, non-breaking spaces,
 * smart quotes, en/em dashes) so Firestore-stored defaults match cleanly.
 */
function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u00A0\s]+/g, ' ')
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    .trim();
}

function buildPairLookup(
  pairs: ReadonlyArray<readonly [string, string]>,
): { toEn: Map<string, string>; toId: Map<string, string> } {
  const toEn = new Map<string, string>();
  const toId = new Map<string, string>();
  for (const [idStr, enStr] of pairs) {
    const idNorm = normalizeText(idStr).toLowerCase();
    const enNorm = normalizeText(enStr).toLowerCase();
    if (idNorm && !toEn.has(idNorm)) toEn.set(idNorm, enStr);
    if (enNorm && !toId.has(enNorm)) toId.set(enNorm, idStr);
  }
  return { toEn, toId };
}

function translateFromLookup(
  value: string,
  lang: Language,
  lookup: { toEn: Map<string, string>; toId: Map<string, string> },
): string {
  const norm = normalizeText(value).toLowerCase();
  if (!norm) return value;
  if (lang === 'en') {
    return lookup.toEn.get(norm) ?? value;
  }
  return lookup.toId.get(norm) ?? value;
}

function lookupCachedText(
  raw: string,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): string | undefined {
  if (!raw.trim()) return undefined;
  if (!raw.includes('\n')) {
    if (!shouldAutoTranslate(raw, lang)) return undefined;
    const key = makeTranslationCacheKey(raw, lang);
    return cachedTranslations?.get(key) ?? getCachedTranslation(raw, lang);
  }

  const lines = raw.split('\n');
  let anyHit = false;
  const mapped = lines.map((line) => {
    if (!line.trim() || !shouldAutoTranslate(line, lang)) return line;
    const lKey = makeTranslationCacheKey(line, lang);
    const hit = cachedTranslations?.get(lKey) ?? getCachedTranslation(line, lang);
    if (hit !== undefined) {
      anyHit = true;
      return hit;
    }
    return line;
  });
  return anyHit ? mapped.join('\n') : undefined;
}

const SITE_STRING_KEYS: ReadonlyArray<
  Exclude<
    keyof SiteProfile,
    'kpis' | 'marqueeItems' | 'avatarUrl' | 'cvUrl' | 'publicEmail' | 'phoneDisplay' | 'linkedinUrl' | 'portfolioUrl'
  >
> = [
  'brandName',
  'fullName',
  'roleTitle',
  'headline',
  'summary',
  'location',
  'heroOrgLabel',
  'heroFocusValue',
  'heroEducationValue',
  'heroCertValue',
  'heroStackValue',
  'heroBadgeValue',
  'heroStatementEyebrow',
  'heroStatementText',
  'heroStatementCaption',
  'portfolioHeading',
  'portfolioSubtitle',
  'skillsSubtitle',
  'languagesText',
  'contactHeading',
  'contactDescription',
];

const SITE_TRANSLATABLE_KEYS: ReadonlySet<(typeof SITE_STRING_KEYS)[number]> = new Set([
  'roleTitle',
  'headline',
  'summary',
  'location',
  'heroOrgLabel',
  'heroFocusValue',
  'heroEducationValue',
  'heroCertValue',
  'heroStackValue',
  'heroBadgeValue',
  'heroStatementEyebrow',
  'heroStatementText',
  'heroStatementCaption',
  'portfolioHeading',
  'portfolioSubtitle',
  'skillsSubtitle',
  'languagesText',
  'contactHeading',
  'contactDescription',
]);

const SITE_FIELD_LOOKUP = (() => {
  const pairs: Array<readonly [string, string]> = [];
  for (const key of SITE_STRING_KEYS) {
    pairs.push([String(DEFAULT_SITE_PROFILE[key]), String(DEFAULT_SITE_PROFILE_EN[key])]);
  }
  pairs.push(
    [
      'Lulusan Teknik Industri dengan pengalaman hampir 4 tahun di bidang riset operasi dan analitik data, berfokus pada optimasi proses, analisis operasional, dan pengambilan keputusan berbasis data. Terampil menggunakan SQL, Power BI, dan Python untuk analitik dan pelaporan, dengan kerja sama tim dan pemecahan masalah yang kuat.',
      DEFAULT_SITE_PROFILE_EN.summary,
    ],
    [
      'Lulusan Teknik Industri dengan hampir 4 tahun pengalaman di bidang riset operasi dan analitik data, berfokus pada optimasi proses, analisis operasional, dan pengambilan keputusan berbasis data. Menguasai SQL, Power BI, dan Python untuk analitik dan pelaporan.',
      DEFAULT_SITE_PROFILE_EN.summary,
    ],
    ['Indonesia (Native) · Inggris (Menengah, TOEP 510)', DEFAULT_SITE_PROFILE_EN.languagesText],
    ['Riset Operasi & Analitik Data', 'Operations Research & Data Analytics'],
    [
      'S1 Teknik Industri – Universitas Muhammadiyah Surakarta',
      "Bachelor's Degree in Industrial Engineering – Universitas Muhammadiyah Surakarta",
    ],
    ['S1 Teknik Industri', "Bachelor's Degree in Industrial Engineering"],
    ['BNSP POP (Pengawas Operasional Pertama)', 'BNSP POP (Mining Operation Supervisor)'],
    ['BNSP POP (Pengawas Operasional Pertambangan)', 'BNSP Mining Supervisor (POP)'],
  );
  return buildPairLookup(pairs);
})();

const KPI_VALUE_LOOKUP = buildPairLookup([
  ...DEFAULT_SITE_PROFILE.kpis.map((k, idx) => [
    k.value,
    DEFAULT_SITE_PROFILE_EN.kpis[idx]?.value ?? k.value,
  ] as const),
  ['~4 Tahun', '~4 Years'],
  ['2x Finalis', '2x Finalist'],
  ['2× Finalis', '2× Finalist'],
]);

const KPI_LABEL_LOOKUP = buildPairLookup([
  ...DEFAULT_SITE_PROFILE.kpis.map((k, idx) => [
    k.label,
    DEFAULT_SITE_PROFILE_EN.kpis[idx]?.label ?? k.label,
  ] as const),
  [
    'Pengalaman Riset Operasi & Analitik Data',
    'Experience in Operations Research & Data Analytics',
  ],
  [
    'IPK Sarjana Teknik Industri, UMS',
    "Bachelor's GPA in Industrial Engineering, UMS",
  ],
  [
    'Sertifikasi Pengawas Operasional Tambang (Jan 2025)',
    'Mining Operation Supervisor Certification (Jan 2025)',
  ],
  [
    'ANNOVA PAMA KPCS Tingkat Distrik (2024 & 2025)',
    'ANNOVA PAMA KPCS District Level (2024 & 2025)',
  ],
]);

const SECTION_COMMON_LOOKUP = buildPairLookup([
  ['Pengawas Operasional Pertama (POP)', 'First-Line Mining Operation Supervisor (POP)'],
  ['Sertifikasi Pengawas Operasional Pertama (POP)', 'Mining Operation Supervisor Certification (POP)'],
  ['Sertifikasi Pengawas Operasional Pertama', 'Mining Operation Supervisor Certification'],
  ['Pengawas Operasional Pertama', 'First-Line Mining Operation Supervisor'],
  ['Badan Nasional Sertifikasi Profesi (BNSP)', 'BNSP (National Professional Certification Agency)'],
  ['S1 Teknik Industri', "Bachelor's Degree in Industrial Engineering"],
  ['S1 Teknik Industri (Industrial Engineering)', "Bachelor's Degree in Industrial Engineering"],
  ['Tingkat Distrik', 'District Level'],
  ['Tingkat Nasional', 'National Level'],
  ['Tingkat Provinsi', 'Provincial Level'],
  ['Tingkat Perusahaan', 'Company Level'],
  ['Tingkat Site', 'Site Level'],
  ['Sertifikasi', 'Certification'],
  ['Pelatihan', 'Training'],
  ['Aktif', 'Active'],
  ['Profesional', 'Core'],
  ['Mahir', 'Advanced'],
  ['Menengah', 'Intermediate'],
  ['Pemula', 'Beginner'],
  ['Selesai', 'Completed'],
  ['Lulus', 'Graduated'],
  ['Sekarang', 'Present'],
  ['Kompetensi Utama', 'Core Stack'],
  ['Teknik Industri & Operasi', 'Industrial & Process'],
  ['Otomasi & Pengembangan', 'Automation & Web'],
  ['Desain & Komunikasi Visual', 'Visual Communication'],
  ['Pelaporan & Pengolahan Data', 'Reporting & Data Prep'],
  ['Kolaborasi & Kepemimpinan', 'Collaboration & Leadership'],
]);

const MARQUEE_LOOKUP = buildPairLookup(
  DEFAULT_SITE_PROFILE.marqueeItems.map((item, idx) => [
    item,
    DEFAULT_SITE_PROFILE_EN.marqueeItems[idx] ?? item,
  ]),
);

function translatePeriodCommon(period: string, lang: Language): string {
  if (lang === 'id') {
    return period
      .replace(/\bPresent\b/gi, 'Sekarang')
      .replace(/\bNow\b/gi, 'Sekarang')
      .replace(/\bJanuary\b/gi, 'Januari')
      .replace(/\bFebruary\b/gi, 'Februari')
      .replace(/\bMarch\b/gi, 'Maret')
      .replace(/\bMay\b/gi, 'Mei')
      .replace(/\bJuly\b/gi, 'Juli')
      .replace(/\bAug\b/gi, 'Agu')
      .replace(/\bAugust\b/gi, 'Agustus')
      .replace(/\bOctober\b/gi, 'Oktober')
      .replace(/\bDecember\b/gi, 'Desember')
      .replace(/\bActive\b/gi, 'Aktif')
      .replace(/\bYears?\b/gi, 'Tahun')
      .replace(/\bMonths?\b/gi, 'Bulan');
  }
  return period
    .replace(/\bSekarang\b/gi, 'Present')
    .replace(/\bSaat Ini\b/gi, 'Present')
    .replace(/\bJanuari\b/gi, 'January')
    .replace(/\bFebruari\b/gi, 'February')
    .replace(/\bMaret\b/gi, 'March')
    .replace(/\bMei\b/gi, 'May')
    .replace(/\bJuli\b/gi, 'July')
    .replace(/\bAgu\b/gi, 'Aug')
    .replace(/\bAgustus\b/gi, 'August')
    .replace(/\bOktober\b/gi, 'October')
    .replace(/\bDesember\b/gi, 'December')
    .replace(/\bAktif\b/gi, 'Active')
    .replace(/\bTahun\b/gi, 'Years')
    .replace(/\bBulan\b/gi, 'Months');
}

function translateLocationAndUnits(value: string, lang: Language): string {
  if (lang === 'id') {
    return value
      .replace(/\bEast Kutai Regency\b/gi, 'Kutai Timur')
      .replace(/\bEast Kutai\b/gi, 'Kutai Timur')
      .replace(/\bEast Kalimantan\b/gi, 'Kalimantan Timur')
      .replace(/\bCentral Java\b/gi, 'Jawa Tengah')
      .replace(/\bWest Java\b/gi, 'Jawa Barat')
      .replace(/\bEast Java\b/gi, 'Jawa Timur')
      .replace(/\bDistrict Level\b/gi, 'Tingkat Distrik')
      .replace(/\bNational Level\b/gi, 'Tingkat Nasional')
      .replace(/\bGPA\b/g, 'IPK');
  }
  return value
    .replace(/\bKutai Timur\b/gi, 'East Kutai Regency')
    .replace(/\bKalimantan Timur\b/gi, 'East Kalimantan')
    .replace(/\bJawa Tengah\b/gi, 'Central Java')
    .replace(/\bJawa Barat\b/gi, 'West Java')
    .replace(/\bJawa Timur\b/gi, 'East Java')
    .replace(/\bTingkat Distrik\b/gi, 'District Level')
    .replace(/\bTingkat Nasional\b/gi, 'National Level')
    .replace(/\bIPK\b/g, 'GPA');
}

function translateKpiValueDynamic(
  value: string,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): string {
  const exact = translateFromLookup(value, lang, KPI_VALUE_LOOKUP);
  if (exact !== value) return exact;

  const cached = lookupCachedText(value, lang, cachedTranslations);
  if (cached !== undefined) return cached;

  if (lang === 'id') {
    return value
      .replace(/\bYears?\b/gi, 'Tahun')
      .replace(/\bMonths?\b/gi, 'Bulan')
      .replace(/\bFinalists?\b/gi, 'Finalis')
      .replace(/\bWinners?\b/gi, 'Pemenang');
  }
  return value
    .replace(/\bTahun\b/gi, 'Years')
    .replace(/\bBulan\b/gi, 'Months')
    .replace(/\bFinalis\b/gi, 'Finalist')
    .replace(/\bPemenang\b/gi, 'Winner');
}

function translateKpiLabelDynamic(
  label: string,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): string {
  const exact = translateFromLookup(label, lang, KPI_LABEL_LOOKUP);
  if (exact !== label) return exact;

  const cached = lookupCachedText(label, lang, cachedTranslations);
  if (cached !== undefined) return cached;

  if (lang === 'id') {
    return label
      .replace(/\bExperience in\b/gi, 'Pengalaman')
      .replace(/\bBachelor'?s GPA in Industrial Engineering\b/gi, 'IPK Sarjana Teknik Industri')
      .replace(/\bDistrict Level\b/gi, 'Tingkat Distrik')
      .replace(/\bYears?\b/gi, 'Tahun')
      .replace(/\bJanuary\b/gi, 'Januari')
      .replace(/\bFebruary\b/gi, 'Februari')
      .replace(/\bMarch\b/gi, 'Maret')
      .replace(/\bMay\b/gi, 'Mei')
      .replace(/\bJuly\b/gi, 'Juli')
      .replace(/\bAugust\b/gi, 'Agustus')
      .replace(/\bOctober\b/gi, 'Oktober')
      .replace(/\bDecember\b/gi, 'Desember');
  }

  return label
    .replace(/\bPengalaman\b/gi, 'Experience in')
    .replace(/\bIPK Sarjana Teknik Industri\b/gi, "Bachelor's GPA in Industrial Engineering")
    .replace(/\bTingkat Distrik\b/gi, 'District Level')
    .replace(/\bTahun\b/gi, 'Years')
    .replace(/\bJanuari\b/gi, 'January')
    .replace(/\bFebruari\b/gi, 'February')
    .replace(/\bMaret\b/gi, 'March')
    .replace(/\bMei\b/gi, 'May')
    .replace(/\bJuli\b/gi, 'July')
    .replace(/\bAgustus\b/gi, 'August')
    .replace(/\bOktober\b/gi, 'October')
    .replace(/\bDesember\b/gi, 'December');
}

function localizeKpiItem(
  kpi: KpiMetric,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): KpiMetric {
  return {
    value: translateKpiValueDynamic(kpi.value, lang, cachedTranslations),
    label: translateKpiLabelDynamic(kpi.label, lang, cachedTranslations),
  };
}

function localizeSummary(
  summary: string,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): string {
  const exact = translateFromLookup(summary, lang, SITE_FIELD_LOOKUP);
  if (exact !== summary) return exact;

  const cached = lookupCachedText(summary, lang, cachedTranslations);
  if (cached !== undefined) return cached;

  const norm = normalizeText(summary).toLowerCase();
  if (
    lang === 'id' &&
    norm.includes('industrial engineering graduate') &&
    norm.includes('operations research') &&
    norm.includes('data analytics') &&
    norm.includes('executive reporting') &&
    norm.includes('power bi') &&
    norm.includes('python')
  ) {
    return DEFAULT_SITE_PROFILE.summary;
  }
  if (
    lang === 'en' &&
    norm.includes('lulusan teknik industri') &&
    norm.includes('riset operasi') &&
    norm.includes('pelaporan eksekutif') &&
    norm.includes('power bi') &&
    norm.includes('python')
  ) {
    return DEFAULT_SITE_PROFILE_EN.summary;
  }
  return summary;
}

function localizeRightCardDynamic(
  key: (typeof SITE_STRING_KEYS)[number],
  value: string,
  lang: Language,
): string {
  if (key === 'heroFocusValue') {
    if (lang === 'id') {
      return value
        .replace(/\bOperations Research\b/gi, 'Riset Operasi')
        .replace(/\bData Analytics\b/gi, 'Analitik Data');
    }
    return value
      .replace(/\bRiset Operasi\b/gi, 'Operations Research')
      .replace(/\bAnalitik Data\b/gi, 'Data Analytics');
  }

  if (key === 'heroEducationValue') {
    if (lang === 'id') {
      return value
        .replace(/\bBachelor'?s Degree in Industrial Engineering\b/gi, 'S1 Teknik Industri')
        .replace(/\bBachelor'?s in Industrial Eng\.?/gi, 'S1 Teknik Industri')
        .replace(/\bIndustrial Engineering\b/gi, 'Teknik Industri');
    }
    return value
      .replace(/\bS1 Teknik Industri\b/gi, "Bachelor's Degree in Industrial Engineering")
      .replace(/\bTeknik Industri\b/gi, 'Industrial Engineering');
  }

  if (key === 'heroCertValue') {
    if (lang === 'id') {
      return value
        .replace(/\bMining Operation Supervisor Certification\b/gi, 'Sertifikasi Pengawas Operasional Pertama')
        .replace(/\bMining Operation Supervisor\b/gi, 'Pengawas Operasional Pertama')
        .replace(/\bMining Supervisor\b/gi, 'Pengawas Operasional Pertama');
    }
    return value
      .replace(/\bSertifikasi Pengawas Operasional Pertama\b/gi, 'Mining Operation Supervisor Certification')
      .replace(/\bPengawas Operasional Pertama\b/gi, 'Mining Operation Supervisor')
      .replace(/\bPOP Pertambangan\b/gi, 'Mining Supervisor (POP)');
  }

  if (key === 'location') {
    return translateLocationAndUnits(value, lang);
  }

  if (key === 'languagesText') {
    if (lang === 'id') {
      return value
        .replace(/\bIndonesian\b/gi, 'Indonesia')
        .replace(/\bEnglish\b/gi, 'Inggris')
        .replace(/\bIntermediate\b/gi, 'Menengah')
        .replace(/\bFluent\b/gi, 'Lancar')
        .replace(/\bBasic\b/gi, 'Dasar');
    }
    return value
      .replace(/\bIndonesia\b/gi, 'Indonesian')
      .replace(/\bInggris\b/gi, 'English')
      .replace(/\bMenengah\b/gi, 'Intermediate')
      .replace(/\bLancar\b/gi, 'Fluent')
      .replace(/\bDasar\b/gi, 'Basic');
  }

  if (key === 'heroOrgLabel' || key === 'heroBadgeValue') {
    if (lang === 'id') {
      return value.replace(/\bDistrict\b/gi, 'Distrik').replace(/\bYears?\b/gi, 'Tahun');
    }
    return value.replace(/\bDistrik\b/gi, 'District').replace(/\bTahun\b/gi, 'Years');
  }

  return value;
}

export function resolveProfileForLanguage(
  cloudProfile: SiteProfile | null,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): SiteProfile {
  if (!cloudProfile) {
    return lang === 'en' ? DEFAULT_SITE_PROFILE_EN : DEFAULT_SITE_PROFILE;
  }
  if (lang === 'id') {
    return cloudProfile;
  }

  const pickString = (key: (typeof SITE_STRING_KEYS)[number]): string => {
    const raw = cloudProfile[key];
    if (!SITE_TRANSLATABLE_KEYS.has(key)) return raw;

    if (key === 'summary') {
      return localizeSummary(raw, lang, cachedTranslations);
    }

    const translated = translateFromLookup(raw, lang, SITE_FIELD_LOOKUP);
    if (translated !== raw) return translated;

    const sourceDefault =
      lang === 'en' ? String(DEFAULT_SITE_PROFILE[key]) : String(DEFAULT_SITE_PROFILE_EN[key]);
    const targetDefault =
      lang === 'en' ? String(DEFAULT_SITE_PROFILE_EN[key]) : String(DEFAULT_SITE_PROFILE[key]);
    if (normalizeText(raw).toLowerCase() === normalizeText(sourceDefault).toLowerCase()) {
      return targetDefault;
    }

    const commonMatched = translateFromLookup(raw, lang, SECTION_COMMON_LOOKUP);
    if (commonMatched !== raw) return commonMatched;

    const dynamicReplaced = localizeRightCardDynamic(key, raw, lang);
    if (dynamicReplaced !== raw) return dynamicReplaced;

    const cached = lookupCachedText(raw, lang, cachedTranslations);
    if (cached !== undefined) return cached;

    return raw;
  };

  return {
    brandName: pickString('brandName'),
    fullName: pickString('fullName'),
    roleTitle: pickString('roleTitle'),
    headline: pickString('headline'),
    summary: pickString('summary'),
    location: pickString('location'),
    publicEmail: cloudProfile.publicEmail,
    phoneDisplay: cloudProfile.phoneDisplay,
    linkedinUrl: cloudProfile.linkedinUrl,
    portfolioUrl: cloudProfile.portfolioUrl ?? DEFAULT_SITE_PROFILE.portfolioUrl,
    avatarUrl: cloudProfile.avatarUrl,
    cvUrl: cloudProfile.cvUrl,
    heroOrgLabel: pickString('heroOrgLabel'),
    heroFocusValue: pickString('heroFocusValue'),
    heroEducationValue: pickString('heroEducationValue'),
    heroCertValue: pickString('heroCertValue'),
    heroStackValue: pickString('heroStackValue'),
    heroBadgeValue: pickString('heroBadgeValue'),
    heroStatementEyebrow: pickString('heroStatementEyebrow'),
    heroStatementText: pickString('heroStatementText'),
    heroStatementCaption: pickString('heroStatementCaption'),
    kpis: cloudProfile.kpis.map((kpi) => localizeKpiItem(kpi, lang, cachedTranslations)),
    marqueeItems: cloudProfile.marqueeItems.map((item) => {
      const exact = translateFromLookup(item, lang, MARQUEE_LOOKUP);
      if (exact !== item) return exact;
      return lookupCachedText(item, lang, cachedTranslations) ?? item;
    }),
    portfolioHeading: pickString('portfolioHeading'),
    portfolioSubtitle: pickString('portfolioSubtitle'),
    skillsSubtitle: pickString('skillsSubtitle'),
    languagesText: pickString('languagesText'),
    contactHeading: pickString('contactHeading'),
    contactDescription: pickString('contactDescription'),
  };
}

function matchAndTranslateField(
  value: string,
  idDefaultVal: string,
  enDefaultVal: string,
  lang: Language,
): string {
  const normVal = normalizeText(value).toLowerCase();
  const sourceVal = lang === 'en' ? idDefaultVal : enDefaultVal;
  const targetVal = lang === 'en' ? enDefaultVal : idDefaultVal;
  if (normVal === normalizeText(sourceVal).toLowerCase()) {
    return targetVal;
  }
  return value;
}

function resolveArbitraryField(
  raw: string,
  idDefaultVal: string | undefined,
  enDefaultVal: string | undefined,
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
  fallbackRule?: (v: string, l: Language) => string,
): string {
  if (!raw.trim()) return raw;

  if (idDefaultVal !== undefined && enDefaultVal !== undefined) {
    const matchedDefault = matchAndTranslateField(raw, idDefaultVal, enDefaultVal, lang);
    if (matchedDefault !== raw) return matchedDefault;
  }

  const commonExact = translateFromLookup(raw, lang, SECTION_COMMON_LOOKUP);
  if (commonExact !== raw) return commonExact;

  const cached = lookupCachedText(raw, lang, cachedTranslations);
  if (cached !== undefined) return cached;

  if (fallbackRule) {
    return fallbackRule(raw, lang);
  }
  return raw;
}

export function resolvePortfolioItemsForLanguage(
  cloudItems: PortfolioItem[],
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): PortfolioItem[] {
  if (cloudItems.length === 0) {
    return lang === 'en' ? DEFAULT_PORTFOLIO_ITEMS_EN : DEFAULT_PORTFOLIO_ITEMS;
  }
  if (lang === 'id') {
    return cloudItems;
  }

  const idById = new Map(DEFAULT_PORTFOLIO_ITEMS.map((item) => [item.id, item]));
  const enById = new Map(DEFAULT_PORTFOLIO_ITEMS_EN.map((item) => [item.id, item]));
  const pairByTitle = new Map<string, { idItem: PortfolioItem; enItem: PortfolioItem }>();

  DEFAULT_PORTFOLIO_ITEMS.forEach((idItem, idx) => {
    const enItem = DEFAULT_PORTFOLIO_ITEMS_EN[idx];
    if (!enItem) return;
    pairByTitle.set(normalizeText(idItem.title).toLowerCase(), { idItem, enItem });
    pairByTitle.set(normalizeText(enItem.title).toLowerCase(), { idItem, enItem });
  });

  return cloudItems.map((item) => {
    let idDefault = idById.get(item.id);
    let enDefault = enById.get(item.id);

    if (!idDefault || !enDefault) {
      const matched = pairByTitle.get(normalizeText(item.title).toLowerCase());
      if (matched) {
        idDefault = matched.idItem;
        enDefault = matched.enItem;
      }
    }

    return {
      ...item,
      title: resolveArbitraryField(
        item.title,
        idDefault?.title,
        enDefault?.title,
        lang,
        cachedTranslations,
      ),
      period: resolveArbitraryField(
        item.period,
        idDefault?.period,
        enDefault?.period,
        lang,
        cachedTranslations,
        translatePeriodCommon,
      ),
      organization: resolveArbitraryField(
        item.organization,
        idDefault?.organization,
        enDefault?.organization,
        lang,
        cachedTranslations,
        translateLocationAndUnits,
      ),
      summary: resolveArbitraryField(
        item.summary,
        idDefault?.summary,
        enDefault?.summary,
        lang,
        cachedTranslations,
      ),
      description: resolveArbitraryField(
        item.description,
        idDefault?.description,
        enDefault?.description,
        lang,
        cachedTranslations,
      ),
      impactMetric: resolveArbitraryField(
        item.impactMetric,
        idDefault?.impactMetric,
        enDefault?.impactMetric,
        lang,
        cachedTranslations,
        translateLocationAndUnits,
      ),
    };
  });
}

export function resolveSectionsForLanguage(
  cloudSections: ProfileSection[],
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): ProfileSection[] {
  if (cloudSections.length === 0) {
    return lang === 'en' ? DEFAULT_PROFILE_SECTIONS_EN : DEFAULT_PROFILE_SECTIONS;
  }
  if (lang === 'id') {
    return cloudSections;
  }

  const idById = new Map(DEFAULT_PROFILE_SECTIONS.map((sec) => [sec.id, sec]));
  const enById = new Map(DEFAULT_PROFILE_SECTIONS_EN.map((sec) => [sec.id, sec]));
  const pairByTitle = new Map<string, { idSec: ProfileSection; enSec: ProfileSection }>();

  DEFAULT_PROFILE_SECTIONS.forEach((idSec, idx) => {
    const enSec = DEFAULT_PROFILE_SECTIONS_EN[idx];
    if (!enSec) return;
    pairByTitle.set(`${idSec.sectionType}:${normalizeText(idSec.title).toLowerCase()}`, {
      idSec,
      enSec,
    });
    pairByTitle.set(`${enSec.sectionType}:${normalizeText(enSec.title).toLowerCase()}`, {
      idSec,
      enSec,
    });
  });

  return cloudSections.map((sec) => {
    let idDefault = idById.get(sec.id);
    let enDefault = enById.get(sec.id);

    if (!idDefault || !enDefault) {
      const matched = pairByTitle.get(
        `${sec.sectionType}:${normalizeText(sec.title).toLowerCase()}`,
      );
      if (matched) {
        idDefault = matched.idSec;
        enDefault = matched.enSec;
      }
    }

    return {
      ...sec,
      title: resolveArbitraryField(
        sec.title,
        idDefault?.title,
        enDefault?.title,
        lang,
        cachedTranslations,
      ),
      subtitle: resolveArbitraryField(
        sec.subtitle,
        idDefault?.subtitle,
        enDefault?.subtitle,
        lang,
        cachedTranslations,
      ),
      period: resolveArbitraryField(
        sec.period,
        idDefault?.period,
        enDefault?.period,
        lang,
        cachedTranslations,
        translatePeriodCommon,
      ),
      location: resolveArbitraryField(
        sec.location,
        idDefault?.location,
        enDefault?.location,
        lang,
        cachedTranslations,
        translateLocationAndUnits,
      ),
      details: resolveArbitraryField(
        sec.details,
        idDefault?.details,
        enDefault?.details,
        lang,
        cachedTranslations,
        translateLocationAndUnits,
      ),
    };
  });
}

/**
 * Inspects resolved content and returns raw untranslated strings that should be
 * queued for automatic client-side translation.
 */
export function collectPendingTranslationTexts(
  cloudProfile: SiteProfile | null,
  cloudItems: PortfolioItem[],
  cloudSections: ProfileSection[],
  lang: Language,
  cachedTranslations?: ReadonlyMap<string, string>,
): string[] {
  if (lang === 'id') return [];
  const pending = new Set<string>();

  const consider = (raw: string, resolved: string) => {
    if (!raw.trim()) return;
    if (lookupCachedText(raw, lang, cachedTranslations) !== undefined) return;
    const resolvedStillNeedsAuto = shouldAutoTranslate(resolved, lang);
    if (normalizeText(resolved) !== normalizeText(raw) && !resolvedStillNeedsAuto) return;
    if (shouldAutoTranslate(raw, lang)) {
      pending.add(raw);
    }
  };

  if (cloudProfile) {
    const resolvedProf = resolveProfileForLanguage(cloudProfile, lang, cachedTranslations);
    for (const key of SITE_TRANSLATABLE_KEYS) {
      consider(cloudProfile[key], resolvedProf[key]);
    }
    cloudProfile.kpis.forEach((kpi, idx) => {
      const rKpi = resolvedProf.kpis[idx];
      if (!rKpi) return;
      consider(kpi.value, rKpi.value);
      consider(kpi.label, rKpi.label);
    });
    cloudProfile.marqueeItems.forEach((item, idx) => {
      const rItem = resolvedProf.marqueeItems[idx];
      if (rItem !== undefined) {
        consider(item, rItem);
      }
    });
  }

  if (cloudItems.length > 0) {
    const resolvedItems = resolvePortfolioItemsForLanguage(cloudItems, lang, cachedTranslations);
    cloudItems.forEach((item, idx) => {
      const rItem = resolvedItems[idx];
      if (!rItem) return;
      consider(item.title, rItem.title);
      consider(item.period, rItem.period);
      consider(item.organization, rItem.organization);
      consider(item.summary, rItem.summary);
      consider(item.description, rItem.description);
      consider(item.impactMetric, rItem.impactMetric);
    });
  }

  if (cloudSections.length > 0) {
    const resolvedSecs = resolveSectionsForLanguage(cloudSections, lang, cachedTranslations);
    cloudSections.forEach((sec, idx) => {
      const rSec = resolvedSecs[idx];
      if (!rSec) return;
      consider(sec.title, rSec.title);
      consider(sec.subtitle, rSec.subtitle);
      consider(sec.period, rSec.period);
      consider(sec.location, rSec.location);
      consider(sec.details, rSec.details);
    });
  }

  return Array.from(pending);
}
