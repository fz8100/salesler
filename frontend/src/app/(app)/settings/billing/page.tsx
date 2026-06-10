'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { refreshAccessToken } from '@/lib/authClient';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hydrateAuth } from '@/store/slices/authSlice';
import {
  useGetSubscriptionQuery,
  useReactivateSubscriptionMutation,
  useGetBillingPortalMutation,
  useChangeBillingCycleMutation,
} from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import PlanComparison from './PlanComparison';
import InvoiceList from './InvoiceList';
import CancelSection from './CancelSection';

export default function BillingPage() {
  const t = useTranslations('settings.billing');
  const searchParams = useSearchParams();
  const [showSuccess, setShowSuccess] = useState(false);
  const [showCancel, setShowCancel] = useState(false);

  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const { data: sub, isLoading: loading, refetch } = useGetSubscriptionQuery();
  const [reactivateSubscription, { isLoading: reactivating }] = useReactivateSubscriptionMutation();
  const [getBillingPortal] = useGetBillingPortalMutation();
  // S20.10: Switch billing cycle
  const [changeBillingCycle, { isLoading: changingCycle }] = useChangeBillingCycleMutation();

  useEffect(() => {
    if (searchParams.get('success') === 'true') {
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 5000);
      // Refresh the access token so the user gets the updated tier
      // immediately after payment — no logout/login required.
      // refreshAccessToken() writes to localStorage, then hydrateAuth()
      // syncs Redux state from localStorage.
      void refreshAccessToken().then(() => {
        dispatch(hydrateAuth());
        refetch();
      });
    }
  }, [searchParams, refetch, dispatch]);

  const handleReactivate = async () => {
    try {
      await reactivateSubscription().unwrap();
    } catch {
      // Silent - RTK will handle error state
    }
  };

  const handlePortal = async () => {
    try {
      const res = await getBillingPortal().unwrap();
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
          <div className="h-40 animate-shimmer rounded-xl bg-slate-100" />
          <div className="h-64 animate-shimmer rounded-xl bg-slate-100" />
        </div>
      </section>
    );
  }

  if (!sub) return null;

  // The RTK Subscription type is minimal; we cast to access billing fields from actual API
  const subAny = sub as unknown as {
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
  };

  const isFree = subAny.tier === 'free';
  const isPastDue = subAny.status === 'past_due';
  const isCanceled = subAny.cancelAtPeriodEnd;
  const planName = subAny.tier.charAt(0).toUpperCase() + subAny.tier.slice(1);
  const isOwner = user?.role === 'owner';

  const STATUS_KEY_MAP: Record<string, string> = {
    active: 'Active',
    past_due: 'PastDue',
    canceled: 'Canceled',
    trialing: 'Trialing',
    paused: 'Paused',
    incomplete: 'Active',
  };

  const STATUS_BADGE_MAP: Record<string, 'success' | 'danger' | 'default' | 'info' | 'warning'> = {
    active: 'success',
    past_due: 'danger',
    canceled: 'default',
    trialing: 'info',
    paused: 'warning',
    incomplete: 'success',
  };

  return (
    <section>
      <Typography variant="h2" className="mb-6">{t('title')}</Typography>

      {showSuccess && (
        <div className="mb-4 rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3">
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
              <Badge
                variant={STATUS_BADGE_MAP[subAny.status] ?? 'success'}
                className="mt-1"
              >
                {t(`currentPlan.status${STATUS_KEY_MAP[subAny.status] ?? 'Active'}` as never)}
              </Badge>
            </div>
            {!isFree && (
              <Button variant="secondary" size="sm" className="active:scale-95" onClick={handlePortal}>
                {t('currentPlan.manageSub')}
              </Button>
            )}
          </div>

          {!isFree && (
            <div className="mt-3">
              <Typography variant="bodyLg" className="font-bold">
                <span className="tabular-nums">{formatPrice(subAny.amount, subAny.currency)}</span>
                <span className="text-sm font-normal text-slate-500">
                  {subAny.billingCycle === 'annual'
                    ? t('currentPlan.perYear')
                    : t('currentPlan.perMonth')}
                </span>
              </Typography>
              {subAny.billingCycle === 'annual' && (
                <Typography variant="bodyXs" className="text-slate-500">
                  {t('currentPlan.billedAnnually')}
                </Typography>
              )}
            </div>
          )}

          {/* S20.10: Switch billing cycle button */}
          {!isFree && !isCanceled && isOwner && subAny.billingCycle === 'monthly' && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-3 active:scale-95"
              loading={changingCycle}
              onClick={async () => {
                try {
                  await changeBillingCycle({ billingCycle: 'annual' }).unwrap();
                  refetch();
                } catch {}
              }}
            >
              {t('currentPlan.switchToAnnual')}
            </Button>
          )}

          {subAny.seats?.addOns > 0 && (
            <Typography variant="bodySm" className="mt-2 text-slate-600">
              {t('currentPlan.seats', { used: subAny.seats.used, total: subAny.seats.included + subAny.seats.addOns })}
            </Typography>
          )}

          {!isFree && subAny.nextChargeAt && !isCanceled && (
            <Typography variant="bodySm" className="mt-2 text-slate-500">
              {t('currentPlan.renewsOn', { date: formatDate(subAny.nextChargeAt) })}
            </Typography>
          )}

          {isPastDue && (
            <div className="mt-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-700">
                {t('currentPlan.pastDueWarning')}
              </Typography>
              <Button variant="danger" size="sm" className="mt-2 active:scale-95" onClick={handlePortal}>
                {t('currentPlan.updatePayment')}
              </Button>
            </div>
          )}

          {isCanceled && subAny.currentPeriodEnd && (
            <div className="mt-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
              <Typography variant="bodySm" className="text-amber-700">
                {t('currentPlan.endsOn', { date: formatDate(subAny.currentPeriodEnd) })}
              </Typography>
              <Button
                size="sm"
                className="mt-2 active:scale-95"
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
              <Button size="sm" className="active:scale-95" onClick={() => document.getElementById('plan-comparison')?.scrollIntoView({ behavior: 'smooth' })}>
                {t('currentPlan.upgrade')}
              </Button>
            </div>
          )}
        </div>
      </Card>

      <PlanComparison currentTier={subAny.tier} isOwner={isOwner} />

      {!isFree && <InvoiceList />}

      {!isFree && !isCanceled && isOwner && (
        <CancelSection
          planName={planName}
          periodEnd={subAny.currentPeriodEnd}
          show={showCancel}
          onToggle={() => setShowCancel(!showCancel)}
          onCanceled={() => refetch()}
        />
      )}
    </section>
  );
}
