'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import { useListInvoicesQuery, useLazyListInvoicesQuery } from '@/store/api/settingsApi';

interface Invoice {
  invoiceId: string;
  amount: number;
  currency: string;
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  date: string;
  pdfUrl?: string;
  periodStart: string;
  periodEnd: string;
}

export default function InvoiceList() {
  const t = useTranslations('settings.billing.invoices');
  const [extraInvoices, setExtraInvoices] = useState<Invoice[]>([]);
  const [loadMoreCursor, setLoadMoreCursor] = useState<string | undefined>();

  const { data, isLoading: loading } = useListInvoicesQuery({ limit: 12 });
  const [triggerLoadMore, { isFetching: loadingMore }] = useLazyListInvoicesQuery();

  // S20.13: Map using correct backend field names (date, periodStart, periodEnd)
  const baseInvoices: Invoice[] = (data?.invoices ?? []).map((inv) => ({
    invoiceId: inv.invoiceId,
    amount: inv.amount,
    currency: inv.currency,
    status: inv.status as Invoice['status'],
    date: inv.date,
    pdfUrl: inv.pdfUrl,
    periodStart: inv.periodStart,
    periodEnd: inv.periodEnd,
  }));

  const invoices: Invoice[] = [...baseInvoices, ...extraInvoices];
  const cursor = loadMoreCursor ?? data?.cursor;

  const handleLoadMore = async () => {
    if (!cursor) return;
    const result = await triggerLoadMore({ cursor, limit: 12 });
    if (result.data) {
      const newInvoices: Invoice[] = result.data.invoices.map((inv) => ({
        invoiceId: inv.invoiceId,
        amount: inv.amount,
        currency: inv.currency,
        status: inv.status as Invoice['status'],
        date: inv.date,
        pdfUrl: inv.pdfUrl,
        periodStart: inv.periodStart,
        periodEnd: inv.periodEnd,
      }));
      setExtraInvoices((prev) => [...prev, ...newInvoices]);
      setLoadMoreCursor(result.data.cursor);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  const formatAmount = (cents: number, currency: string) => {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD',
    }).format(cents / 100);
  };

  const statusVariant: Record<string, 'success' | 'warning' | 'danger' | 'default'> = {
    paid: 'success',
    pending: 'warning',
    failed: 'danger',
    refunded: 'default',
  };

  return (
    <Card className="mb-6 rounded-xl">
      <div className="p-6">
        <Typography variant="h4" className="mb-4">{t('title')}</Typography>

        {loading && (
          <div className="space-y-2">
            <div className="h-10 animate-shimmer rounded-xl bg-neutral-100" />
            <div className="h-10 animate-shimmer rounded-xl bg-neutral-100" />
          </div>
        )}

        {!loading && invoices.length === 0 && (
          <Typography variant="bodySm" className="text-neutral-500">
            {t('empty')}
          </Typography>
        )}

        {!loading && invoices.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-xl">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500">
                    <th className="pb-2 font-normal">{t('date')}</th>
                    <th className="pb-2 font-normal">{t('amount')}</th>
                    <th className="pb-2 font-normal">{t('status')}</th>
                    <th className="pb-2 font-normal" />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.invoiceId} className="border-b border-neutral-100">
                      <td className="py-2.5">{formatDate(inv.date)}</td>
                      <td className="py-2.5 font-medium tabular-nums">
                        {formatAmount(inv.amount, inv.currency)}
                      </td>
                      <td className="py-2.5">
                        <Badge variant={statusVariant[inv.status] ?? 'default'} size="sm">
                          {t(inv.status)}
                        </Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {inv.pdfUrl && (
                          <a
                            href={inv.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-sm text-primary-600 transition-all duration-200 hover:underline active:scale-95"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {t('download')}
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {cursor && (
              <div className="mt-4 text-center">
                <Button
                  variant="secondary"
                  size="sm"
                  className="active:scale-95"
                  onClick={handleLoadMore}
                  loading={loadingMore}
                >
                  {t('loadMore')}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
