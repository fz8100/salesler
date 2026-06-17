'use client';

import { useRouter } from 'next/navigation';
import ResponsiveDialog from './ResponsiveDialog';
import Button from './Button';
import { FEATURE_INFO } from '@/lib/pricing';
import type { Tier } from '@/lib/pricing';
import Typography from '@/components/Typography';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  feature?: string;
  title?: string;
  description?: string;
  currentTier?: Tier;
}

/**
 * GAP-18: Reusable upgrade modal with feature preview, pricing CTA, and trial button.
 */
export default function UpgradeModal({
  open,
  onClose,
  feature,
  title,
  description,
  currentTier = 'free',
}: UpgradeModalProps) {
  const router = useRouter();
  const info = feature ? FEATURE_INFO[feature] : null;

  const displayTitle = title ?? info?.title ?? 'Upgrade Required';
  const displayDescription =
    description ?? info?.description ?? 'This feature requires a paid plan.';
  const requiredTier = info?.requiredTier ?? 'solo';
  const tierLabel = requiredTier === 'team' ? 'Team' : 'Solo';

  return (
    <ResponsiveDialog open={open} onClose={onClose} ariaLabel="Upgrade required">
      <div className="p-6">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
          <svg className="h-6 w-6 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
          </svg>
        </div>

        <Typography variant="h3" className="text-slate-900">{displayTitle}</Typography>
        <Typography variant="bodySm" className="mt-2 text-slate-600">{displayDescription}</Typography>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <Typography variant="bodySm" className="font-medium text-slate-700">
            Available on {tierLabel} plan
            {requiredTier === 'solo' ? ' — $49/month' : ' — $49/seat/month'}
          </Typography>
          <Typography variant="bodyXs" className="mt-1 text-slate-500">
            Save 20% with annual billing
          </Typography>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          {currentTier === 'free' && (
            <Button
              onClick={() => {
                onClose();
                router.push('/settings/billing?trial=true');
              }}
              variant="outline"
              className="w-full"
            >
              Try 14 days free
            </Button>
          )}
          <Button
            onClick={() => {
              onClose();
              router.push('/settings/billing');
            }}
            className="w-full"
          >
            {currentTier === 'free' ? `Upgrade to ${tierLabel}` : 'View Plans'}
          </Button>
          <button
            onClick={onClose}
            className="text-sm text-slate-500 hover:text-slate-700"
          >
            Maybe later
          </button>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
