'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle, X, AlertCircle } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';
import { useCreateCheckoutMutation, useDowngradeSubscriptionMutation } from '@/store/api/settingsApi';

interface PlanComparisonProps {
  currentTier: string;
  isOwner: boolean;
}

const TIERS = ['free', 'solo', 'team'] as const;

const FEATURES: { key: string; free: string; solo: string; team: string }[] = [
  { key: 'deals', free: '100', solo: 'unlimited', team: 'unlimited' },
  { key: 'contacts', free: '1,000', solo: 'unlimited', team: 'unlimited' },
  { key: 'emailAccounts', free: '1', solo: '3', team: '5/seat' },
  { key: 'aiProposals', free: 'notIncluded', solo: '25/mo', team: '100/seat/mo' },
  { key: 'voiceMemos', free: 'notIncluded', solo: '50/mo', team: '200/seat/mo' },
  { key: 'followUpDrafts', free: 'notIncluded', solo: 'unlimited', team: 'unlimited' },
  { key: 'brandVoice', free: 'notIncluded', solo: 'included', team: 'included' },
  { key: 'dailyBrief', free: 'notIncluded', solo: 'included', team: 'included' },
  { key: 'calendar', free: '1', solo: '2', team: '3/seat' },
  { key: 'slack', free: '1 channel', solo: '5 channels', team: 'unlimited' },
  { key: 'pipelines', free: '1', solo: '3', team: 'unlimited' },
  { key: 'seats', free: '1', solo: '1', team: '2+ (per seat)' },
  { key: 'apiAccess', free: 'notIncluded', solo: 'notIncluded', team: 'included' },
  { key: 'auditLog', free: 'notIncluded', solo: 'notIncluded', team: 'included' },
];

