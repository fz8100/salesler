'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import { apiClient } from '@/lib/apiClient';
import { cn } from '@/lib/cn';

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

interface InvoiceResponse {
  invoices: Invoice[];
  cursor?: string;
}

export default function InvoiceList() {
  const t = useTranslations('settings.billing.invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async (nextCursor?: string) => {
    const isMore = !!nextCursor;
    if (isMore) setLoadingMore(true);
    try {
      const params = new URLSearchParams({ limit: '12' });
      if (nextCursor) params.set('cursor', nextCursor);
      const res = await apiClient.get<InvoiceResponse>(`/billing/invoices?${params}`);
      setInvoices((prev) => (isMore ? [...prev, ...res.invoices] : res.invoices));
      setCursor(res.cursor);
    } catch {
      // Silent
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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

  const statusColor: Record<string, string> = {
    paid: 'text-emerald-600 bg-emerald-50',
    pending: 'text-amber-600 bg-amber-50',
    failed: 'text-red-600 bg-red-50',
    refunded: 'text-slate-600 bg-slate-50',
  };

  return (
    <Card className="mb-6">
      <div className="p-6">
        <Typography variant="h4" className="mb-4">{t('title')}</Typography>

        {loading && (
          <div className="space-y-2">
            <div className="h-10 animate-pulse rounded bg-slate-100" />
            <div className="h-10 animate-pulse rounded bg-slate-100" />
          </div>
        )}

        {!loading && invoices.length === 0 && (
          <Typography variant="bodySm" className="text-slate-500">
            {t('empty')}
          </Typography>
        )}

        {!loading && invoices.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2 font-normal">{t('date')}</th>
                    <th className="pb-2 font-normal">{t('amount')}</th>
                    <th className="pb-2 font-normal">{t('status')}</th>
                    <th className="pb-2 font-normal" />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.invoiceId} className="border-b border-slate-100">
                      <td className="py-2.5">{formatDate(inv.date)}</td>
                      <td className="py-2.5 font-medium">
                        {formatAmount(inv.amount, inv.currency)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={cn(
                            'inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                            statusColor[inv.status] ?? 'text-slate-600 bg-slate-50',
                          )}
                        >
                          {t(inv.status)}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {inv.pdfUrl && (
                          <a
                            href={inv.pdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-accent-600 hover:underline"
                          >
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
                  onClick={() => load(cursor)}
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
