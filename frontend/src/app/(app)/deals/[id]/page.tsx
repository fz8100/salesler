'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Input from '@/components/Input';
import DealTimeline from './DealTimeline';

interface Deal {
  dealId: string;
  name: string;
  value: number;
  stage: string;
  stageName: string;
  contactId?: string;
  contactName?: string;
  companyId?: string;
  companyName?: string;
  closeDate?: string;
  notes?: string;
  tags: string[];
  source: string;
  status: 'open' | 'won' | 'lost';
  daysInStage: number;
  createdAt: string;
  updatedAt: string;
}

interface PipelineStage {
  id: string;
  name: string;
  color: string;
  order: number;
  isTerminal: boolean;
  terminalType: 'won' | 'lost' | null;
}

// eslint-disable-next-line no-restricted-syntax
const FALLBACK_STAGE_COLOR = '#94a3b8';

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const t = useTranslations('deals.detail');

  const [deal, setDeal] = useState<Deal | null>(null);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [showWonLost, setShowWonLost] = useState<'won' | 'lost' | null>(null);
  const [wonLostReason, setWonLostReason] = useState('');
  const [closingDeal, setClosingDeal] = useState(false);

  // Edit state
  const [editName, setEditName] = useState('');
  const [editValue, setEditValue] = useState(0);
  const [editStage, setEditStage] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editCloseDate, setEditCloseDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const loadDeal = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dealRes, stagesRes] = await Promise.all([
        apiClient.get<Deal>(`/deals/${id}`),
        apiClient.get<{ stages: PipelineStage[] }>('/deals/stages/list'),
      ]);
      setDeal(dealRes);
      setStages(stagesRes.stages.sort((a, b) => a.order - b.order));
    } catch {
      setError(t('errors.notFound'));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useEffect(() => {
    loadDeal();
  }, [loadDeal]);

  const startEditing = () => {
    if (!deal) return;
    setEditName(deal.name);
    setEditValue(deal.value);
    setEditStage(deal.stage);
    setEditContactName(deal.contactName ?? '');
    setEditCompanyName(deal.companyName ?? '');
    setEditCloseDate(deal.closeDate ?? '');
    setEditNotes(deal.notes ?? '');
    setEditing(true);
  };

  const handleSave = async () => {
    if (!deal) return;
    setSaving(true);
    setSaveSuccess('');
    try {
      await apiClient.patch(`/deals/${id}`, {
        name: editName,
        value: editValue,
        stage: editStage,
        contactName: editContactName || undefined,
        companyName: editCompanyName || undefined,
        closeDate: editCloseDate || undefined,
        notes: editNotes || undefined,
      });
      setEditing(false);
      setSaveSuccess(t('saveSuccess'));
      setTimeout(() => setSaveSuccess(''), 3000);
      loadDeal();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setSaving(false);
    }
  };

  const handleClose = async () => {
    if (!showWonLost) return;
    setClosingDeal(true);
    try {
      await apiClient.post(`/deals/${id}/close`, {
        result: showWonLost,
        reason: wonLostReason || undefined,
      });
      setShowWonLost(null);
      setWonLostReason('');
      loadDeal();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setClosingDeal(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(t('confirmDelete'))) return;
    try {
      await apiClient.delete(`/deals/${id}`);
      router.push('/pipeline');
    } catch {
      setError(t('errors.generic'));
    }
  };

  const formatValue = (cents: number) => {
    if (cents === 0) return '$0';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
    }).format(cents / 100);
  };

  if (loading) {
    return (
      <section className="p-6">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-100" />
        <div className="mt-6 h-32 animate-pulse rounded-xl bg-slate-100" />
        <div className="mt-4 h-48 animate-pulse rounded-xl bg-slate-100" />
      </section>
    );
  }

  if (error && !deal) {
    return (
      <section className="p-6">
        <button
          onClick={() => router.push('/pipeline')}
          className="mb-4 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
          {t('backToPipeline')}
        </button>
        <Card className="p-12 text-center">
          <Typography variant="h3" className="text-slate-400">{error}</Typography>
        </Card>
      </section>
    );
  }

  if (!deal) return null;

  const currentStage = stages.find((s) => s.id === deal.stage);

  return (
    <section className="p-6">
      {/* Back */}
      <button
        onClick={() => router.push('/pipeline')}
        className="mb-4 flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
        </svg>
        {t('backToPipeline')}
      </button>

      {saveSuccess && (
        <div className="mb-4 rounded border border-green-200 bg-green-50 p-3">
          <Typography variant="bodySm" className="text-green-600">{saveSuccess}</Typography>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">{error}</Typography>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main */}
        <div className="lg:col-span-2">
          {/* Header */}
          <Card className="p-6">
            <div className="flex items-start justify-between">
              <div>
                <Typography variant="h2">{deal.name}</Typography>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <span
                    className="inline-block rounded-full px-2.5 py-1 text-white"
                    style={{ backgroundColor: currentStage?.color ?? FALLBACK_STAGE_COLOR }}
                  >
                    <Typography variant="bodyXs" as="span" className="font-medium text-white">{deal.stageName}</Typography>
                  </span>
                  <Typography variant="h3" className="text-accent-600">
                    {formatValue(deal.value)}
                  </Typography>
                  {deal.status !== 'open' && (
                    <Typography
                      variant="bodyXs"
                      as="span"
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        deal.status === 'won'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {deal.status.toUpperCase()}
                    </Typography>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {deal.status === 'open' && !editing && (
                  <>
                    <Button variant="secondary" size="sm" onClick={startEditing}>
                      {t('editButton')}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="text-green-600"
                      onClick={() => setShowWonLost('won')}
                    >
                      {t('markWon')}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="text-red-600"
                      onClick={() => setShowWonLost('lost')}
                    >
                      {t('markLost')}
                    </Button>
                  </>
                )}
                <Button variant="danger" size="sm" onClick={handleDelete}>
                  {t('deleteButton')}
                </Button>
              </div>
            </div>
          </Card>

          {/* Edit form */}
          {editing && (
            <Card className="mt-4 p-6">
              <div className="space-y-3">
                <div>
                  <Typography variant="label" as="label" className="mb-1 block">Deal name</Typography>
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Value (cents)</Typography>
                    <Input type="number" min={0} value={editValue} onChange={(e) => setEditValue(Number(e.target.value))} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Stage</Typography>
                    <select
                      value={editStage}
                      onChange={(e) => setEditStage(e.target.value)}
                      className="h-10 w-full rounded border border-slate-300 bg-white px-3 text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                    >
                      {stages.filter((s) => !s.isTerminal).map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Contact name</Typography>
                    <Input value={editContactName} onChange={(e) => setEditContactName(e.target.value)} />
                  </div>
                  <div>
                    <Typography variant="label" as="label" className="mb-1 block">Company name</Typography>
                    <Input value={editCompanyName} onChange={(e) => setEditCompanyName(e.target.value)} />
                  </div>
                </div>
                <div>
                  <Typography variant="label" as="label" className="mb-1 block">Close date</Typography>
                  <Input type="date" value={editCloseDate} onChange={(e) => setEditCloseDate(e.target.value)} />
                </div>
                <div>
                  <Typography variant="label" as="label" className="mb-1 block">Notes</Typography>
                  <textarea
                    rows={3}
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                  <Button loading={saving} onClick={handleSave}>Save</Button>
                </div>
              </div>
            </Card>
          )}

          {/* Notes */}
          <Card className="mt-4 p-6">
            <Typography variant="h4" className="mb-3">{t('notes.title')}</Typography>
            {deal.notes ? (
              <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-600">
                {deal.notes}
              </Typography>
            ) : (
              <Typography variant="bodySm" className="text-slate-400">
                {t('notes.empty')}
              </Typography>
            )}
          </Card>

          {/* Timeline */}
          <DealTimeline dealId={id} />
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card className="p-4">
            <Typography variant="h5" className="mb-3">{t('info.title')}</Typography>
            <dl className="space-y-2">
              {deal.contactName && (
                <div>
                  <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.contact')}</Typography></dt>
                  <dd>
                    {deal.contactId ? (
                      <button
                        onClick={() => router.push(`/contacts/${deal.contactId}`)}
                        className="text-accent-600 hover:underline"
                      >
                        <Typography variant="bodySm" as="span" className="font-medium">{deal.contactName}</Typography>
                      </button>
                    ) : (
                      <Typography variant="bodySm" as="span" className="font-medium">{deal.contactName}</Typography>
                    )}
                  </dd>
                </div>
              )}
              {deal.companyName && (
                <div>
                  <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.company')}</Typography></dt>
                  <dd><Typography variant="bodySm" as="span" className="font-medium">{deal.companyName}</Typography></dd>
                </div>
              )}
              {deal.closeDate && (
                <div>
                  <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.closeDate')}</Typography></dt>
                  <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.closeDate).toLocaleDateString()}</Typography></dd>
                </div>
              )}
              <div>
                <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.status')}</Typography></dt>
                <dd><Typography variant="bodySm" as="span" className="font-medium capitalize">{deal.status}</Typography></dd>
              </div>
              <div>
                <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.source')}</Typography></dt>
                <dd><Typography variant="bodySm" as="span" className="font-medium capitalize">{deal.source.replace(/_/g, ' ')}</Typography></dd>
              </div>
              <div className="border-t border-slate-100 pt-2">
                <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.created')}</Typography></dt>
                <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.createdAt).toLocaleDateString()}</Typography></dd>
              </div>
              <div>
                <dt><Typography variant="bodySm" as="span" className="text-slate-500">{t('info.updated')}</Typography></dt>
                <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.updatedAt).toLocaleDateString()}</Typography></dd>
              </div>
            </dl>
          </Card>

          <Card className="p-4">
            <Typography variant="h5" className="mb-3">{t('tags')}</Typography>
            {deal.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {deal.tags.map((tag) => (
                  <Typography
                    key={tag}
                    variant="bodyXs"
                    as="span"
                    className="inline-block rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600"
                  >
                    {tag}
                  </Typography>
                ))}
              </div>
            ) : (
              <Typography variant="bodySm" className="text-slate-400">
                {t('noTags')}
              </Typography>
            )}
          </Card>

          {/* Proposals placeholder */}
          <Card className="p-4">
            <Typography variant="h5" className="mb-3">{t('proposals.title')}</Typography>
            <Typography variant="bodySm" className="text-slate-400">
              {t('proposals.empty')}
            </Typography>
          </Card>
        </div>
      </div>

      {/* Won/Lost Modal */}
      {showWonLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <Typography variant="h3" className="mb-4">
              {showWonLost === 'won' ? t('wonLostModal.wonTitle') : t('wonLostModal.lostTitle')}
            </Typography>
            <div>
              <Typography variant="label" as="label" className="mb-1 block">
                {t('wonLostModal.reasonLabel')}
              </Typography>
              <textarea
                rows={3}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                placeholder={t('wonLostModal.reasonPlaceholder')}
                value={wonLostReason}
                onChange={(e) => setWonLostReason(e.target.value)}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowWonLost(null)}>Cancel</Button>
              <Button
                variant={showWonLost === 'won' ? 'primary' : 'danger'}
                loading={closingDeal}
                onClick={handleClose}
              >
                {closingDeal ? t('wonLostModal.submitting') : t('wonLostModal.submit')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
