'use client';

import { useTranslations } from 'next-intl';
import type { PublicProposalData } from './page';
import Typography from '@/components/Typography';

function formatCurrency(cents: number): string {
  if (cents === 0) return '-';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

export default function PricingTable({ pricing }: { pricing: PublicProposalData['pricing'] }) {
  const t = useTranslations('proposals');
  const hasLineItems = pricing.lineItems && pricing.lineItems.length > 0;

  return (
    <div className="rounded-xl border-2 border-slate-200 bg-white overflow-hidden">
      {hasLineItems && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-left">
              <th className="px-4 py-3 font-medium text-slate-600">Description</th>
              <th className="w-16 px-4 py-3 font-medium text-slate-600">Qty</th>
              <th className="w-28 px-4 py-3 font-medium text-slate-600">Unit Price</th>
              <th className="w-24 px-4 py-3 font-medium text-slate-600 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {pricing.lineItems!.map((item, i) => (
              <tr key={i} className="border-b border-slate-50">
                <td className="px-4 py-3 text-slate-700">{item.description}</td>
                <td className="px-4 py-3 text-slate-600">{item.quantity}</td>
                <td className="px-4 py-3 text-slate-600">{formatCurrency(item.unitPriceCents)}</td>
                <td className="px-4 py-3 text-right font-medium text-slate-800">{formatCurrency(item.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="border-t border-slate-100 px-4 py-3">
        {pricing.discountCents && pricing.discountCents > 0 && (
          <div className="flex items-center justify-between text-sm">
            <Typography variant="bodySm" className="text-slate-500">{t('pricing.discount')}</Typography>
            <Typography variant="bodySm" className="text-green-600">-{formatCurrency(pricing.discountCents)}</Typography>
          </div>
        )}
        {pricing.taxCents && pricing.taxCents > 0 && (
          <div className="flex items-center justify-between text-sm">
            <Typography variant="bodySm" className="text-slate-500">{t('pricing.tax')}</Typography>
            <Typography variant="bodySm" className="text-slate-700">{formatCurrency(pricing.taxCents)}</Typography>
          </div>
        )}
        <div className="flex items-center justify-between text-base font-semibold">
          <Typography variant="bodyMd" className="text-slate-800">{t('pricing.total')}</Typography>
          <Typography variant="bodyMd" className="text-slate-900">{formatCurrency(pricing.totalCents)}</Typography>
        </div>
      </div>
    </div>
  );
}
