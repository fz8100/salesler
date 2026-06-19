'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import { useAppSelector } from '@/store/hooks';
import { X, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import Link from 'next/link';

const STORAGE_KEY = 'welcomeBannerDismissed';

export default function WelcomeBanner() {
  const t = useTranslations();
  const user = useAppSelector((s) => s.auth.user);
  const [dismissed, setDismissed] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'true') {
      setDismissed(true);
    } else {
      setDismissed(false);
    }
  }, []);

  if (dismissed || !user) return null;

  // Show for users still in onboarding (step < 3)
  if (user.onboardingStep >= 3) return null;

  const handleDismiss = () => {
    setExiting(true);
    setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, 'true');
      setDismissed(true);
    }, 300);
  };

  const firstName = user.name?.split(' ')[0] ?? '';

  return (
    <div
      className={cn(
        'relative mb-6 rounded-2xl shadow-lg transition-all duration-300',
        exiting && 'translate-y-[-8px] opacity-0',
      )}
    >
      {/* Background layer: gradient + decorative blobs clipped to rounded corners */}
      <div
        className="absolute inset-0 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-emerald-900 to-teal-900"
        aria-hidden="true"
      >
        <div className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-6 right-20 h-24 w-24 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-10 -right-4 h-32 w-32 rounded-full bg-white/[0.07]" />
      </div>

      <button
        onClick={handleDismiss}
        className="absolute right-3 top-3 z-10 rounded-lg p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        aria-label={t('common.dismiss')}
      >
        <X className="h-4 w-4" />
      </button>

      {/* Content layer (not clipped) */}
      <div className="relative z-10 p-6 sm:p-8">
        <Typography variant="h2" className="text-xl font-bold text-white sm:text-2xl">
          {t('dashboard.welcomeBanner.welcome', { name: firstName ? `, ${firstName}` : '' })}
        </Typography>
        <Typography variant="bodySm" className="mt-1 max-w-md text-white/80">
          {t('dashboard.welcomeBanner.description')}
        </Typography>
        <Link
          href="/pipeline"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-primary-400 hover:shadow-md"
        >
          {t('dashboard.welcomeBanner.getStarted')}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
