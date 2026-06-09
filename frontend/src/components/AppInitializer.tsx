'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hydrateAuth, clearLogoutRedirect } from '@/store/slices/authSlice';
import { getAccessToken, refreshAccessToken } from '@/lib/authClient';
import { USER_STORAGE_KEY } from '@/lib/constants';

export default function AppInitializer({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pendingLogoutRedirect = useAppSelector((s) => s.auth.pendingLogoutRedirect);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      dispatch(hydrateAuth());

      // If access token is expired/missing but user data exists in localStorage,
      // proactively call /auth/refresh to restore the session before rendering.
      // This handles the case where the token expired while the tab was closed
      // or during a backend restart.
      const hasUser = !!localStorage.getItem(USER_STORAGE_KEY);
      const hasValidToken = !!getAccessToken();

      if (hasUser && !hasValidToken) {
        const newToken = await refreshAccessToken();
        if (!cancelled && newToken) {
          // Re-hydrate so Redux picks up the fresh token from localStorage
          dispatch(hydrateAuth());
        }
      }

      if (!cancelled) setReady(true);
    }

    init();
    return () => { cancelled = true; };
  }, [dispatch]);

  useEffect(() => {
    if (pendingLogoutRedirect) {
      dispatch(clearLogoutRedirect());
      router.replace('/login');
    }
  }, [pendingLogoutRedirect, dispatch, router]);

  if (!ready) return null;

  return <>{children}</>;
}
