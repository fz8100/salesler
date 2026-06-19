/* eslint-disable no-restricted-syntax */
'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  FileText,
  Activity,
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
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Tabs, { type Tab } from '@/components/Tabs';
import DraftFollowupModal from './DraftFollowupModal';
import DealHeader from './DealHeader';
import DealInfoCards from './DealInfoCards';
import DealNotesEditor from './DealNotesEditor';
import DealDangerZone from './DealDangerZone';
import DealTimeline from './DealTimeline';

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
        <Card padding="none" className="p-5 text-center">
          <Typography variant="h3" className="text-slate-400">{t('errors.notFound')}</Typography>
        </Card>
      </section>
    );
  }

  if (!deal) return null;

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
          {/* Header with title, stage, value, actions */}
          <DealHeader
            deal={deal}
            stages={stages}
            t={t}
            formatValue={formatValue}
            getDealHealthColor={getDealHealthColor}
            handleInlineSave={handleInlineSave}
            editing={editing}
            onStartEdit={startEditing}
            showSnoozePicker={showSnoozePicker}
            onToggleSnoozePicker={() => setShowSnoozePicker(!showSnoozePicker)}
            onSnooze={handleSnooze}
            onMarkWon={() => setShowWonLost('won')}
            onMarkLost={() => setShowWonLost('lost')}
            onShowNotDeal={() => setShowNotDealModal(true)}
            onDeleteClick={handleDeleteClick}
            confirmAction={confirmAction}
            onCancelDelete={() => setConfirmAction(null)}
            onConfirmDelete={handleDeleteConfirm}
          />

          {/* Tabs for Notes / Voice Memos / Timeline */}
          <div className="mt-4">
            <Tabs tabs={mainTabs} value={activeTab} onChange={setActiveTab} variant="underline" />
          </div>

          {/* Notes editor + display + voice memos (details tab) */}
          <DealNotesEditor
            deal={deal}
            stages={stages}
            id={id}
            workspaceId={user?.workspaceId ?? ''}
            t={t}
            activeTab={activeTab}
            editing={editing}
            saving={saving}
            editName={editName}
            editValue={editValue}
            editStage={editStage}
            editContactName={editContactName}
            editCompanyName={editCompanyName}
            editCloseDate={editCloseDate}
            editNotes={editNotes}
            setEditName={setEditName}
            setEditValue={setEditValue}
            setEditStage={setEditStage}
            setEditContactName={setEditContactName}
            setEditCompanyName={setEditCompanyName}
            setEditCloseDate={setEditCloseDate}
            setEditNotes={setEditNotes}
            onSave={handleSave}
            onCancel={() => setEditing(false)}
          />

          {activeTab === 'timeline' && (
            <DealTimeline dealId={id} />
          )}
        </div>

        {/* Sidebar */}
        <DealInfoCards
          dealId={id}
          deal={deal}
          t={t}
          router={router}
          onDraftFollowup={async () => {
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
        />
      </div>

      {/* Not a Deal + Won/Lost Modals */}
      <DealDangerZone
        showNotDealModal={showNotDealModal}
        notDealReason={notDealReason}
        onNotDealReasonChange={setNotDealReason}
        onCloseNotDeal={() => setShowNotDealModal(false)}
        markingNotDeal={markingNotDeal}
        onMarkNotDeal={handleMarkNotDeal}
        showWonLost={showWonLost}
        wonLostReason={wonLostReason}
        onWonLostReasonChange={setWonLostReason}
        onCloseWonLost={() => setShowWonLost(null)}
        closingDeal={closingDeal}
        onCloseDeal={handleClose}
        t={t}
      />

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
