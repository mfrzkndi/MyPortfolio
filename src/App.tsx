/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortfolioView } from './components/PortfolioView';
import {
  DEFAULT_PORTFOLIO_ITEMS,
  DEFAULT_PROFILE_SECTIONS,
  DEFAULT_SITE_PROFILE,
} from './data/defaultPortfolio';
import { auth, checkIsAdmin } from './firebase';
import {
  DEFAULT_PORTFOLIO_ITEMS_EN,
  DEFAULT_PROFILE_SECTIONS_EN,
  DEFAULT_SITE_PROFILE_EN,
  type Language,
  type ThemeMode,
} from './i18n/translations';
import {
  fetchPublicPortfolio,
  fetchPublicSections,
  fetchSiteProfile,
} from './services/portfolioService';
import type { PortfolioItem, ProfileSection, SiteProfile } from './types/portfolio';

type AppRoute = 'public' | 'admin';

const THEME_STORAGE_KEY = 'portfolio_theme';
const LANG_STORAGE_KEY = 'portfolio_lang';

function getRouteFromHash(): AppRoute {
  return window.location.hash.startsWith('#/admin') ? 'admin' : 'public';
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage read errors in restricted browsers
  }
  return 'light';
}

function getInitialLang(): Language {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'id' || saved === 'en') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'id';
}

