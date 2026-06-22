'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useResendVerificationMutation } from '@/store/api/authApi';
import Typography from '@/components/Typography';

function VerificationBanner() {
  const t = useTranslations('common');
  const [resend, { isLoading, isSuccess }] = useResendVerificationMutation();
  const email = useAppSelector((s) => s.auth.user?.email);

  return (
    <div className="flex items-center justify-between gap-3 border-b border-warning/20 bg-warning/5 px-4 py-2 md:px-6">
      <div className="flex items-center gap-2 text-sm text-warning">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <Typography variant="bodySm">{t('verifyBanner')}</Typography>
      </div>
      {email && (
        <button
          type="button"
          disabled={isLoading || isSuccess}
          onClick={() => void resend({ email })}
          className="shrink-0 rounded-full bg-warning/10 px-3 py-1 text-xs font-medium text-warning transition-colors hover:bg-warning/20 disabled:opacity-50"
        >
          {isSuccess ? t('sent') : isLoading ? t('sending') : t('resendEmail')}
        </button>
      )}
    </div>
  );
}

interface AppBannersProps {
  showVerification: boolean;
}

export default function AppBanners({ showVerification }: AppBannersProps) {
  return (
    <>
      {showVerification && <VerificationBanner />}
    </>
  );
}
