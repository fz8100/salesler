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
  useAddSeatMutation,
  useRemoveSeatMutation,
  useStartTrialMutation,
  useExtendTrialMutation,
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
  // GAP-53: Seat management
  const [addSeat, { isLoading: addingSeat }] = useAddSeatMutation();
  const [removeSeat, { isLoading: removingSeat }] = useRemoveSeatMutation();
  // GAP-46/48: Trial
  const [startTrial, { isLoading: startingTrial }] = useStartTrialMutation();
  const [extendTrial, { isLoading: extendingTrial }] = useExtendTrialMutation();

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

  const isOwner = user?.role === 'owner';
  const isFree = sub && (sub as { tier?: string }).tier === 'free';

  // GAP-46: Auto-start trial from URL param
  useEffect(() => {
    if (searchParams.get('trial') === 'true' && isFree && isOwner) {
      startTrial().unwrap().then(() => {
        refetch();
        void refreshAccessToken().then(() => dispatch(hydrateAuth()));
      }).catch(() => {});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFree, isOwner]);

  if (loading) {
    return (
      <section>
        <Typography variant="h2" className="mb-6">{t('title')}</Typography>
        <div className="space-y-4">
          <div className="h-40 animate-shimmer rounded-xl bg-neutral-100" />
          <div className="h-64 animate-shimmer rounded-xl bg-neutral-100" />
        </div>
      </section>
    );
  }

  if (!sub) return null;

  // The RTK Subscription type now includes full billing fields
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
    trial: { expiresAt: string; daysRemaining: number; extendedOnce: boolean } | null;
  };

  const isPastDue = subAny.status === 'past_due';
  const isCanceled = subAny.cancelAtPeriodEnd;
  const isTrialing = subAny.status === 'trialing';
  const isTeam = subAny.tier === 'team';
  const planName = subAny.tier.charAt(0).toUpperCase() + subAny.tier.slice(1);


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
        <div className="mb-4 rounded-xl border-2 border-primary-200 bg-primary-50 p-3">
          <Typography variant="bodySm" className="text-primary-700">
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
                <Typography variant="bodySm" className="tabular-nums">{formatPrice(subAny.amount, subAny.currency)}</Typography>
                <Typography variant="bodySm" className="font-normal text-neutral-500">
                  {subAny.billingCycle === 'annual'
                    ? t('currentPlan.perYear')
                    : t('currentPlan.perMonth')}
                </Typography>
              </Typography>
              {subAny.billingCycle === 'annual' && (
                <Typography variant="bodyXs" className="text-neutral-500">
                  {t('currentPlan.billedAnnually')}
                </Typography>
              )}
            </div>
          )}

          {/* S20.10: Switch billing cycle button (GAP-65: 20% discount messaging) */}
          {!isFree && !isCanceled && !isTrialing && isOwner && subAny.billingCycle === 'monthly' && (
            <div className="mt-3">
              <Button
                variant="secondary"
                size="sm"
                className="active:scale-95"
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
              <Typography variant="bodyXs" className="mt-1 text-primary-600 font-medium">
                {t('annualSave')}
              </Typography>
            </div>
          )}

          {subAny.seats?.addOns > 0 && (
            <Typography variant="bodySm" className="mt-2 text-neutral-600">
              {t('currentPlan.seats', { used: subAny.seats.used, total: subAny.seats.included + subAny.seats.addOns })}
            </Typography>
          )}

          {!isFree && subAny.nextChargeAt && !isCanceled && (
            <Typography variant="bodySm" className="mt-2 text-neutral-500">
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

          {/* GAP-49: Trial countdown banner */}
          {isTrialing && subAny.trial && (
            <div className="mt-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-3">
              <Typography variant="bodySm" className="font-medium text-blue-700">
                {t('trialBanner.heading', { days: subAny.trial.daysRemaining, plural: subAny.trial.daysRemaining !== 1 ? 's' : '' })}
              </Typography>
              <Typography variant="bodyXs" className="mt-1 text-blue-600">
                {subAny.trial.daysRemaining <= 3
                  ? t('trialBanner.ending')
                  : t('trialBanner.endsOn', { date: formatDate(subAny.trial.expiresAt) })}
              </Typography>
              <div className="mt-2 flex gap-2">
                <Button size="sm" className="active:scale-95" onClick={() => document.getElementById('plan-comparison')?.scrollIntoView({ behavior: 'smooth' })}>
                  {t('trialBanner.subscribe')}
                </Button>
                {!subAny.trial.extendedOnce && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="active:scale-95"
                    loading={extendingTrial}
                    onClick={async () => {
                      try {
                        await extendTrial().unwrap();
                        refetch();
                      } catch {}
                    }}
                  >
                    {t('trialBanner.extendTrial')}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* GAP-64: Seat management for Team plans */}
          {isTeam && !isCanceled && isOwner && subAny.seats && (
            <div className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
              <Typography variant="bodySm" className="font-medium text-neutral-700">
                {t('seats.heading', { used: subAny.seats.used, total: subAny.seats.included + subAny.seats.addOns })}
              </Typography>
              <div className="mt-2 flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  className="active:scale-95"
                  loading={addingSeat}
                  onClick={async () => {
                    try {
                      await addSeat().unwrap();
                      refetch();
                    } catch {}
                  }}
                >
                  {t('seats.addSeat')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="active:scale-95"
                  loading={removingSeat}
                  onClick={async () => {
                    try {
                      await removeSeat().unwrap();
                      refetch();
                    } catch {}
                  }}
                >
                  {t('seats.removeSeat')}
                </Button>
              </div>
            </div>
          )}

          {isFree && (
            <div className="mt-4">
              <Typography variant="bodySm" className="mb-2 text-neutral-500">
                {t('plans.free.description')}
              </Typography>
              <div className="flex gap-2">
                {isOwner && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="active:scale-95"
                    loading={startingTrial}
                    onClick={async () => {
                      try {
                        await startTrial().unwrap();
                        refetch();
                        void refreshAccessToken().then(() => dispatch(hydrateAuth()));
                      } catch {}
                    }}
                  >
                    {t('freeTrial')}
                  </Button>
                )}
                <Button size="sm" className="active:scale-95" onClick={() => document.getElementById('plan-comparison')?.scrollIntoView({ behavior: 'smooth' })}>
                  {t('currentPlan.upgrade')}
                </Button>
              </div>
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
