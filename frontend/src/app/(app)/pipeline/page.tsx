'use client';

import { useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Plus, Search, LayoutGrid, List } from 'lucide-react';

import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import { useListDealsQuery, useListStagesQuery, useUpdateDealMutation, dealsApi } from '@/store/api/dealsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import Tabs from '@/components/Tabs';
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
  useSetPageHeader({ title: t('title') });
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const view = (searchParams.get('view') as View) || 'kanban';
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const { data: dealsData, isLoading } = useListDealsQuery({ q: debouncedSearch || undefined, limit: 200 });
  const { data: stagesData } = useListStagesQuery();
  const [updateDeal] = useUpdateDealMutation();

  const deals = dealsData?.deals ?? [];
  const stages = stagesData?.stages.slice().sort((a, b) => a.order - b.order) ?? [];

  const setView = (v: View) => {
    const params = new URLSearchParams(searchParams.toString());
    if (v === 'kanban') {
      params.delete('view');
    } else {
      params.set('view', v);
    }
    router.replace(`/pipeline?${params.toString()}`);
  };

  // Subscribe to real-time deal updates for this workspace
  const user = useAppSelector((s) => s.auth.user);
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';
  useRealtime(realtimeChannel, (msg) => {
    if (
      msg.type === 'deal.created' ||
      msg.type === 'deal.updated' ||
      msg.type === 'deal.stage_changed' ||
      msg.type === 'deal.deleted'
    ) {
      dispatch(dealsApi.util.invalidateTags(['Deals']));
    }
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
    }, 250);
  };

  const handleStageChange = async (dealId: string, newStageId: string) => {
    const stage = stages.find((s) => s.id === newStageId);
    const deal = deals.find((d) => d.dealId === dealId);
    // Capture the original stage so we can revert only this deal on failure
    const originalStageId = deal?.stage;
    const originalStageName = deal?.stageName;

    // Optimistic update: patch the RTK Query cache immediately
    dispatch(
      dealsApi.util.updateQueryData('listDeals', { q: debouncedSearch || undefined, limit: 200 }, (draft) => {
        const d = draft.deals.find((d) => d.dealId === dealId);
        if (d) {
          d.stage = newStageId;
          d.stageName = stage?.name ?? d.stageName;
        }
      }),
    );

    try {
      await updateDeal({ id: dealId, body: { stage: newStageId } }).unwrap();
    } catch {
      // M-9: Revert only the specific deal that failed, not the entire board state
      dispatch(
        dealsApi.util.updateQueryData('listDeals', { q: debouncedSearch || undefined, limit: 200 }, (draft) => {
          const d = draft.deals.find((d) => d.dealId === dealId);
          if (d && originalStageId !== undefined) {
            d.stage = originalStageId;
            d.stageName = originalStageName ?? d.stageName;
          }
        }),
      );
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

  const viewTabs = [
    { label: t('views.kanban'), value: 'kanban', icon: <LayoutGrid className="h-4 w-4" /> },
    { label: t('views.list'), value: 'list', icon: <List className="h-4 w-4" /> },
  ];

  return (
    <section className="flex h-full flex-col p-6">
      {/* Actions */}
      <div className="mb-4 flex items-center justify-end">
        <Button
          size="sm"
          onClick={() => setShowModal(true)}
          iconLeft={<Plus className="h-4 w-4" />}
        >
          {t('newDeal')}
        </Button>
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <Tabs
          tabs={viewTabs}
          value={view}
          onChange={(v) => setView(v as View)}
          variant="pills"
        />
        <div className="flex-1 sm:max-w-xs">
          <Input
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
      </div>

      {/* Loading skeleton */}
      {isLoading && (
        <div className="flex flex-1 gap-4 overflow-x-auto">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-72 flex-shrink-0 space-y-3">
              <div className="h-8 w-full animate-shimmer rounded-xl bg-slate-100" />
              <div className="h-24 w-full animate-shimmer rounded-xl bg-slate-100" />
              <div className="h-24 w-full animate-shimmer rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && deals.length === 0 && (
        <EmptyState
          icon={<LayoutGrid className="h-8 w-8" />}
          title={search ? t('noResults') : t('emptyState.title')}
          description={search ? '' : t('emptyState.description')}
          action={
            !search
              ? { label: t('emptyState.addManually'), onClick: () => setShowModal(true) }
              : undefined
          }
          className="flex-1"
        />
      )}

      {/* Kanban view */}
      {!isLoading && deals.length > 0 && isKanban && (
        <KanbanBoard
          deals={deals}
          stages={stages}
          onStageChange={handleStageChange}
          onDealClick={(dealId) => router.push(`/deals/${dealId}`)}
          formatValue={formatValue}
          emptyColumnLabel={t('kanban.emptyColumn')}
        />
      )}

      {/* List view */}
      {!isLoading && deals.length > 0 && !isKanban && (
        <Card padding="none" className="overflow-hidden rounded-xl">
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
                      className="cursor-pointer border-b border-slate-50 transition-all duration-200 hover:bg-slate-50"
                      onClick={() => router.push(`/deals/${deal.dealId}`)}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Typography variant="bodySm" className="font-medium">{deal.name}</Typography>
                          {deal.source === 'auto_email' && (
                            <Badge variant="primary" size="sm">
                              {t('aiLabel')}
                            </Badge>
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
            dispatch(dealsApi.util.invalidateTags(['Deals']));
          }}
        />
      )}
    </section>
  );
}
