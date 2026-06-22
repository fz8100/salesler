'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Badge from '@/components/Badge';
import Input from '@/components/Input';

interface Deal {
  dealId: string;
  name: string;
  stage: string;
  stageName: string;
}

interface EmailDealLinkerProps {
  currentDealId: string | undefined;
  showDealPicker: boolean;
  dealSearch: string;
  dealResults: Deal[];
  dealLoading: boolean;
  onSearchChange: (value: string) => void;
  onLinkDeal: (dealId: string) => void;
  onUnlinkDeal: () => void;
  onTogglePicker: () => void;
  onCancelPicker: () => void;
}

export default function EmailDealLinker({
  currentDealId,
  showDealPicker,
  dealSearch,
  dealResults,
  dealLoading,
  onSearchChange,
  onLinkDeal,
  onUnlinkDeal,
  onTogglePicker,
  onCancelPicker,
}: EmailDealLinkerProps) {
  const t = useTranslations('inbox.thread');

  return (
    <div className="mt-2 flex items-center gap-2">
      {currentDealId ? (
        <div className="flex items-center gap-2">
          <Badge variant="primary" size="sm">
            {t('linkedToDeal')}
          </Badge>
          <button
            className="text-xs text-neutral-400 hover:text-neutral-600"
            onClick={onUnlinkDeal}
          >
            {t('unlinkDeal')}
          </button>
        </div>
      ) : (
        <div className="relative">
          {showDealPicker ? (
            <div className="flex items-center gap-2">
              <Input
                className="h-7 w-48 text-xs"
                placeholder={t('searchDeals')}
                value={dealSearch}
                onChange={(e) => onSearchChange(e.target.value)}
                autoFocus
              />
              <button
                className="text-xs text-neutral-400 hover:text-neutral-600"
                onClick={onCancelPicker}
              >
                {t('cancelLink')}
              </button>
              {(dealResults.length > 0 || dealLoading) && (
                <div className="absolute left-0 top-8 z-10 w-64 rounded-xl border-2 border-neutral-200 bg-white shadow-lg animate-scale-in">
                  {dealLoading && (
                    <Typography variant="bodyXs" as="div" className="px-3 py-2 text-neutral-400">{t('searching')}</Typography>
                  )}
                  {dealResults.map((deal) => (
                    <button
                      key={deal.dealId}
                      className="w-full px-3 py-2 text-left text-sm transition-all duration-200 hover:bg-neutral-50"
                      onClick={() => onLinkDeal(deal.dealId)}
                    >
                      <Typography variant="bodySm" as="span" className="font-medium">{deal.name}</Typography>
                      <Typography variant="bodyXs" as="span" className="ml-2 text-neutral-400">{deal.stageName}</Typography>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <button
              className="text-xs text-primary-600 hover:text-primary-700"
              onClick={onTogglePicker}
            >
              {t('linkToDeal')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