export default function PlanComparison({ currentTier, isOwner }: PlanComparisonProps) {
  const t = useTranslations('settings.billing.plans');
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [upgrading, setUpgrading] = useState<string | null>(null);
  // G9: Downgrade confirmation state
  const [downgrading, setDowngrading] = useState<string | null>(null);
  const [downgradeError, setDowngradeError] = useState('');

  const [createCheckout] = useCreateCheckoutMutation();
  const [downgradeSubscription] = useDowngradeSubscriptionMutation();

  const handleUpgrade = async (tier: string) => {
    if (!isOwner || tier === 'free' || tier === currentTier) return;
    setUpgrading(tier);
    try {
      // Team tier requires minimum 2 seats for checkout
      const body: { tier: string; billingCycle: string; seatCount?: number } = { tier, billingCycle: cycle };
      if (tier === 'team') body.seatCount = 2;
      const res = await createCheckout(body).unwrap();
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      }
    } catch {
      // Silent - RTK will handle error state
    } finally {
      setUpgrading(null);
    }
  };

  // G9: Confirm and execute downgrade
  const handleDowngrade = async (tier: string) => {
    if (!isOwner) return;
    setDowngradeError('');
    setDowngrading(tier);
    try {
      await downgradeSubscription({ tier }).unwrap();
      window.location.reload();
    } catch (err) {
      const error = err as { data?: { error?: { message?: string } } };
      setDowngradeError(error.data?.error?.message ?? 'Failed to downgrade. Please try again.');
    } finally {
      setDowngrading(null);
    }
  };

  const getPrice = (tier: typeof TIERS[number]) => {
    if (tier === 'free') return t('free.price');
    const priceKey = cycle === 'annual' ? 'annualPrice' : 'monthlyPrice';
    return t(`${tier}.${priceKey}`);
  };

  const renderFeatureValue = (value: string) => {
    if (value === 'included') {
      return <CheckCircle className="mx-auto h-5 w-5 text-primary-500" />;
    }
    if (value === 'notIncluded') {
      return <X className="mx-auto h-5 w-5 text-neutral-300" />;
    }
    if (value === 'unlimited') {
      return t('values.unlimited');
    }
    return value;
  };

  const tierOrder = { free: 0, solo: 1, team: 2 };
  const currentOrder = tierOrder[currentTier as keyof typeof tierOrder] ?? 0;

  return (
    <Card id="plan-comparison" className="mb-6">
      <div className="p-6">
        <div className="flex items-center justify-between">
          <Typography variant="h4">{t('title')}</Typography>
          <div className="flex items-center gap-1 rounded-xl bg-neutral-100 p-1">
            <button
              onClick={() => setCycle('monthly')}
              className={cn(
                'rounded-full px-3 py-1 text-sm transition-all duration-200 active:scale-95',
                cycle === 'monthly' ? 'bg-white font-medium shadow-sm' : 'text-neutral-600',
              )}
            >
              {t('monthly')}
            </button>
            <button
              onClick={() => setCycle('annual')}
              className={cn(
                'rounded-full px-3 py-1 text-sm transition-all duration-200 active:scale-95',
                cycle === 'annual' ? 'bg-white font-medium shadow-sm' : 'text-neutral-600',
              )}
            >
              {t('annual')}
              <Typography variant="bodyXs" className="ml-1 text-primary-600">{t('save')}</Typography>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[500px] text-left text-sm">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="pb-3 pr-4 text-neutral-500 font-normal" />
                {TIERS.map((tier) => (
                  <th key={tier} className={cn('pb-3 px-3 text-center', tier === currentTier && 'bg-primary-50 rounded-t-xl border-2 border-b-0 border-primary-500')}>
                    <Typography variant="h5">{t(`${tier}.name`)}</Typography>
                    <div className="mt-1">
                      <Typography variant="bodyMd" className="text-lg font-bold tabular-nums">{getPrice(tier)}</Typography>
                      {tier !== 'free' && (
                        <Typography variant="bodyXs" className="text-neutral-500">{t('perMonth')}</Typography>
                      )}
                    </div>
                    <Typography variant="bodyXs" className="text-neutral-500">
                      {t(`${tier}.description`)}
                    </Typography>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map((feature) => (
                <tr key={feature.key} className="border-b border-neutral-100">
                  <td className="py-2.5 pr-4 text-neutral-600">
                    {t(`features.${feature.key}`)}
                  </td>
                  {TIERS.map((tier) => (
                    <td key={tier} className={cn('py-2.5 px-3 text-center', tier === currentTier && 'bg-primary-50/50')}>
                      {renderFeatureValue(feature[tier])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                {TIERS.map((tier) => {
                  const tierIdx = tierOrder[tier];
                  const isCurrent = tier === currentTier;
                  const isUpgrade = tierIdx > currentOrder;
                  const isDowngrade = tierIdx < currentOrder;
                  return (
                    <td key={tier} className={cn('px-3 pt-4 pb-2 text-center', isCurrent && 'bg-primary-50 rounded-b-xl border-2 border-t-0 border-primary-500')}>
                      {isCurrent ? (
                        <Typography variant="bodySm" className="font-medium text-primary-600">
                          {t('current')}
                        </Typography>
                      ) : isUpgrade && isOwner ? (
                        <Button
                          size="sm"
                          className="active:scale-95"
                          onClick={() => handleUpgrade(tier)}
                          loading={upgrading === tier}
                        >
                          {t('upgradeButton')}
                        </Button>
                      ) : isDowngrade && isOwner ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="active:scale-95"
                          onClick={() => setDowngrading(tier)}
                        >
                          {t('downgradeButton')}
                        </Button>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>

        {/* G9: Downgrade confirmation dialog */}
        {downgrading && (
          <div className="mt-4 rounded-xl border-2 border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-amber-500 mt-0.5" />
              <div className="flex-1">
                <Typography variant="bodySm" className="font-medium text-amber-800">
                  {t('downgradeConfirm.title', { tier: downgrading.charAt(0).toUpperCase() + downgrading.slice(1) })}
                </Typography>
                <Typography variant="bodyXs" className="mt-1 text-amber-600">
                  {t('downgradeConfirm.description')}
                </Typography>
                {downgradeError && (
                  <Typography variant="bodyXs" className="mt-2 text-red-600 font-medium">
                    {downgradeError}
                  </Typography>
                )}
                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => { setDowngrading(null); setDowngradeError(''); }}>
                    {t('downgradeConfirm.cancel')}
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => handleDowngrade(downgrading)} loading={downgrading !== null}>
                    {t('downgradeConfirm.confirm')}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
