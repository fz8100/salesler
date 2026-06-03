'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hydrateAuth, clearLogoutRedirect } from '@/store/slices/authSlice';

export default function AppInitializer({ children }: { children: React.ReactNode }) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const pendingLogoutRedirect = useAppSelector((s) => s.auth.pendingLogoutRedirect);

  useEffect(() => {
    dispatch(hydrateAuth());
  }, [dispatch]);

  useEffect(() => {
    if (pendingLogoutRedirect) {
      dispatch(clearLogoutRedirect());
      router.replace('/login');
    }
  }, [pendingLogoutRedirect, dispatch, router]);

  return <>{children}</>;
}
