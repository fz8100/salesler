'use client';

import { useState, useRef, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Clock, ChevronUp, ChevronDown, LayoutGrid } from 'lucide-react';

import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import {
  useListDealsQuery,
  useListStagesQuery,
  useUpdateDealMutation,
  useBulkUpdateDealsMutation,
  useBulkDeleteDealsMutation,
  useLazyExportDealsCSVQuery,
  useSnoozeDealMutation,
  dealsApi,
} from '@/store/api/dealsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import { InlineEditText, InlineEditNumber, InlineEditSelect } from '@/components/InlineEdit';
import KanbanBoard from './KanbanBoard';
import NewDealModal from './NewDealModal';
import PipelineToolbar from './PipelineToolbar';
import PipelineListView from './PipelineListView';
import PipelineBulkActions from './PipelineBulkActions';

export interface Deal {
  dealId: string;
  name: string;
  value: number;
  stage: string;
  stageName: string;
  contactName?: string;
  companyName?: string;
  ownerName?: string;
  closeDate?: string;
  snoozedUntil?: string;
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

export type View = 'kanban' | 'list' | 'table';
export type SortField = 'name' | 'value' | 'stageName' | 'daysInStage' | 'createdAt';
export type SortDir = 'asc' | 'desc';

// eslint-disable-next-line no-restricted-syntax
const FALLBACK_STAGE_COLOR = '#94a3b8';

export default function PipelinePage() {
  const t = useTranslations('pipeline');
  useSetPageHeader({ title: t('title') });
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const view = (searchParams.get('view') as View) || 'kanban';
  const stageFilter = searchParams.get('stage') ?? '';
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') ?? '');
  const [showModal, setShowModal] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [showSnoozeId, setShowSnoozeId] = useState<string | null>(null);
  const [showAutoEmailOnly, setShowAutoEmailOnly] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const { data: dealsData, isLoading } = useListDealsQuery({
    q: debouncedSearch || undefined,
    limit: 200,
  });
  const { data: stagesData } = useListStagesQuery();
  const [updateDeal] = useUpdateDealMutation();
  const [bulkUpdateDeals] = useBulkUpdateDealsMutation();
  const [bulkDeleteDeals] = useBulkDeleteDealsMutation();
  const [triggerExport] = useLazyExportDealsCSVQuery();
  const [snoozeDeal] = useSnoozeDealMutation();

  const allDeals = dealsData?.deals ?? [];
  const stages = stagesData?.stages.slice().sort((a, b) => a.order - b.order) ?? [];

  // Count of auto-created deals needing review
  const autoEmailCount = useMemo(
    () => allDeals.filter((d) => d.source === 'auto_email').length,
    [allDeals],
  );

  // Client-side stage filter + auto-email review filter
  const deals = useMemo(() => {
    let filtered = allDeals;
    if (stageFilter) {
      const filterStages = stageFilter.split(',');
      filtered = filtered.filter((d) => filterStages.includes(d.stage));
    }
    if (showAutoEmailOnly) {
      filtered = filtered.filter((d) => d.source === 'auto_email');
    }
    return filtered;
  }, [allDeals, stageFilter, showAutoEmailOnly]);

  // Sorted deals for list/table views
  const sortedDeals = useMemo(() => {
    const sorted = [...deals];
    sorted.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortField === 'value') cmp = a.value - b.value;
      else if (sortField === 'stageName') cmp = a.stageName.localeCompare(b.stageName);
      else if (sortField === 'daysInStage') cmp = a.daysInStage - b.daysInStage;
      else cmp = a.createdAt.localeCompare(b.createdAt);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [deals, sortField, sortDir]);

  const updateUrl = useCallback((updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') params.delete(key);
      else params.set(key, value);
    }
    router.replace(`/pipeline?${params.toString()}`);
  }, [searchParams, router]);

  const setView = (v: View) => {
    updateUrl({ view: v === 'kanban' ? null : v });
    setSelectedIds(new Set());
  };

