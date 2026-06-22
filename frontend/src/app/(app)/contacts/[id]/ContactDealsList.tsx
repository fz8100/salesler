'use client';

import { DollarSign } from 'lucide-react';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import type { ContactDeal } from '@/store/api/contactsApi';

interface ContactDealsListProps {
  dealsData: { deals: ContactDeal[] } | undefined;
  dealsLoading: boolean;
  t: (key: string) => string;
}

export default function ContactDealsList({ dealsData, dealsLoading, t }: ContactDealsListProps) {
  const router = useRouter();

  if (dealsLoading) {
    return (
      <Card padding="lg" className="mt-4 rounded-xl">
        <div className="space-y-3">
          <div className="h-12 animate-shimmer rounded-lg" />
          <div className="h-12 animate-shimmer rounded-lg" />
        </div>
      </Card>
    );
  }

  return (
    <Card padding="lg" className="mt-4 rounded-xl">
      {dealsData?.deals && dealsData.deals.length > 0 ? (
        <div className="space-y-2">
          {dealsData.deals.map((deal) => (
            <button
              key={deal.dealId}
              onClick={() => router.push(`/deals/${deal.dealId}`)}
              className="flex w-full items-center justify-between rounded-lg border border-neutral-100 p-3 text-left transition-all duration-200 hover:border-primary-200 hover:bg-primary-50/50"
            >
              <div className="min-w-0 flex-1">
                <Typography variant="bodySm" className="font-medium">{deal.name}</Typography>
                <div className="mt-0.5 flex items-center gap-2">
                  <Badge
                    variant={deal.status === 'won' ? 'success' : deal.status === 'lost' ? 'danger' : 'info'}
                    size="sm"
                  >
                    {deal.stageName || deal.stage}
                  </Badge>
                </div>
              </div>
              <div className="flex items-center gap-1 text-neutral-600">
                <DollarSign className="h-3.5 w-3.5" />
                <Typography variant="bodySm" className="font-semibold">
                  {deal.value?.toLocaleString() ?? '0'}
                </Typography>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <Typography variant="bodySm" className="text-neutral-400">
          {t('noDeals')}
        </Typography>
      )}
    </Card>
  );
}
