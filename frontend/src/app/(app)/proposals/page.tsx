/* eslint-disable no-restricted-syntax */
'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { format } from 'date-fns';

import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import {
  useListProposalsQuery,
  useGetProposalStatsQuery,
  useDuplicateProposalMutation,
  useDeleteProposalMutation,
  proposalsApi,
} from '@/store/api/proposalsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import Tabs from '@/components/Tabs';

import { cn } from '@/lib/cn';
import { Plus, Search, FileText, MoreVertical, Eye, Copy, Trash2, LayoutTemplate } from 'lucide-react';
import TemplatePicker from './TemplatePicker';

interface Proposal {
  proposalId: string;
  title: string;
  template: 'service' | 'project' | 'retainer';
  status: 'generating' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'ready' | 'signed' | 'declined' | 'expired';
  contactName?: string;
  contactEmail?: string;
  dealName?: string;
  pricing: { totalCents: number };
  viewCount: number;
  lastViewedAt?: string;
  sentAt?: string;
  acceptedAt?: string;
  rejectedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface ProposalStats {
  total: number;
  draft: number;
  sent: number;
  viewed: number;
  accepted: number;
  rejected: number;
  totalValueCents: number;
}

type StatusFilter = 'all' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected';

function formatCurrency(cents: number): string {
  if (cents === 0) return '-';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

const STATUS_BADGE_MAP: Record<Proposal['status'], 'default' | 'success' | 'warning' | 'danger' | 'info' | 'primary'> = {
  generating: 'default',
  draft: 'default',
  sent: 'info',
  viewed: 'warning',
  accepted: 'success',
  rejected: 'danger',
  ready: 'info',
  signed: 'success',
  declined: 'danger',
  expired: 'warning',
};

const STATUS_COLOR_BAR: Record<Proposal['status'], string> = {
  generating: '#94a3b8',
  draft: '#94a3b8',
  sent: '#3b82f6',
  viewed: '#f59e0b',
  accepted: '#10b981',
  rejected: '#ef4444',
  ready: '#3b82f6',
  signed: '#10b981',
  declined: '#ef4444',
  expired: '#f59e0b',
};

const PROGRESS_STEPS = ['draft', 'sent', 'viewed', 'accepted'] as const;

function ProposalProgressDots({ status }: { status: Proposal['status'] }) {
  const stepIndex = PROGRESS_STEPS.indexOf(status as typeof PROGRESS_STEPS[number]);
  const activeIndex = status === 'rejected' ? 2 : stepIndex;

  return (
    <div className="flex items-center gap-1">
      {PROGRESS_STEPS.map((step, i) => (
        <div key={step} className="flex items-center">
          <div
            className={cn(
              'h-1.5 w-1.5 rounded-full transition-colors',
              i <= activeIndex ? 'bg-accent-500' : 'bg-slate-200',
              status === 'rejected' && i === activeIndex && 'bg-red-500',
            )}
          />
          {i < PROGRESS_STEPS.length - 1 && (
            <div
              className={cn(
                'h-0.5 w-3 transition-colors',
                i < activeIndex ? 'bg-accent-300' : 'bg-slate-200',
              )}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function ProposalCardSkeleton() {
  return (
    <Card className="rounded-xl">
      <div className="flex items-start justify-between gap-4 p-4">
        <div className="flex-1 space-y-2">
          <div className="h-5 w-2/3 animate-shimmer rounded-lg bg-slate-100" />
          <div className="h-4 w-1/3 animate-shimmer rounded-lg bg-slate-100" />
          <div className="h-4 w-1/2 animate-shimmer rounded-lg bg-slate-100" />
        </div>
        <div className="h-6 w-16 animate-shimmer rounded-full bg-slate-100" />
      </div>
    </Card>
  );
}

interface ActionsMenuProps {
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  t: (key: string) => string;
}

function ActionsMenu({ onOpen, onDuplicate, onDelete, t }: ActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div className="relative" ref={menuRef} onClick={(e) => e.stopPropagation()}>
      <button
        className="flex h-8 w-8 items-center justify-center rounded-lg transition-all duration-200 hover:bg-slate-100 active:scale-95"
        onClick={() => setOpen((v) => !v)}
        aria-label="Actions"
      >
        <MoreVertical className="h-4 w-4 text-slate-500" />
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-20 min-w-[160px] animate-scale-in rounded-xl border-2 border-slate-200 bg-white py-1 shadow-lg">
          <button
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50"
            onClick={() => { setOpen(false); onOpen(); }}
          >
            <Eye className="h-4 w-4 text-slate-400" />
            {t('actions.open')}
          </button>
          <button
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50"
            onClick={() => { setOpen(false); onDuplicate(); }}
          >
            <Copy className="h-4 w-4 text-slate-400" />
            {t('actions.duplicate')}
          </button>
          <button
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 transition-colors hover:bg-red-50"
            onClick={() => { setOpen(false); onDelete(); }}
          >
            <Trash2 className="h-4 w-4" />
            {t('actions.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function ProposalsPage() {
  const t = useTranslations('proposals');
  useSetPageHeader({ title: t('title') });
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const statusParam = (searchParams.get('status') as StatusFilter) || 'all';

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);

  const tier = useAppSelector((s) => s.auth.user?.tier ?? 'free');

  const setStatusFilter = (status: StatusFilter) => {
    const params = new URLSearchParams(searchParams.toString());
    if (status === 'all') {
      params.delete('status');
    } else {
      params.set('status', status);
    }
    router.replace(`/proposals?${params.toString()}`);
  };

  const { data: proposalsData, isLoading: proposalsLoading } = useListProposalsQuery({
    q: debouncedSearch || undefined,
    status: statusParam !== 'all' ? statusParam : undefined,
  });

  const { data: statsData } = useGetProposalStatsQuery();

  const [duplicateProposal] = useDuplicateProposalMutation();
  const [deleteProposal] = useDeleteProposalMutation();

  const proposals = (proposalsData?.proposals as Proposal[] | undefined) ?? [];
  const stats = statsData as ProposalStats | null | undefined;
  const loading = proposalsLoading;

  const user = useAppSelector((s) => s.auth.user);
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';
  useRealtime(realtimeChannel, (msg) => {
    if (
      msg.type === 'proposal.viewed' ||
      msg.type === 'proposal.accepted' ||
      msg.type === 'proposal.signed' ||
      msg.type === 'proposal.rejected' ||
      msg.type === 'proposal.expired'
    ) {
      dispatch(proposalsApi.util.invalidateTags(['Proposals']));
    }
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
    }, 250);
  };

  const handleDuplicate = async (proposalId: string) => {
    setDuplicating(proposalId);
    try {
      const result = await duplicateProposal(proposalId).unwrap();
      router.push(`/proposals/${result.proposalId}`);
    } catch {
      toast.error(t('actions.duplicate'));
    } finally {
      setDuplicating(null);
    }
  };

  const handleDelete = async (proposalId: string) => {
    try {
      await deleteProposal(proposalId).unwrap();
      setDeleteConfirm(null);
    } catch {
      toast.error(t('actions.delete'));
    }
  };

  const filterTabs = [
    { label: t('filters.all'), value: 'all' as const, badge: stats ? String(stats.total) : undefined },
    { label: t('filters.draft'), value: 'draft' as const, badge: stats ? String(stats.draft) : undefined },
    { label: t('filters.sent'), value: 'sent' as const, badge: stats ? String(stats.sent) : undefined },
    { label: t('filters.viewed'), value: 'viewed' as const, badge: stats ? String(stats.viewed) : undefined },
    { label: t('filters.accepted'), value: 'accepted' as const, badge: stats ? String(stats.accepted) : undefined },
    { label: t('filters.rejected'), value: 'rejected' as const, badge: stats ? String(stats.rejected) : undefined },
  ];

  return (
    <section className="flex h-full flex-col p-6">
      {/* Actions */}
      <div className="mb-6 flex items-center justify-end">
        <Button
          size="sm"
          iconLeft={<Plus className="h-4 w-4" />}
          onClick={() => {
            if (tier === 'free') {
              setTemplatePickerOpen(true);
            } else {
              router.push('/proposals/new');
            }
          }}
        >
          {t('newProposal')}
        </Button>
      </div>

      {/* Template Picker Dialog */}
      <TemplatePicker open={templatePickerOpen} onClose={() => setTemplatePickerOpen(false)} />

      {/* Usage count banner */}
      {stats != null && (
        <div className="mb-4 rounded-xl border-2 border-slate-200 bg-white px-4 py-2.5">
          <Typography variant="bodyXs" className="text-slate-500">
            {stats.total} {stats.total === 1 ? 'proposal' : 'proposals'} total
          </Typography>
        </div>
      )}

      {/* Filters + Search */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          tabs={filterTabs}
          value={statusParam}
          onChange={(v) => setStatusFilter(v as StatusFilter)}
          variant="pills"
        />
        <div className="sm:w-64">
          <Input
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            onClear={search ? () => handleSearchChange('') : undefined}
          />
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <ProposalCardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && proposals.length === 0 && (
        <>
          {search || statusParam !== 'all' ? (
            <EmptyState
              icon={<Search className="h-8 w-8" />}
              title={t('noResults')}
            />
          ) : (
            <Card className="flex-1 rounded-xl p-12 text-center">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent-50 shadow-sm">
                <FileText className="h-8 w-8 text-accent-500" />
              </div>
              <Typography variant="h2" className="mb-2">
                {t('emptyState.title')}
              </Typography>
              <Typography variant="bodySm" className="mb-8 text-slate-500">
                {tier === 'free' ? 'Create your first proposal \u2014 choose from one of our professional templates' : t('emptyState.description')}
              </Typography>
              <div className="mx-auto grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
                {(['service', 'project', 'retainer'] as const).map((tpl) => (
                  <button
                    key={tpl}
                    onClick={() => {
                      if (tier === 'free') {
                        setTemplatePickerOpen(true);
                      } else {
                        router.push(`/proposals/new?template=${tpl}`);
                      }
                    }}
                    className="rounded-xl border-2 border-slate-200 p-4 text-left transition-all duration-200 hover:border-accent-300 hover:bg-accent-50 hover:shadow-sm active:scale-95"
                  >
                    <Typography variant="h5" className="mb-1">
                      {t(`emptyState.templates.${tpl}`)}
                    </Typography>
                    <Typography variant="bodyXs" className="text-slate-500">
                      {t(`emptyState.templates.${tpl}Desc`)}
                    </Typography>
                  </button>
                ))}
              </div>
              <Button className="mt-6" iconLeft={tier === 'free' ? <LayoutTemplate className="h-4 w-4" /> : <Plus className="h-4 w-4" />} onClick={() => {
                if (tier === 'free') {
                  setTemplatePickerOpen(true);
                } else {
                  router.push('/proposals/new');
                }
              }}>
                {t('newProposal')}
              </Button>
            </Card>
          )}
        </>
      )}

      {/* Proposals list */}
      {!loading && proposals.length > 0 && (
        <div className="space-y-3 stagger-children">
          {proposals.map((proposal) => (
            <Card
              key={proposal.proposalId}
              hover
              className="cursor-pointer rounded-xl transition-all duration-200 overflow-hidden"
              onClick={() => router.push(`/proposals/${proposal.proposalId}`)}
            >
              {/* Status color bar */}
              <div
                className="h-1 w-full"
                style={{ backgroundColor: STATUS_COLOR_BAR[proposal.status] }}
              />
              <div className="flex items-start justify-between gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Typography variant="h5" truncate className="text-slate-900">
                      {proposal.title}
                    </Typography>
                    <Badge variant={STATUS_BADGE_MAP[proposal.status]} size="sm">
                      {t(`status.${proposal.status}`)}
                    </Badge>
                    {proposal.pricing.totalCents > 0 && (
                      <Typography variant="bodySm" className="font-bold text-slate-800 tabular-nums">
                        {formatCurrency(proposal.pricing.totalCents)}
                      </Typography>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {(proposal.contactName || proposal.contactEmail) && (
                      <Typography variant="bodyXs" className="text-slate-500">
                        {proposal.contactName || proposal.contactEmail}
                      </Typography>
                    )}
                    {proposal.dealName && (
                      <Typography variant="bodyXs" className="text-slate-500">
                        {proposal.dealName}
                      </Typography>
                    )}
                    {proposal.viewCount > 0 && (
                      <Typography variant="bodyXs" className="text-slate-500">
                        <Eye className="mr-1 inline h-3 w-3" />
                        {proposal.viewCount} {t('card.views')}
                      </Typography>
                    )}
                    {proposal.lastViewedAt && (
                      <Typography variant="bodyXs" className="text-slate-500">
                        {t('card.lastViewed')}: {format(new Date(proposal.lastViewedAt), 'MMM d')}
                      </Typography>
                    )}
                    {proposal.sentAt && !proposal.lastViewedAt && (
                      <Typography variant="bodyXs" className="text-slate-500">
                        {t('card.sentOn')}: {format(new Date(proposal.sentAt), 'MMM d')}
                      </Typography>
                    )}
                    {proposal.acceptedAt && (
                      <Typography variant="bodyXs" className="text-green-600">
                        {t('card.acceptedOn')}: {format(new Date(proposal.acceptedAt), 'MMM d')}
                      </Typography>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <Typography variant="bodyXs" className="text-slate-400">
                      {format(new Date(proposal.createdAt), 'MMM d, yyyy')}
                    </Typography>
                    <ProposalProgressDots status={proposal.status} />
                  </div>
                </div>
                <ActionsMenu
                  t={t}
                  onOpen={() => router.push(`/proposals/${proposal.proposalId}`)}
                  onDuplicate={() => handleDuplicate(proposal.proposalId)}
                  onDelete={() => setDeleteConfirm(proposal.proposalId)}
                />
              </div>
              {duplicating === proposal.proposalId && (
                <div className="px-4 pb-3 text-xs text-slate-400">{t('actions.duplicate')}...</div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setDeleteConfirm(null)}
        >
          <Card
            className="w-full max-w-sm animate-scale-in rounded-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <Typography variant="h3" className="mb-2">
              {t('deleteConfirm')}
            </Typography>
            <Typography variant="bodySm" className="mb-6 text-slate-500">
              {t('deleteConfirmDesc')}
            </Typography>
            <div className="flex justify-end gap-3">
              <Button variant="ghost" size="sm" onClick={() => setDeleteConfirm(null)}>
                {t('editor.sendModal.cancel')}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => handleDelete(deleteConfirm)}
              >
                {t('actions.delete')}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}