  const toggleStageFilter = (stageId: string) => {
    const current = stageFilter ? stageFilter.split(',') : [];
    const idx = current.indexOf(stageId);
    if (idx >= 0) current.splice(idx, 1);
    else current.push(stageId);
    updateUrl({ stage: current.length > 0 ? current.join(',') : null });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === sortedDeals.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(sortedDeals.map((d) => d.dealId)));
    }
  };

  const toggleSelect = (dealId: string) => {
    const next = new Set(selectedIds);
    if (next.has(dealId)) next.delete(dealId);
    else next.add(dealId);
    setSelectedIds(next);
  };

  const handleBulkStageChange = async (newStageId: string) => {
    await bulkUpdateDeals({ dealIds: [...selectedIds], updates: { stage: newStageId } });
    setSelectedIds(new Set());
  };

  const handleBulkDelete = async () => {
    await bulkDeleteDeals({ dealIds: [...selectedIds] });
    setSelectedIds(new Set());
  };

  const handleExportCSV = async () => {
    try {
      const csv = await triggerExport({ stage: stageFilter || undefined, q: debouncedSearch || undefined }).unwrap();
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'deals.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t('exportError'));
    }
  };

  const handleSnooze = async (dealId: string, date: string) => {
    await snoozeDeal({ id: dealId, until: new Date(date).toISOString() });
    setShowSnoozeId(null);
  };

  const handleInlineEdit = async (dealId: string, updates: Record<string, unknown>) => {
    await updateDeal({ id: dealId, body: updates }).unwrap().catch(() => {});
  };

  const stageOptions = stages.filter((s) => !s.isTerminal).map((s) => ({ value: s.id, label: s.name }));

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return null;
    return sortDir === 'asc'
      ? <ChevronUp className="ml-1 inline h-3 w-3" />
      : <ChevronDown className="ml-1 inline h-3 w-3" />;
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
      updateUrl({ q: value || null });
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

  return (
    <section className="flex h-full flex-col p-6">
      <PipelineToolbar
        view={view}
        search={search}
        autoEmailCount={autoEmailCount}
        showAutoEmailOnly={showAutoEmailOnly}
        stageFilter={stageFilter}
        stages={stages}
        t={t}
        onViewChange={setView}
        onSearchChange={handleSearchChange}
        onToggleAutoEmail={() => setShowAutoEmailOnly((prev) => !prev)}
        onToggleStageFilter={toggleStageFilter}
        onClearStageFilter={() => updateUrl({ stage: null })}
        onExport={handleExportCSV}
        onNewDeal={() => setShowModal(true)}
      />

      <PipelineBulkActions
        selectedIds={selectedIds}
        stages={stages}
        t={t}
        onBulkStageChange={handleBulkStageChange}
        onBulkDelete={handleBulkDelete}
        onClearSelection={() => setSelectedIds(new Set())}
      />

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
      {!isLoading && deals.length > 0 && view === 'list' && (
        <PipelineListView
          sortedDeals={sortedDeals}
          stages={stages}
          selectedIds={selectedIds}
          formatValue={formatValue}
          t={t}
          onToggleSelectAll={toggleSelectAll}
          onToggleSelect={toggleSelect}
          onSort={handleSort}
          sortField={sortField}
          sortDir={sortDir}
          onDealClick={(dealId) => router.push(`/deals/${dealId}`)}
          fallbackStageColor={FALLBACK_STAGE_COLOR}
        />
      )}

      {/* Table view (S7.10) — full spreadsheet with sortable columns + checkboxes */}
      {!isLoading && deals.length > 0 && view === 'table' && (
        <Card padding="none" className="overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="w-8 px-2 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === sortedDeals.length && sortedDeals.length > 0}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="cursor-pointer px-4 py-3" onClick={() => handleSort('name')}><Typography variant="label" className="text-slate-500">{t('columns.name')}<SortIcon field="name" /></Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.contact')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.company')}</Typography></th>
                  <th className="cursor-pointer px-4 py-3" onClick={() => handleSort('value')}><Typography variant="label" className="text-slate-500">{t('columns.value')}<SortIcon field="value" /></Typography></th>
                  <th className="cursor-pointer px-4 py-3" onClick={() => handleSort('stageName')}><Typography variant="label" className="text-slate-500">{t('columns.stage')}<SortIcon field="stageName" /></Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.owner')}</Typography></th>
                  <th className="cursor-pointer px-4 py-3" onClick={() => handleSort('daysInStage')}><Typography variant="label" className="text-slate-500">{t('columns.daysInStage')}<SortIcon field="daysInStage" /></Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.closeDate')}</Typography></th>
                  <th className="cursor-pointer px-4 py-3" onClick={() => handleSort('createdAt')}><Typography variant="label" className="text-slate-500">{t('columns.created')}<SortIcon field="createdAt" /></Typography></th>
                  <th className="px-4 py-3"><Typography variant="label" className="text-slate-500">{t('columns.actions')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {sortedDeals.map((deal) => {
                  const stageObj = stages.find((s) => s.id === deal.stage);
                  return (
                    <tr
                      key={deal.dealId}
                      className="cursor-pointer border-b border-slate-50 transition-all duration-200 hover:bg-slate-50"
                      onClick={() => router.push(`/deals/${deal.dealId}`)}
                    >
                      <td className="w-8 px-2 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.has(deal.dealId)}
                          onChange={() => toggleSelect(deal.dealId)}
                          className="rounded border-slate-300"
                        />
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <InlineEditText
                          value={deal.name}
                          onSave={(v) => handleInlineEdit(deal.dealId, { name: v })}
                          className="text-sm font-medium"
                        />
                      </td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{deal.contactName || '-'}</Typography></td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{deal.companyName || '-'}</Typography></td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <InlineEditNumber
                          value={deal.value}
                          onSave={(v) => handleInlineEdit(deal.dealId, { value: v })}
                          formatDisplay={formatValue}
                          className="text-sm font-medium"
                        />
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <InlineEditSelect
                          value={deal.stage}
                          options={stageOptions}
                          displayValue={deal.stageName}
                          onSave={(v) => handleStageChange(deal.dealId, v)}
                          className="text-xs font-medium"
                        />
                      </td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{deal.ownerName || '-'}</Typography></td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-500">{deal.daysInStage}d</Typography></td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-500">{deal.closeDate ? new Date(deal.closeDate).toLocaleDateString() : '-'}</Typography></td>
                      <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-500">{new Date(deal.createdAt).toLocaleDateString()}</Typography></td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowSnoozeId(showSnoozeId === deal.dealId ? null : deal.dealId)}
                        >
                          <Clock className="h-3.5 w-3.5" />
                        </Button>
                        {showSnoozeId === deal.dealId && (
                          <div className="absolute z-10 mt-1 rounded-lg border bg-white p-3 shadow-lg">
                            <input
                              type="date"
                              min={new Date().toISOString().split('T')[0]}
                              onChange={(e) => handleSnooze(deal.dealId, e.target.value)}
                              className="rounded border px-2 py-1 text-sm"
                            />
                          </div>
                        )}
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
