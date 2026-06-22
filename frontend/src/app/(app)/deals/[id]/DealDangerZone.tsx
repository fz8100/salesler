'use client';

import Typography from '@/components/Typography';
import Button from '@/components/Button';
import ResponsiveDialog from '@/components/ResponsiveDialog';

interface DealDangerZoneProps {
  showNotDealModal: boolean;
  notDealReason: string;
  onNotDealReasonChange: (val: string) => void;
  onCloseNotDeal: () => void;
  markingNotDeal: boolean;
  onMarkNotDeal: () => Promise<void>;
  showWonLost: 'won' | 'lost' | null;
  wonLostReason: string;
  onWonLostReasonChange: (val: string) => void;
  onCloseWonLost: () => void;
  closingDeal: boolean;
  onCloseDeal: () => Promise<void>;
  t: (key: string) => string;
}

export default function DealDangerZone({
  showNotDealModal,
  notDealReason,
  onNotDealReasonChange,
  onCloseNotDeal,
  markingNotDeal,
  onMarkNotDeal,
  showWonLost,
  wonLostReason,
  onWonLostReasonChange,
  onCloseWonLost,
  closingDeal,
  onCloseDeal,
  t,
}: DealDangerZoneProps) {
  return (
    <>
      {/* Not a Deal Modal */}
      {showNotDealModal && (
        <ResponsiveDialog open onClose={onCloseNotDeal} ariaLabel="Mark as not a deal" maxWidth="max-w-sm">
          <div className="p-6">
            <Typography variant="h3" className="mb-2">{t('ai.notADealModal.title')}</Typography>
            <Typography variant="bodySm" className="mb-4 text-neutral-500">
              {t('ai.notADealModal.description')}
            </Typography>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('ai.notADealModal.reasonLabel')}
              </Typography>
              <textarea
                rows={3}
                className="w-full rounded-xl border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
                placeholder={t('ai.notADealModal.reasonPlaceholder')}
                value={notDealReason}
                onChange={(e) => onNotDealReasonChange(e.target.value)}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={onCloseNotDeal} className="transition-all duration-200">
                {t('ai.notADealModal.cancel')}
              </Button>
              <Button variant="danger" loading={markingNotDeal} onClick={onMarkNotDeal} className="transition-all duration-200">
                {markingNotDeal ? t('ai.notADealModal.submitting') : t('ai.notADealModal.confirm')}
              </Button>
            </div>
          </div>
        </ResponsiveDialog>
      )}

      {/* Won/Lost Modal */}
      {showWonLost && (
        <ResponsiveDialog open onClose={onCloseWonLost} ariaLabel="Close deal" maxWidth="max-w-sm">
          <div className="p-6">
            <Typography variant="h3" className="mb-4">
              {showWonLost === 'won' ? t('wonLostModal.wonTitle') : t('wonLostModal.lostTitle')}
            </Typography>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('wonLostModal.reasonLabel')}
              </Typography>
              <textarea
                rows={3}
                className="w-full rounded-xl border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:border-primary-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
                placeholder={t('wonLostModal.reasonPlaceholder')}
                value={wonLostReason}
                onChange={(e) => onWonLostReasonChange(e.target.value)}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={onCloseWonLost} className="transition-all duration-200">{t('wonLostModal.cancel')}</Button>
              <Button
                variant={showWonLost === 'won' ? 'primary' : 'danger'}
                loading={closingDeal}
                onClick={onCloseDeal}
                className="transition-all duration-200"
              >
                {closingDeal ? t('wonLostModal.submitting') : t('wonLostModal.submit')}
              </Button>
            </div>
          </div>
        </ResponsiveDialog>
      )}
    </>
  );
}
