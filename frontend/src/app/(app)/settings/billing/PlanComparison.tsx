'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { CheckCircle, X } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';
import { useCreateCheckoutMutation } from '@/store/api/settingsApi';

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

  const [createCheckout] = useCreateCheckoutMutation();

  const handleUpgrade = async (tier: string) => {
    if (!isOwner || tier === 'free' || tier === currentTier) return;
    setUpgrading(tier);
    try {
      const res = await createCheckout({ tier, billingCycle: cycle }).unwrap();
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
      }
    } catch {
      // Silent - RTK will handle error state
    } finally {
      setUpgrading(null);
    }
  };

  const getPrice = (tier: typeof TIERS[number]) => {
    if (tier === 'free') return t('free.price');
    const priceKey = cycle === 'annual' ? 'annualPrice' : 'monthlyPrice';
    return t(`${tier}.${priceKey}`);
  };

  const renderFeatureValue = (value: string) => {
    if (value === 'included') {
      return <CheckCircle className="mx-auto h-5 w-5 text-emerald-500" />;
    }
    if (value === 'notIncluded') {
      return <X className="mx-auto h-5 w-5 text-slate-300" />;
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
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            <button
              onClick={() => setCycle('monthly')}
              className={cn(
                'rounded-lg px-3 py-1 text-sm transition-all duration-200 active:scale-95',
                cycle === 'monthly' ? 'bg-white font-medium shadow-sm' : 'text-slate-600',
              )}
            >
              {t('monthly')}
            </button>
            <button
              onClick={() => setCycle('annual')}
              className={cn(
                'rounded-lg px-3 py-1 text-sm transition-all duration-200 active:scale-95',
                cycle === 'annual' ? 'bg-white font-medium shadow-sm' : 'text-slate-600',
              )}
            >
              {t('annual')}
              <Typography variant="bodyXs" className="ml-1 text-emerald-600">{t('save')}</Typography>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[500px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200">
                <th className="pb-3 pr-4 text-slate-500 font-normal" />
                {TIERS.map((tier) => (
                  <th key={tier} className={cn('pb-3 px-3 text-center', tier === currentTier && 'bg-accent-50 rounded-t-xl border-2 border-b-0 border-accent-500')}>
                    <Typography variant="h5">{t(`${tier}.name`)}</Typography>
                    <div className="mt-1">
                      <Typography variant="bodyMd" className="text-lg font-bold tabular-nums">{getPrice(tier)}</Typography>
                      {tier !== 'free' && (
                        <Typography variant="bodyXs" className="text-slate-500">{t('perMonth')}</Typography>
                      )}
                    </div>
                    <Typography variant="bodyXs" className="text-slate-500">
                      {t(`${tier}.description`)}
                    </Typography>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map((feature) => (
                <tr key={feature.key} className="border-b border-slate-100">
                  <td className="py-2.5 pr-4 text-slate-600">
                    {t(`features.${feature.key}`)}
                  </td>
                  {TIERS.map((tier) => (
                    <td key={tier} className={cn('py-2.5 px-3 text-center', tier === currentTier && 'bg-accent-50/50')}>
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
                  return (
                    <td key={tier} className={cn('px-3 pt-4 pb-2 text-center', isCurrent && 'bg-accent-50 rounded-b-xl border-2 border-t-0 border-accent-500')}>
                      {isCurrent ? (
                        <Typography variant="bodySm" className="font-medium text-accent-600">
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
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </Card>
  );
}
