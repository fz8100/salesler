/* eslint-disable no-restricted-syntax */
'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  Sparkles,
  Pencil,
  Trophy,
  ThumbsDown,
  Trash2,
  AlertTriangle,
  FileText,
  Tag,
  Bot,
  User,
  Building2,
  CalendarDays,
  Activity,
  Clock,
  Info,
} from 'lucide-react';
import {
  useGetDealQuery,
  useListStagesQuery,
  useUpdateDealMutation,
  useCloseDealMutation,
  useMarkNotDealMutation,
  useDeleteDealMutation,
  useSnoozeDealMutation,
  useLazyGetDealEmailContextQuery,
} from '@/store/api/dealsApi';
import { useAppSelector } from '@/store/hooks';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import Tabs, { type Tab } from '@/components/Tabs';
import EmptyState from '@/components/EmptyState';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { InlineEditText, InlineEditNumber, InlineEditSelect } from '@/components/InlineEdit';
import DealTimeline from './DealTimeline';
import DealMeetings from './DealMeetings';
import VoiceMemoList from './VoiceMemoList';
import DraftFollowupModal from './DraftFollowupModal';

// eslint-disable-next-line no-restricted-syntax
const FALLBACK_STAGE_COLOR = '#94a3b8';

export default function DealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAppSelector((s) => s.auth.user);
  const router = useRouter();
  const t = useTranslations('deals.detail');

  const { data: deal, isLoading, isError, refetch: refetchDeal } = useGetDealQuery(id);
  const { data: stagesData } = useListStagesQuery();

  useSetPageHeader({
    title: deal?.name ?? t('title'),
    showBackButton: true,
    onBack: () => router.push('/pipeline'),
    backLabel: t('backToPipeline'),
  });
  const [updateDeal] = useUpdateDealMutation();
  const [closeDeal] = useCloseDealMutation();
  const [markNotDeal] = useMarkNotDealMutation();
  const [deleteDeal] = useDeleteDealMutation();
  const [snoozeDeal] = useSnoozeDealMutation();
  const [fetchEmailContext] = useLazyGetDealEmailContextQuery();

  const stages = stagesData?.stages.slice().sort((a, b) => a.order - b.order) ?? [];

  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [showWonLost, setShowWonLost] = useState<'won' | 'lost' | null>(null);
  const [wonLostReason, setWonLostReason] = useState('');
  const [closingDeal, setClosingDeal] = useState(false);
  const [showNotDealModal, setShowNotDealModal] = useState(false);
  const [showSnoozePicker, setShowSnoozePicker] = useState(false);
  const [showDraftModal, setShowDraftModal] = useState(false);
  const [notDealReason, setNotDealReason] = useState('');
  const [markingNotDeal, setMarkingNotDeal] = useState(false);
  const [emailContext, setEmailContext] = useState<{
    threadId?: string;
    replyToEmail?: string;
    replySubject?: string;
    fromEmail?: string;
    inReplyTo?: string;
  }>({});
  const [activeTab, setActiveTab] = useState('details');
  const [confirmAction, setConfirmAction] = useState<string | null>(null);

  // Edit state
  const [editName, setEditName] = useState('');
  const [editValue, setEditValue] = useState(0);
  const [editStage, setEditStage] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editCompanyName, setEditCompanyName] = useState('');
  const [editCloseDate, setEditCloseDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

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
      await updateDeal({
        id,
        body: {
          name: editName,
          value: editValue,
          stage: editStage,
          contactName: editContactName || undefined,
          companyName: editCompanyName || undefined,
          closeDate: editCloseDate || undefined,
          notes: editNotes || undefined,
        },
      }).unwrap();
      setEditing(false);
      setSaveSuccess(t('saveSuccess'));
      setTimeout(() => setSaveSuccess(''), 3000);
    } catch {
      setError(t('errors.generic'));
      // M-11: Refetch deal data on PATCH failure to restore UI to server state
      refetchDeal();
    } finally {
      setSaving(false);
    }
  };

  const handleClose = async () => {
    if (!showWonLost) return;
    setClosingDeal(true);
    try {
      await closeDeal({
        id,
        result: showWonLost,
        reason: wonLostReason || undefined,
      }).unwrap();
      setShowWonLost(null);
      setWonLostReason('');
    } catch {
      setError(t('errors.generic'));
    } finally {
      setClosingDeal(false);
    }
  };

  const handleMarkNotDeal = async () => {
    setMarkingNotDeal(true);
    try {
      await markNotDeal({
        id,
        reason: notDealReason || undefined,
      }).unwrap();
      setShowNotDealModal(false);
      setNotDealReason('');
    } catch {
      setError(t('errors.generic'));
    } finally {
      setMarkingNotDeal(false);
    }
  };

  const handleDeleteClick = () => {
    setConfirmAction('delete');
  };

  const handleDeleteConfirm = async () => {
    setConfirmAction(null);
    try {
      await deleteDeal(id).unwrap();
      router.push('/pipeline');
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleSnooze = async (date: string) => {
    try {
      await snoozeDeal({ id, until: new Date(date).toISOString() }).unwrap();
      setShowSnoozePicker(false);
      refetchDeal();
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

  // Quick inline save handler
  const handleInlineSave = async (patch: Record<string, unknown>) => {
    try {
      await updateDeal({ id, body: patch }).unwrap();
    } catch {
      setError(t('errors.generic'));
      refetchDeal();
    }
  };

  // Health indicator: green <7d, amber 7-21d, red >21d
  const getDealHealthColor = (daysInStage?: number) => {
    if (!daysInStage) return '#10b981';
    if (daysInStage <= 7) return '#10b981';
    if (daysInStage <= 21) return '#f59e0b';
    return '#ef4444';
  };

  if (isLoading) {
    return (
      <section className="p-6">
        <div className="h-6 w-32 animate-shimmer rounded bg-slate-100" />
        <div className="mt-6 h-32 animate-shimmer rounded-xl bg-slate-100" />
        <div className="mt-4 h-48 animate-shimmer rounded-xl bg-slate-100" />
      </section>
    );
  }

  if (isError && !deal) {
    return (
      <section className="p-6">
        <Card padding="lg" className="text-center">
          <Typography variant="h3" className="text-slate-400">{t('errors.notFound')}</Typography>
        </Card>
      </section>
    );
  }

  if (!deal) return null;

  const currentStage = stages.find((s) => s.id === deal.stage);

  const mainTabs: Tab[] = [
    { label: t('notes.title'), value: 'details', icon: <FileText className="h-4 w-4" /> },
    { label: t('timeline.title'), value: 'timeline', icon: <Activity className="h-4 w-4" /> },
  ];

  return (
    <section className="p-6">
      {saveSuccess && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3">
          <Typography variant="bodySm" className="text-green-600">{saveSuccess}</Typography>
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">{error}</Typography>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main */}
        <div className="lg:col-span-2">
          {/* Header */}
          <Card padding="none" className="rounded-xl">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    {/* Health indicator dot */}
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: getDealHealthColor(deal.daysInStage) }}
                      title={`${deal.daysInStage ?? 0} days in stage`}
                    />
                    {deal.status === 'open' && !editing ? (
                      <InlineEditText
                        value={deal.name}
                        onSave={(name) => handleInlineSave({ name })}
                        className="text-lg font-semibold text-slate-900"
                      />
                    ) : (
                      <CardTitle>{deal.name}</CardTitle>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {deal.status === 'open' && !editing ? (
                      <InlineEditSelect
                        value={deal.stage}
                        options={stages.filter((s) => !s.isTerminal).map((s) => ({ value: s.id, label: s.name }))}
                        onSave={(stage) => handleInlineSave({ stage })}
                        displayValue={deal.stageName}
                        className="inline-flex items-center rounded-full px-2.5 py-1 text-sm font-medium text-white border-0"
                      />
                    ) : (
                      <Badge
                        size="lg"
                        className="border-0 text-white"
                        style={{ backgroundColor: currentStage?.color ?? FALLBACK_STAGE_COLOR }}
                      >
                        {deal.stageName}
                      </Badge>
                    )}
                    {deal.source === 'auto_email' && (
                      <Badge variant="primary" size="md" icon={<Sparkles className="h-3 w-3" />}>
                        {t('ai.badge')}
                      </Badge>
                    )}
                    {deal.status === 'open' && !editing ? (
                      <InlineEditNumber
                        value={deal.value}
                        onSave={(value) => handleInlineSave({ value })}
                        formatDisplay={formatValue}
                        className="text-xl font-bold text-accent-600"
                      />
                    ) : (
                      <Typography variant="h3" className="text-accent-600">
                        {formatValue(deal.value)}
                      </Typography>
                    )}
                    {deal.status !== 'open' && (
                      <Badge
                        variant={deal.status === 'won' ? 'success' : 'danger'}
                        size="md"
                      >
                        {deal.status.toUpperCase()}
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {deal.status === 'open' && !editing && (
                    <>
                      <Button variant="secondary" size="sm" onClick={startEditing} className="transition-all duration-200">
                        <Pencil className="h-3.5 w-3.5" />
                        {t('editButton')}
                      </Button>
                      <div className="relative">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="transition-all duration-200"
                          onClick={() => setShowSnoozePicker(!showSnoozePicker)}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Snooze
                        </Button>
                        {showSnoozePicker && (
                          <div className="absolute top-full right-0 z-10 mt-1 rounded-lg border bg-white p-3 shadow-lg">
                            <input
                              type="date"
                              min={new Date().toISOString().split('T')[0]}
                              onChange={(e) => handleSnooze(e.target.value)}
                              className="rounded border px-2 py-1 text-sm"
                            />
                          </div>
                        )}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="text-green-600 transition-all duration-200"
                        onClick={() => setShowWonLost('won')}
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        {t('markWon')}
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="text-red-600 transition-all duration-200"
                        onClick={() => setShowWonLost('lost')}
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                        {t('markLost')}
                      </Button>
                      {deal.source === 'auto_email' && !deal.userArchived && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="text-amber-600 transition-all duration-200"
                          onClick={() => setShowNotDealModal(true)}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {t('ai.notADeal')}
                        </Button>
                      )}
                    </>
                  )}
                  <Button variant="danger" size="sm" onClick={handleDeleteClick} className="transition-all duration-200">
                    <Trash2 className="h-3.5 w-3.5" />
                    {t('deleteButton')}
                  </Button>
                </div>
              </div>
            </CardHeader>
          </Card>

          {/* L-13: Inline delete confirmation */}
          {confirmAction === 'delete' && (
            <div className="mt-3 flex items-center gap-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-700">
                {t('confirmDelete')}
              </Typography>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirmAction(null)}>
                  {t('confirmNo')}
                </Button>
                <Button variant="danger" size="sm" onClick={handleDeleteConfirm}>
                  {t('confirmYes')}
                </Button>
              </div>
            </div>
          )}

          {/* Edit form */}
          {editing && (
            <Card padding="none" className="mt-4 rounded-xl">
              <CardContent>
                <div className="space-y-3">
                  <Input
                    label={t('form.dealName')}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label={t('form.value')}
                      type="number"
                      min={0}
                      value={editValue}
                      onChange={(e) => setEditValue(Number(e.target.value))}
                    />
                    <div>
                      <Typography variant="label" as="label" className="mb-1.5 block">{t('form.stage')}</Typography>
                      <select
                        value={editStage}
                        onChange={(e) => setEditStage(e.target.value)}
                        className="h-12 min-h-[48px] w-full rounded-lg border-2 border-slate-300 bg-white px-3 text-sm transition-all duration-200 hover:border-accent-400 focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
                      >
                        {stages.filter((s) => !s.isTerminal).map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label={t('form.contactName')}
                      leftIcon={<User className="h-4 w-4" />}
                      value={editContactName}
                      onChange={(e) => setEditContactName(e.target.value)}
                    />
                    <Input
                      label={t('form.companyName')}
                      leftIcon={<Building2 className="h-4 w-4" />}
                      value={editCompanyName}
                      onChange={(e) => setEditCompanyName(e.target.value)}
                    />
                  </div>
                  <Input
                    label={t('form.closeDate')}
                    leftIcon={<CalendarDays className="h-4 w-4" />}
                    type="date"
                    value={editCloseDate}
                    onChange={(e) => setEditCloseDate(e.target.value)}
                  />
                  <div>
                    <Typography variant="label" as="label" className="mb-1.5 block">{t('form.notes')}</Typography>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm placeholder-slate-400 transition-all duration-200 hover:border-accent-400 focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Button variant="secondary" onClick={() => setEditing(false)} className="transition-all duration-200">{t('form.cancel')}</Button>
                    <Button loading={saving} onClick={handleSave} className="transition-all duration-200">{t('form.save')}</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Tabs for Notes / Voice Memos / Timeline */}
          <div className="mt-4">
            <Tabs tabs={mainTabs} value={activeTab} onChange={setActiveTab} variant="underline" />
          </div>

          {activeTab === 'details' && (
            <>
              {/* Notes */}
              <Card padding="none" className="mt-4 rounded-xl">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4 text-slate-400" />
                    {t('notes.title')}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {deal.notes ? (
                    <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-600">
                      {deal.notes}
                    </Typography>
                  ) : (
                    <EmptyState
                      icon={<FileText className="h-6 w-6" />}
                      title={t('notes.empty')}
                      className="py-8"
                    />
                  )}
                </CardContent>
              </Card>

              {/* Voice Memos */}
              <VoiceMemoList dealId={id} workspaceId={user?.workspaceId ?? ''} />
            </>
          )}

          {activeTab === 'timeline' && (
            <DealTimeline dealId={id} />
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <Card padding="none" className="rounded-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Info className="h-4 w-4 text-slate-400" />
                {t('info.title')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3">
                {deal.contactName && (
                  <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                    <User className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                    <div>
                      <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.contact')}</Typography></dt>
                      <dd>
                        {deal.contactId ? (
                          <button
                            onClick={() => router.push(`/contacts/${deal.contactId}`)}
                            className="text-accent-600 transition-all duration-200 hover:underline"
                          >
                            <Typography variant="bodySm" as="span" className="font-medium">{deal.contactName}</Typography>
                          </button>
                        ) : (
                          <Typography variant="bodySm" as="span" className="font-medium">{deal.contactName}</Typography>
                        )}
                      </dd>
                    </div>
                  </div>
                )}
                {deal.companyName && (
                  <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                    <Building2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                    <div>
                      <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.company')}</Typography></dt>
                      <dd><Typography variant="bodySm" as="span" className="font-medium">{deal.companyName}</Typography></dd>
                    </div>
                  </div>
                )}
                {deal.closeDate && (
                  <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                    <CalendarDays className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                    <div>
                      <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.closeDate')}</Typography></dt>
                      <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.closeDate).toLocaleDateString()}</Typography></dd>
                    </div>
                  </div>
                )}
                <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                  <Activity className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                  <div>
                    <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.status')}</Typography></dt>
                    <dd><Typography variant="bodySm" as="span" className="font-medium capitalize">{deal.status}</Typography></dd>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                  <Sparkles className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                  <div>
                    <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.source')}</Typography></dt>
                    <dd>
                      <Typography variant="bodySm" as="span" className="font-medium capitalize">
                        {deal.source === 'auto_email' ? t('ai.sourceLabel') : deal.source.replace(/_/g, ' ')}
                      </Typography>
                    </dd>
                  </div>
                </div>
                {deal.source === 'auto_email' && deal.sourceClassifierConfidence !== undefined && (
                  <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                    <Bot className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                    <div>
                      <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('ai.confidenceLabel')}</Typography></dt>
                      <dd>
                        <Typography variant="bodySm" as="span" className="font-medium">
                          {Math.round(deal.sourceClassifierConfidence * 100)}%
                        </Typography>
                      </dd>
                    </div>
                  </div>
                )}
                {deal.userArchived && (
                  <div className="rounded-xl bg-amber-50 px-3 py-2">
                    <Badge variant="warning" size="md">
                      {t('ai.archivedNotDeal')}
                    </Badge>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-3">
                  <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                    <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                    <div>
                      <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.created')}</Typography></dt>
                      <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.createdAt).toLocaleDateString()}</Typography></dd>
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2 rounded-lg p-2 transition-all duration-200 hover:bg-slate-50">
                  <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                  <div>
                    <dt><Typography variant="bodyXs" as="span" className="text-slate-500">{t('info.updated')}</Typography></dt>
                    <dd><Typography variant="bodySm" as="span" className="font-medium">{new Date(deal.updatedAt).toLocaleDateString()}</Typography></dd>
                  </div>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card padding="none" className="rounded-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Tag className="h-4 w-4 text-slate-400" />
                {t('tags')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {deal.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {deal.tags.map((tag) => (
                    <Badge key={tag} variant="default" size="md">
                      {tag}
                    </Badge>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<Tag className="h-6 w-6" />}
                  title={t('noTags')}
                  className="py-6"
                />
              )}
            </CardContent>
          </Card>

          {/* Proposals placeholder */}
          <Card padding="none" className="rounded-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-4 w-4 text-slate-400" />
                {t('proposals.title')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title={t('proposals.empty')}
                className="py-6"
              />
            </CardContent>
          </Card>

          {/* S17.04: Meetings linked to this deal */}
          <DealMeetings dealId={id} />

          {/* AI Assistant */}
          <Card padding="none" className="rounded-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-violet-500" />
                {t('ai.assistantTitle')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Button
                variant="secondary"
                size="sm"
                className="w-full border-2 transition-all duration-200"
                onClick={async () => {
                  try {
                    const ctx = await fetchEmailContext(id).unwrap();
                    if (ctx.hasEmailContext) {
                      setEmailContext({
                        threadId: ctx.threadId,
                        replyToEmail: ctx.replyToEmail,
                        replySubject: ctx.replySubject,
                        fromEmail: ctx.fromEmail,
                        inReplyTo: ctx.inReplyTo,
                      });
                    }
                  } catch {
                    // Proceed without email context — modal still works for copy-only
                  }
                  setShowDraftModal(true);
                }}
              >
                <Bot className="h-4 w-4" />
                {t('ai.draftFollowup')}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Not a Deal Modal */}
      {showNotDealModal && (
        <ResponsiveDialog open onClose={() => setShowNotDealModal(false)} ariaLabel="Mark as not a deal" maxWidth="max-w-sm">
          <div className="p-6">
            <Typography variant="h3" className="mb-2">{t('ai.notADealModal.title')}</Typography>
            <Typography variant="bodySm" className="mb-4 text-slate-500">
              {t('ai.notADealModal.description')}
            </Typography>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('ai.notADealModal.reasonLabel')}
              </Typography>
              <textarea
                rows={3}
                className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm placeholder-slate-400 transition-all duration-200 hover:border-accent-400 focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
                placeholder={t('ai.notADealModal.reasonPlaceholder')}
                value={notDealReason}
                onChange={(e) => setNotDealReason(e.target.value)}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowNotDealModal(false)} className="transition-all duration-200">
                {t('ai.notADealModal.cancel')}
              </Button>
              <Button variant="danger" loading={markingNotDeal} onClick={handleMarkNotDeal} className="transition-all duration-200">
                {markingNotDeal ? t('ai.notADealModal.submitting') : t('ai.notADealModal.confirm')}
              </Button>
            </div>
          </div>
        </ResponsiveDialog>
      )}

      {/* Won/Lost Modal */}
      {showWonLost && (
        <ResponsiveDialog open onClose={() => setShowWonLost(null)} ariaLabel="Close deal" maxWidth="max-w-sm">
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
                className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm placeholder-slate-400 transition-all duration-200 hover:border-accent-400 focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
                placeholder={t('wonLostModal.reasonPlaceholder')}
                value={wonLostReason}
                onChange={(e) => setWonLostReason(e.target.value)}
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setShowWonLost(null)} className="transition-all duration-200">{t('wonLostModal.cancel')}</Button>
              <Button
                variant={showWonLost === 'won' ? 'primary' : 'danger'}
                loading={closingDeal}
                onClick={handleClose}
                className="transition-all duration-200"
              >
                {closingDeal ? t('wonLostModal.submitting') : t('wonLostModal.submit')}
              </Button>
            </div>
          </div>
        </ResponsiveDialog>
      )}

      {/* AI Draft Follow-up Modal */}
      {showDraftModal && (
        <DraftFollowupModal
          dealId={id}
          dealName={deal.name}
          contactName={deal.contactName}
          threadId={emailContext.threadId}
          replyToEmail={emailContext.replyToEmail}
          replySubject={emailContext.replySubject}
          fromEmail={emailContext.fromEmail}
          inReplyTo={emailContext.inReplyTo}
          onClose={() => {
            setShowDraftModal(false);
            setEmailContext({});
          }}
          onSent={() => refetchDeal()}
        />
      )}
    </section>
  );
}
