'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';

export default function AuthRedirectGuard() {
  const router = useRouter();
  const isHydrated = useAppSelector((s) => s.auth.isHydrated);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const user = useAppSelector((s) => s.auth.user);

  useEffect(() => {
    if (!isHydrated || !isAuthenticated || !user) return;
    if (user.isSuperAdmin) {
      router.replace('/admin');
    } else if (user.onboardingStep < 6) {
      router.replace('/onboarding');
    } else {
      router.replace('/dashboard');
    }
  }, [isHydrated, isAuthenticated, user, router]);

  return null;
}
