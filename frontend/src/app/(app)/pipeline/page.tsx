'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import KanbanBoard from './KanbanBoard';
import NewDealModal from './NewDealModal';

export interface Deal {
  dealId: string;
  name: string;
  value: number;
  stage: string;
  stageName: string;
  contactName?: string;
  companyName?: string;
  source: 'auto_email' | 'manual' | 'imported';
  status: 'open' | 'won' | 'lost';
  daysInStage: number;
  lastActivityAt?: string;
  createdAt: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  color: string;
  order: number;
  isTerminal: boolean;
  terminalType: 'won' | 'lost' | null;
}

type View = 'kanban' | 'list';

// eslint-disable-next-line no-restricted-syntax
const FALLBACK_STAGE_COLOR = '#94a3b8';

export default function PipelinePage() {
  const t = useTranslations('pipeline');
  const router = useRouter();
  const searchParams = useSearchParams();

  const view = (searchParams.get('view') as View) || 'kanban';
  const [search, setSearch] = useState('');
  const [deals, setDeals] = useState<Deal[]>([]);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const setView = (v: View) => {
    const params = new URLSearchParams(searchParams.toString());
    if (v === 'kanban') {
      params.delete('view');
    } else {
      params.set('view', v);
    }
    router.replace(`/pipeline?${params.toString()}`);
  };

  const loadData = useCallback(async (searchQuery?: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set('q', searchQuery);
      params.set('limit', '200');

      const [dealsRes, stagesRes] = await Promise.all([
        apiClient.get<{ deals: Deal[]; cursor?: string }>(`/deals?${params.toString()}`),
        apiClient.get<{ stages: PipelineStage[] }>('/deals/stages/list'),
      ]);
      setDeals(dealsRes.deals);
      setStages(stagesRes.stages.sort((a, b) => a.order - b.order));
    } catch {
      // Empty state will show
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Subscribe to real-time deal updates for this workspace
  const user = getUser();
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';
  useRealtime(realtimeChannel, (msg) => {
    if (
      msg.type === 'deal.created' ||
      msg.type === 'deal.updated' ||
      msg.type === 'deal.stage_changed' ||
      msg.type === 'deal.deleted'
    ) {
      loadData(search || undefined);
    }
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadData(value);
    }, 250);
  };

  const handleStageChange = async (dealId: string, newStageId: string) => {
    // Optimistic update
    setDeals((prev) =>
      prev.map((d) => {
        if (d.dealId !== dealId) return d;
        const stage = stages.find((s) => s.id === newStageId);
        return { ...d, stage: newStageId, stageName: stage?.name ?? d.stageName };
      }),
    );

    try {
      await apiClient.patch(`/deals/${dealId}`, { stage: newStageId });
    } catch {
      // Revert on failure
      loadData(search);
    }
  };

  const isKanban = view === 'kanban';

  const formatValue = (cents: number) => {
    if (cents === 0) return '-';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
    }).format(cents / 100);
  };

  return (
    <section className="flex h-full flex-col p-6">
      {/* Header */}
      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Typography variant="h1">{t('title')}</Typography>
        <Button size="sm" onClick={() => setShowModal(true)}>
          {t('newDeal')}
        </Button>
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          <button
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              isKanban ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
            onClick={() => setView('kanban')}
          >
            {t('views.kanban')}
          </button>
          <button
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              !isKanban ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
            onClick={() => setView('list')}
          >
            {t('views.list')}
          </button>
        </div>
        <div className="flex-1 sm:max-w-xs">
          <Input
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="flex flex-1 gap-4 overflow-x-auto">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-72 flex-shrink-0 space-y-3">
              <div className="h-8 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-24 w-full animate-pulse rounded-lg bg-slate-100" />
              <div className="h-24 w-full animate-pulse rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && deals.length === 0 && (
        <Card className="flex-1 p-12 text-center">
          <Typography variant="h3" className="text-slate-400">
            {search ? t('noResults') : t('emptyState.title')}
          </Typography>
          <Typography variant="bodySm" className="mt-2 text-slate-400">
            {search ? '' : t('emptyState.description')}
          </Typography>
          {!search && (
            <Button size="sm" className="mt-4" onClick={() => setShowModal(true)}>
              {t('emptyState.addManually')}
            </Button>
          )}
        </Card>
      )}

      {/* Kanban view */}
      {!loading && deals.length > 0 && isKanban && (
        <KanbanBoard
          deals={deals}
          stages={stages}
          onStageChange={handleStageChange}
          onDealClick={(dealId) => router.push(`/deals/${dealId}`)}
          formatValue={formatValue}
        />
      )}

      {/* List view */}
      {!loading && deals.length > 0 && !isKanban && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.company')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.value')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.stage')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label" className="text-slate-500">{t('columns.daysInStage')}</Typography></th>
                  <th className="hidden px-4 py-3 xl:table-cell"><Typography variant="label" className="text-slate-500">{t('columns.created')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {deals.map((deal) => {
                  const stageObj = stages.find((s) => s.id === deal.stage);
                  return (
                    <tr
                      key={deal.dealId}
                      className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                      onClick={() => router.push(`/deals/${deal.dealId}`)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Typography variant="bodySm" className="font-medium">{deal.name}</Typography>
                          {deal.source === 'auto_email' && (
                            <Typography variant="bodyXs" as="span" className="flex-shrink-0 rounded-full bg-violet-100 px-1.5 py-0.5 font-medium text-violet-700">
                              {t('aiLabel')}
                            </Typography>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{deal.companyName || '-'}</Typography></td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="font-medium">{formatValue(deal.value)}</Typography></td>
                      <td className="px-4 py-3">
                        <span
                          className="inline-block rounded-full px-2 py-0.5 text-white"
                          style={{ backgroundColor: stageObj?.color ?? FALLBACK_STAGE_COLOR }}
                        >
                          <Typography variant="bodyXs" as="span" className="font-medium text-white">{deal.stageName}</Typography>
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        <Typography variant="bodySm" className="text-slate-500">{deal.daysInStage}d</Typography>
                      </td>
                      <td className="hidden px-4 py-3 xl:table-cell">
                        <Typography variant="bodySm" className="text-slate-500">{new Date(deal.createdAt).toLocaleDateString()}</Typography>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Deal Modal */}
      {showModal && (
        <NewDealModal
          stages={stages}
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            loadData(search);
          }}
        />
      )}
    </section>
  );
}