function resolveProfileForLanguage(
  cloudProfile: SiteProfile | null,
  lang: Language,
): SiteProfile {
  if (!cloudProfile) {
    return lang === 'en' ? DEFAULT_SITE_PROFILE_EN : DEFAULT_SITE_PROFILE;
  }
  if (lang === 'id') {
    return cloudProfile;
  }

  // In English mode, translate any field that still holds the Indonesian default verbatim
  // while preserving custom edits (e.g., avatarUrl, custom headlines, custom KPIs).
  const pick = <K extends keyof SiteProfile>(key: K): SiteProfile[K] => {
    const cloudVal = cloudProfile[key];
    const idVal = DEFAULT_SITE_PROFILE[key];
    const enVal = DEFAULT_SITE_PROFILE_EN[key];
    if (typeof cloudVal === 'string' && typeof idVal === 'string') {
      return (cloudVal.trim() === idVal.trim() ? enVal : cloudVal) as SiteProfile[K];
    }
    if (JSON.stringify(cloudVal) === JSON.stringify(idVal)) {
      return enVal;
    }
    return cloudVal;
  };

  return {
    brandName: pick('brandName'),
    fullName: pick('fullName'),
    roleTitle: pick('roleTitle'),
    headline: pick('headline'),
    summary: pick('summary'),
    location: pick('location'),
    publicEmail: pick('publicEmail'),
    phoneDisplay: pick('phoneDisplay'),
    linkedinUrl: pick('linkedinUrl'),
    avatarUrl: cloudProfile.avatarUrl,
    cvUrl: cloudProfile.cvUrl,
    heroOrgLabel: pick('heroOrgLabel'),
    heroFocusValue: pick('heroFocusValue'),
    heroEducationValue: pick('heroEducationValue'),
    heroCertValue: pick('heroCertValue'),
    heroStackValue: pick('heroStackValue'),
    heroBadgeValue: pick('heroBadgeValue'),
    kpis: pick('kpis'),
    marqueeItems: pick('marqueeItems'),
    portfolioHeading: pick('portfolioHeading'),
    portfolioSubtitle: pick('portfolioSubtitle'),
    skillsSubtitle: pick('skillsSubtitle'),
    languagesText: pick('languagesText'),
    contactHeading: pick('contactHeading'),
    contactDescription: pick('contactDescription'),
  };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getRouteFromHash);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [lang, setLang] = useState<Language>(getInitialLang);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [cloudProfile, setCloudProfile] = useState<SiteProfile | null>(null);
  const [cloudItems, setCloudItems] = useState<PortfolioItem[]>([]);
  const [cloudSections, setCloudSections] = useState<ProfileSection[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
  }, [lang]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(getRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const adminOk = await checkIsAdmin(nextUser);
        setIsAdmin(adminOk);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadPublicContent = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const [prof, fetchedItems, fetchedSections] = await Promise.all([
        fetchSiteProfile().catch(() => null),
        fetchPublicPortfolio().catch(() => [] as PortfolioItem[]),
        fetchPublicSections().catch(() => [] as ProfileSection[]),
      ]);

      setCloudProfile(prof);
      setCloudItems(fetchedItems);
      setCloudSections(fetchedSections);
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicContent();
  }, [loadPublicContent]);

  const localizedProfile = useMemo(
    () => resolveProfileForLanguage(cloudProfile, lang),
    [cloudProfile, lang],
  );

  const localizedItems = useMemo(() => {
    if (cloudItems.length === 0) {
      return lang === 'en' ? DEFAULT_PORTFOLIO_ITEMS_EN : DEFAULT_PORTFOLIO_ITEMS;
    }
    if (lang === 'id') return cloudItems;

    const idMap = new Map(DEFAULT_PORTFOLIO_ITEMS.map((item) => [item.id, item]));
    const enMap = new Map(DEFAULT_PORTFOLIO_ITEMS_EN.map((item) => [item.id, item]));

    return cloudItems.map((item) => {
      const idDefault = idMap.get(item.id);
      const enDefault = enMap.get(item.id);
      if (!idDefault || !enDefault) return item;
      return {
        ...item,
        title: item.title === idDefault.title ? enDefault.title : item.title,
        period: item.period === idDefault.period ? enDefault.period : item.period,
        summary: item.summary === idDefault.summary ? enDefault.summary : item.summary,
        description:
          item.description === idDefault.description ? enDefault.description : item.description,
        impactMetric:
          item.impactMetric === idDefault.impactMetric ? enDefault.impactMetric : item.impactMetric,
      };
    });
  }, [cloudItems, lang]);

  const localizedSections = useMemo(() => {
    if (cloudSections.length === 0) {
      return lang === 'en' ? DEFAULT_PROFILE_SECTIONS_EN : DEFAULT_PROFILE_SECTIONS;
    }
    if (lang === 'id') return cloudSections;

    const idMap = new Map(DEFAULT_PROFILE_SECTIONS.map((sec) => [sec.id, sec]));
    const enMap = new Map(DEFAULT_PROFILE_SECTIONS_EN.map((sec) => [sec.id, sec]));

    return cloudSections.map((sec) => {
      const idDefault = idMap.get(sec.id);
      const enDefault = enMap.get(sec.id);
      if (!idDefault || !enDefault) return sec;
      return {
        ...sec,
        title: sec.title === idDefault.title ? enDefault.title : sec.title,
        subtitle: sec.subtitle === idDefault.subtitle ? enDefault.subtitle : sec.subtitle,
        period: sec.period === idDefault.period ? enDefault.period : sec.period,
        location: sec.location === idDefault.location ? enDefault.location : sec.location,
        details: sec.details === idDefault.details ? enDefault.details : sec.details,
      };
    });
  }, [cloudSections, lang]);

  const navigateTo = (target: AppRoute) => {
    window.location.hash = target === 'admin' ? '#/admin' : '#/';
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <ErrorBoundary>
      {route === 'admin' ? (
        <AdminDashboard
          user={user}
          authReady={authReady}
          isAdmin={isAdmin}
          lang={lang}
          onChangeLang={setLang}
          theme={theme}
          onToggleTheme={toggleTheme}
          onBackPublic={() => navigateTo('public')}
          onDataChanged={loadPublicContent}
        />
      ) : (
        <PortfolioView
          profile={localizedProfile}
          items={localizedItems}
          sections={localizedSections}
          isLoading={loadingPublic}
          lang={lang}
          onChangeLang={setLang}
          theme={theme}
          onToggleTheme={toggleTheme}
          onNavigateAdmin={() => navigateTo('admin')}
        />
      )}
    </ErrorBoundary>
  );
}
