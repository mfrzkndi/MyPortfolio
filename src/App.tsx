/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortfolioView } from './components/PortfolioView';
import { auth, checkIsAdmin } from './firebase';
import {
  clearTranslationCache,
  getTranslationCacheSnapshot,
  translateDynamicText,
} from './i18n/autoTranslate';
import {
  collectPendingTranslationTexts,
  resolvePortfolioItemsForLanguage,
  resolveProfileForLanguage,
  resolveSectionsForLanguage,
} from './i18n/localizeContent';
import type { Language, ThemeMode } from './i18n/translations';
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
  } catch {
    // Ignore storage read errors in restricted browsers
  }
  return 'dark';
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
  const [translationRevision, setTranslationRevision] = useState(0);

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

  const handleClearTranslationCache = useCallback(() => {
    clearTranslationCache();
    setTranslationRevision((prev) => prev + 1);
  }, []);

  const handleDataChanged = useCallback(async () => {
    clearTranslationCache();
    setTranslationRevision((prev) => prev + 1);
    await loadPublicContent();
  }, [loadPublicContent]);

  const translationCache = useMemo(
    () => getTranslationCacheSnapshot(),
    [translationRevision],
  );

  useEffect(() => {
    if (loadingPublic) return;

    const pending = collectPendingTranslationTexts(
      cloudProfile,
      cloudItems,
      cloudSections,
      lang,
      translationCache,
    );
    if (pending.length === 0) return;

    let cancelled = false;
    Promise.all(
      pending.map((text) => translateDynamicText(text, lang)),
    ).then((results) => {
      if (cancelled) return;
      if (results.some(Boolean)) {
        setTranslationRevision((prev) => prev + 1);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [cloudProfile, cloudItems, cloudSections, lang, loadingPublic, translationCache]);

  const localizedProfile = useMemo(
    () => resolveProfileForLanguage(cloudProfile, lang, translationCache),
    [cloudProfile, lang, translationCache],
  );

  const localizedItems = useMemo(
    () => resolvePortfolioItemsForLanguage(cloudItems, lang, translationCache),
    [cloudItems, lang, translationCache],
  );

  const localizedSections = useMemo(
    () => resolveSectionsForLanguage(cloudSections, lang, translationCache),
    [cloudSections, lang, translationCache],
  );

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
          onDataChanged={handleDataChanged}
          onClearTranslationCache={handleClearTranslationCache}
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
