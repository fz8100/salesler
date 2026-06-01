'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';
import PlanComparison from './PlanComparison';
import InvoiceList from './InvoiceList';
import CancelSection from './CancelSection';

interface Subscription {
  tier: string;
  status: string;
  billingCycle: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  seats: { included: number; used: number; addOns: number; addOnPricePerSeat: number };
  amount: number;
  currency: string;
  nextChargeAt: string | null;
  nextChargeAmount: number;
  paymentMethod: null;
}

export default function BillingPage() {
  const t = useTranslations('settings.billing');
  const searchParams = useSearchParams();
  const [sub, setSub] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [reactivating, setReactivating] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<Subscription>('/billing/subscription');
      setSub(res);
    } catch {
      // Shown via empty state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    if (searchParams.get('success') === 'true') {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
    }
  }, [load, searchParams]);

  const handleReactivate = async () => {
    setReactivating(true);
    try {
      await apiClient.post('/billing/reactivate');
      await load();
    } catch {
      // apiClient handles error display
    } finally {
      setReactivating(false);
    }
  };

  const handlePortal = async () => {
    try {
      const res = await apiClient.post<{ portalUrl: string }>('/billing/portal');
      if (res.portalUrl) window.open(res.portalUrl, '_blank');
    } catch {
      // silent
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: 'numeric', month: 'long', day: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const formatPrice = (cents: number, currency: string) => {
    return new Intl.NumberFormat(undefined, {
      style: 'currency', currency: currency || 'USD',
    }).format(cents / 100);
  };

  if (loading) {
    return (
      <section>
        <Typography variant="h2" className="mb-6">{t('title')}</Typography>
        <div className="space-y-4">
          <div className="h-40 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-64 animate-pulse rounded-lg bg-slate-100" />
        </div>
      </section>
    );
  }

  if (!sub) return null;

  const isFree = sub.tier === 'free';
  const isPastDue = sub.status === 'past_due';
  const isCanceled = sub.cancelAtPeriodEnd;
  const planName = sub.tier.charAt(0).toUpperCase() + sub.tier.slice(1);
  const isOwner = true;

  const STATUS_KEY_MAP: Record<string, string> = {
    active: 'Active',
    past_due: 'PastDue',
    canceled: 'Canceled',
    trialing: 'Trialing',
    paused: 'Paused',
    incomplete: 'Active',
  };

  return (
    <section>
      <Typography variant="h2" className="mb-6">{t('title')}</Typography>

      {showSuccess && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <Typography variant="bodySm" className="text-emerald-700">
            {t('success', { plan: planName })}
          </Typography>
        </div>
      )}

      {/* Current Plan Card */}
      <Card className="mb-6">
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <Typography variant="h3">{planName}</Typography>
              <span className={cn(
                'mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                sub.status === 'active' && 'bg-emerald-50 text-emerald-700',
                isPastDue && 'bg-red-50 text-red-700',
                sub.status === 'canceled' && 'bg-slate-100 text-slate-600',
                sub.status === 'trialing' && 'bg-blue-50 text-blue-700',
                sub.status === 'paused' && 'bg-amber-50 text-amber-700',
              )}>
                {t(`currentPlan.status${STATUS_KEY_MAP[sub.status] ?? 'Active'}` as never)}
              </span>
            </div>
            {!isFree && (
              <Button variant="secondary" size="sm" onClick={handlePortal}>
                {t('currentPlan.manageSub')}
              </Button>
            )}
          </div>

          {!isFree && (
            <div className="mt-3">
              <Typography variant="bodyLg" className="font-bold">
                {formatPrice(sub.amount, sub.currency)}
                <span className="text-sm font-normal text-slate-500">
                  {sub.billingCycle === 'annual'
                    ? t('currentPlan.perYear')
                    : t('currentPlan.perMonth')}
                </span>
              </Typography>
              {sub.billingCycle === 'annual' && (
                <Typography variant="bodyXs" className="text-slate-500">
                  {t('currentPlan.billedAnnually')}
                </Typography>
              )}
            </div>
          )}

          {sub.seats.addOns > 0 && (
            <Typography variant="bodySm" className="mt-2 text-slate-600">
              {t('currentPlan.seats', { used: sub.seats.used, total: sub.seats.included + sub.seats.addOns })}
            </Typography>
          )}

          {!isFree && sub.nextChargeAt && !isCanceled && (
            <Typography variant="bodySm" className="mt-2 text-slate-500">
              {t('currentPlan.renewsOn', { date: formatDate(sub.nextChargeAt) })}
            </Typography>
          )}

          {isPastDue && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-700">
                {t('currentPlan.pastDueWarning')}
              </Typography>
              <Button variant="danger" size="sm" className="mt-2" onClick={handlePortal}>
                {t('currentPlan.updatePayment')}
              </Button>
            </div>
          )}

          {isCanceled && sub.currentPeriodEnd && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <Typography variant="bodySm" className="text-amber-700">
                {t('currentPlan.endsOn', { date: formatDate(sub.currentPeriodEnd) })}
              </Typography>
              <Button
                size="sm"
                className="mt-2"
                onClick={handleReactivate}
                loading={reactivating}
              >
                {reactivating ? t('currentPlan.reactivating') : t('currentPlan.reactivate')}
              </Button>
            </div>
          )}

          {isFree && (
            <div className="mt-4">
              <Typography variant="bodySm" className="mb-2 text-slate-500">
                {t('plans.free.description')}
              </Typography>
              <Button size="sm" onClick={() => document.getElementById('plan-comparison')?.scrollIntoView({ behavior: 'smooth' })}>
                {t('currentPlan.upgrade')}
              </Button>
            </div>
          )}
        </div>
      </Card>

      <PlanComparison currentTier={sub.tier} isOwner={isOwner} />

      {!isFree && <InvoiceList />}

      {!isFree && !isCanceled && isOwner && (
        <CancelSection
          planName={planName}
          periodEnd={sub.currentPeriodEnd}
          show={showCancel}
          onToggle={() => setShowCancel(!showCancel)}
          onCanceled={load}
        />
      )}
    </section>
  );
}
