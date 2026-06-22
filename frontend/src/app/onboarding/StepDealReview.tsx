'use client';

import { useTranslations } from 'next-intl';
import { CheckCircle, Target } from 'lucide-react';
import { useListDealsQuery } from '@/store/api/dealsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Badge from '@/components/Badge';

interface StepDealReviewProps {
  onNext: () => void;
  onSkip: () => void;
  advancing?: boolean;
}

export default function StepDealReview({ onNext, onSkip, advancing }: StepDealReviewProps) {
  const t = useTranslations('onboarding.steps.dealReview');
  const { data, isLoading } = useListDealsQuery({ limit: 10 });

  const deals = data?.deals ?? [];

  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
          <Target className="h-8 w-8 text-primary-500" />
        </div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
          {deals.length > 0 ? t('subtitle', { count: deals.length }) : t('noDeals')}
        </Typography>
      </div>

      {isLoading && (
        <div className="space-y-2">
          <div className="h-12 animate-shimmer rounded-lg" />
          <div className="h-12 animate-shimmer rounded-lg" />
        </div>
      )}

      {!isLoading && deals.length > 0 && (
        <div className="max-h-48 space-y-2 overflow-y-auto">
          {deals.map((deal) => (
            <div
              key={deal.dealId}
              className="flex items-center justify-between rounded-lg border border-neutral-100 p-3"
            >
              <div className="min-w-0 flex-1">
                <Typography variant="bodySm" className="font-medium">{deal.name}</Typography>
                {deal.contactName && (
                  <Typography variant="caption" className="text-neutral-400">{deal.contactName}</Typography>
                )}
              </div>
              <div className="flex items-center gap-2">
                {deal.value > 0 && (
                  <Typography variant="bodySm" className="font-semibold text-neutral-600">
                    ${deal.value.toLocaleString()}
                  </Typography>
                )}
                <Badge variant="success" size="sm">
                  <CheckCircle className="mr-1 h-3 w-3" />
                  {deal.stageName || 'New'}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <Button onClick={onNext} className="w-full">
          {t('cta')}
        </Button>
        <button
          type="button"
          onClick={onSkip}
          className="text-sm text-neutral-400 transition-all duration-200 hover:text-neutral-600"
        >
          {t('skip')}
        </button>
      </div>
    </div>
  );
}
