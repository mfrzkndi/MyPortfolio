/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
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
  fetchPublicPortfolio,
  fetchPublicSections,
  fetchSiteProfile,
} from './services/portfolioService';
import type { PortfolioItem, ProfileSection, SiteProfile } from './types/portfolio';

type AppRoute = 'public' | 'admin';

function getRouteFromHash(): AppRoute {
  return window.location.hash.startsWith('#/admin') ? 'admin' : 'public';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(getRouteFromHash);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [profile, setProfile] = useState<SiteProfile>(DEFAULT_SITE_PROFILE);
  const [items, setItems] = useState<PortfolioItem[]>(DEFAULT_PORTFOLIO_ITEMS);
  const [sections, setSections] = useState<ProfileSection[]>(DEFAULT_PROFILE_SECTIONS);
  const [loadingPublic, setLoadingPublic] = useState(true);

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
      const [cloudProfile, cloudItems, cloudSections] = await Promise.all([
        fetchSiteProfile().catch(() => null),
        fetchPublicPortfolio().catch(() => [] as PortfolioItem[]),
        fetchPublicSections().catch(() => [] as ProfileSection[]),
      ]);

      if (cloudProfile) {
        setProfile(cloudProfile);
      } else {
        setProfile(DEFAULT_SITE_PROFILE);
      }

      if (cloudItems.length > 0) {
        setItems(cloudItems);
      } else {
        setItems(DEFAULT_PORTFOLIO_ITEMS);
      }

      if (cloudSections.length > 0) {
        setSections(cloudSections);
      } else {
        setSections(DEFAULT_PROFILE_SECTIONS);
      }
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicContent();
  }, [loadPublicContent]);

  const navigateTo = (target: AppRoute) => {
    window.location.hash = target === 'admin' ? '#/admin' : '#/';
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <ErrorBoundary>
      {route === 'admin' ? (
        <AdminDashboard
          user={user}
          authReady={authReady}
          isAdmin={isAdmin}
          onBackPublic={() => navigateTo('public')}
          onDataChanged={loadPublicContent}
        />
      ) : (
        <PortfolioView
          profile={profile}
          items={items}
          sections={sections}
          isLoading={loadingPublic}
          onNavigateAdmin={() => navigateTo('admin')}
        />
      )}
    </ErrorBoundary>
  );
}
