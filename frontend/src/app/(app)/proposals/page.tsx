'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';

interface Proposal {
  proposalId: string;
  title: string;
  template: 'service' | 'project' | 'retainer';
  status: 'generating' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected';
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

function StatusBadge({ status, t }: { status: Proposal['status']; t: (key: string) => string }) {
  const classes: Record<Proposal['status'], string> = {
    generating: 'bg-slate-100 text-slate-600',
    draft: 'bg-slate-100 text-slate-600',
    sent: 'bg-blue-100 text-blue-700',
    viewed: 'bg-amber-100 text-amber-700',
    accepted: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', classes[status])}>
      {t(`status.${status}`)}
    </span>
  );
}

function ProposalCardSkeleton() {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-2">
          <div className="h-5 w-2/3 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-1/3 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="h-6 w-16 animate-pulse rounded-full bg-slate-100" />
      </div>
    </Card>
  );
}

interface ActionsMenuProps {
  proposal: Proposal;
  onOpen: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  t: (key: string) => string;
}

function ActionsMenu({ proposal, onOpen, onDuplicate, onDelete, t }: ActionsMenuProps) {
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
        className="flex h-7 w-7 items-center justify-center rounded hover:bg-slate-100"
        onClick={() => setOpen((v) => !v)}
        aria-label="Actions"
      >
        <svg className="h-4 w-4 text-slate-500" fill="currentColor" viewBox="0 0 20 20">
          <path d="M10 6a2 2 0 1 1 0-4 2 2 0 0 1 0 4ZM10 12a2 2 0 1 1 0-4 2 2 0 0 1 0 4ZM10 18a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-8 z-20 min-w-[140px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
          <button
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
            onClick={() => { setOpen(false); onOpen(); }}
          >
            {t('actions.open')}
          </button>
          <button
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50"
            onClick={() => { setOpen(false); onDuplicate(); }}
          >
            {t('actions.duplicate')}
          </button>
          <button
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50"
            onClick={() => { setOpen(false); onDelete(); }}
          >
            {t('actions.delete')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function ProposalsPage() {
  const t = useTranslations('proposals');
  const router = useRouter();
  const searchParams = useSearchParams();

  const statusParam = (searchParams.get('status') as StatusFilter) || 'all';

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [stats, setStats] = useState<ProposalStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<string | null>(null);

  const setStatusFilter = (status: StatusFilter) => {
    const params = new URLSearchParams(searchParams.toString());
    if (status === 'all') {
      params.delete('status');
    } else {
      params.set('status', status);
    }
    router.replace(`/proposals?${params.toString()}`);
  };

  const loadData = useCallback(async (searchQuery?: string, statusFilter?: StatusFilter) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set('search', searchQuery);
      if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter);
      params.set('sort', 'recent');
      params.set('limit', '50');

      const [proposalsRes, statsRes] = await Promise.all([
        apiClient.get<{ proposals: Proposal[] }>(`/proposals?${params.toString()}`),
        apiClient.get<ProposalStats>('/proposals/stats'),
      ]);
      setProposals(proposalsRes.proposals);
      setStats(statsRes);
    } catch {
      // Empty state will show
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(search || undefined, statusParam);
  }, [loadData, statusParam]); // eslint-disable-line react-hooks/exhaustive-deps

  const user = getUser();
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';
  useRealtime(realtimeChannel, (msg) => {
    if (
      msg.type === 'proposal.viewed' ||
      msg.type === 'proposal.accepted' ||
      msg.type === 'proposal.rejected'
    ) {
      loadData(search || undefined, statusParam);
    }
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadData(value, statusParam);
    }, 250);
  };

  const handleDuplicate = async (proposalId: string) => {
    setDuplicating(proposalId);
    try {
      const result = await apiClient.post<{ proposalId: string }>(`/proposals/${proposalId}/duplicate`, {});
      router.push(`/proposals/${result.proposalId}`);
    } catch {
      toast.error(t('actions.duplicate'));
    } finally {
      setDuplicating(null);
    }
  };

  const handleDelete = async (proposalId: string) => {
    try {
      await apiClient.delete(`/proposals/${proposalId}`);
      setProposals((prev) => prev.filter((p) => p.proposalId !== proposalId));
      setDeleteConfirm(null);
    } catch {
      toast.error(t('actions.delete'));
    }
  };

  const filterKeys: { key: StatusFilter; labelKey: string }[] = [
    { key: 'all', labelKey: 'filters.all' },
    { key: 'draft', labelKey: 'filters.draft' },
    { key: 'sent', labelKey: 'filters.sent' },
    { key: 'viewed', labelKey: 'filters.viewed' },
    { key: 'accepted', labelKey: 'filters.accepted' },
    { key: 'rejected', labelKey: 'filters.rejected' },
  ];

  const getFilterCount = (key: StatusFilter): number | undefined => {
    if (!stats) return undefined;
    if (key === 'all') return stats.total;
    return stats[key];
  };

  return (
    <section className="flex h-full flex-col p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Typography variant="h1">{t('title')}</Typography>
        <Button size="sm" onClick={() => router.push('/proposals/new')}>
          {t('newProposal')}
        </Button>
      </div>

      {/* Usage count banner */}
      {stats !== null && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <Typography variant="bodyXs" className="text-slate-500">
            {stats.total} {stats.total === 1 ? 'proposal' : 'proposals'} total
          </Typography>
        </div>
      )}

      {/* Filters + Search */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {filterKeys.map(({ key, labelKey }) => {
            const count = getFilterCount(key);
            const isActive = statusParam === key;
            return (
              <button
                key={key}
                onClick={() => setStatusFilter(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-accent-500 bg-accent-50 text-accent-600'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
                )}
              >
                {t(labelKey)}
                {count !== undefined && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-xs font-medium leading-none',
                      isActive ? 'bg-accent-100 text-accent-700' : 'bg-slate-100 text-slate-500',
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="sm:w-64">
          <Input
            placeholder={t('searchPlaceholder')}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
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
        <Card className="flex-1 p-12 text-center">
          {search || statusParam !== 'all' ? (
            <>
              <Typography variant="h3" className="text-slate-400">
                {t('noResults')}
              </Typography>
            </>
          ) : (
            <>
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent-50">
                <svg className="h-8 w-8 text-accent-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
                </svg>
              </div>
              <Typography variant="h2" className="mb-2">
                {t('emptyState.title')}
              </Typography>
              <Typography variant="bodySm" className="mb-8 text-slate-500">
                {t('emptyState.description')}
              </Typography>
              <div className="mx-auto grid max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
                {(['service', 'project', 'retainer'] as const).map((tpl) => (
                  <button
                    key={tpl}
                    onClick={() => router.push(`/proposals/new?template=${tpl}`)}
                    className="rounded-lg border border-slate-200 p-4 text-left transition-colors hover:border-accent-300 hover:bg-accent-50"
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
              <Button className="mt-6" onClick={() => router.push('/proposals/new')}>
                {t('newProposal')}
              </Button>
            </>
          )}
        </Card>
      )}

      {/* Proposals list */}
      {!loading && proposals.length > 0 && (
        <div className="space-y-3">
          {proposals.map((proposal) => (
            <Card
              key={proposal.proposalId}
              className="cursor-pointer p-4 transition-colors hover:border-slate-300 hover:shadow-raised"
              onClick={() => router.push(`/proposals/${proposal.proposalId}`)}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Typography variant="h5" truncate className="text-slate-900">
                      {proposal.title}
                    </Typography>
                    <StatusBadge status={proposal.status} t={t} />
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
                    <Typography variant="bodyXs" className="font-medium text-slate-700">
                      {t('card.value')}: {formatCurrency(proposal.pricing.totalCents)}
                    </Typography>
                    {proposal.viewCount > 0 && (
                      <Typography variant="bodyXs" className="text-slate-500">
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
                  <Typography variant="bodyXs" className="mt-1 text-slate-400">
                    {format(new Date(proposal.createdAt), 'MMM d, yyyy')}
                  </Typography>
                </div>
                <ActionsMenu
                  proposal={proposal}
                  t={t}
                  onOpen={() => router.push(`/proposals/${proposal.proposalId}`)}
                  onDuplicate={() => handleDuplicate(proposal.proposalId)}
                  onDelete={() => setDeleteConfirm(proposal.proposalId)}
                />
              </div>
              {duplicating === proposal.proposalId && (
                <div className="mt-2 text-xs text-slate-400">{t('actions.duplicate')}...</div>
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
            className="w-full max-w-sm p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <Typography variant="h3" className="mb-2">
              {t('deleteConfirm')}
            </Typography>
            <Typography variant="bodySm" className="mb-6 text-slate-500">
              {t('deleteConfirmDesc')}
            </Typography>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" size="sm" onClick={() => setDeleteConfirm(null)}>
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
