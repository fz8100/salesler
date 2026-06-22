'use client';

import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { ArrowLeft, Check, Sparkles, Eye, Copy, Send, AlertTriangle, Download } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import ProposalPdfDocument from '@/components/proposal-pdf/ProposalPdfDocument';

import { useRealtime } from '@/hooks/useRealtime';
import {
  useGetProposalQuery,
  useUpdateProposalSectionMutation,
  useUpdateProposalTitleMutation,
  useSuggestProposalTitleMutation,
  useAiEditSectionMutation,
  useDuplicateProposalMutation,
  proposalsApi,
} from '@/store/api/proposalsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Badge from '@/components/Badge';
import { cn } from '@/lib/cn';

import AiAssistPanel from './AiAssistPanel';
import SendModal from './SendModal';
import PreviewModal from './PreviewModal';
import ProposalSidebar from './ProposalSidebar';
import ProposalSectionEditor from './ProposalSectionEditor';
import { countWords, debounce } from './proposalEditor.helpers';
import type { ProposalSection, ProposalDetail, SaveStatus } from './proposalEditor.types';

const statusBadgeVariant: Record<ProposalDetail['status'], 'default' | 'info' | 'warning' | 'success' | 'danger'> = {
  generating: 'default',
  draft: 'default',
  sent: 'info',
  viewed: 'warning',
  accepted: 'success',
  rejected: 'danger',
};

export default function ProposalEditor({ proposalId }: { proposalId: string }) {
  const t = useTranslations('proposals');
  const router = useRouter();
  const dispatch = useAppDispatch();

  const [sections, setSections] = useState<ProposalSection[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [aiLoading, setAiLoading] = useState(false);
  const [showSend, setShowSend] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [suggestingTitle, setSuggestingTitle] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const sectionsInitialized = useRef(false);

  const user = useAppSelector((s) => s.auth.user);
  const isFreeTier = user?.tier === 'free';
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';

  const [currentStatus, setCurrentStatus] = useState<ProposalDetail['status'] | null>(null);

  const { data: proposalRaw, isLoading: loading } = useGetProposalQuery(proposalId, {
    pollingInterval: currentStatus === 'generating' ? 3000 : 0,
  });

  const activeProposal: ProposalDetail | undefined = proposalRaw as ProposalDetail | undefined;

  useEffect(() => {
    if (activeProposal?.status) {
      setCurrentStatus(activeProposal.status);
    }
  }, [activeProposal?.status]);

  useEffect(() => {
    if (!activeProposal) return;
    setTitleDraft(activeProposal.title);
    const sorted = activeProposal.sections
      ? [...(activeProposal.sections as ProposalSection[])].sort((a, b) => a.order - b.order)
      : [];
    setSections(sorted);
    if (!sectionsInitialized.current && sorted.length > 0) {
      setActiveSectionId(sorted[0].id);
      sectionsInitialized.current = true;
    }
  }, [activeProposal]);

  const [updateSection] = useUpdateProposalSectionMutation();
  const [updateTitle] = useUpdateProposalTitleMutation();
  const [suggestTitle] = useSuggestProposalTitleMutation();
  const [aiEditSection] = useAiEditSectionMutation();
  const [duplicateProposal] = useDuplicateProposalMutation();

  const isReadOnly = activeProposal
    ? ['sent', 'viewed', 'accepted', 'rejected'].includes(activeProposal.status)
    : false;

  useRealtime(realtimeChannel, useCallback((msg) => {
    if (
      (msg.type === 'proposal.viewed' ||
        msg.type === 'proposal.accepted' ||
        msg.type === 'proposal.rejected') &&
      (msg as { proposalId?: string }).proposalId === proposalId
    ) {
      dispatch(proposalsApi.util.invalidateTags([{ type: 'ProposalDetail', id: proposalId }]));
    }

    // Handle streaming sections during generation
    if (msg.type === 'proposal.streaming') {
      const data = msg as unknown as {
        proposalId: string;
        section: ProposalSection;
        sectionIndex: number;
        totalExpected: number;
      };
      if (data.proposalId === proposalId) {
        setSections((prev) => {
          if (prev.some((s) => s.id === data.section.id)) return prev;
          const next = [...prev, data.section].sort((a, b) => a.order - b.order);
          if (!sectionsInitialized.current && next.length > 0) {
            setActiveSectionId(next[0].id);
            sectionsInitialized.current = true;
          }
          return next;
        });
      }
    }

    if (msg.type === 'proposal.generation.complete') {
      const data = msg as unknown as { proposalId: string };
      if (data.proposalId === proposalId) {
        setCurrentStatus('draft');
        dispatch(proposalsApi.util.invalidateTags([{ type: 'ProposalDetail', id: proposalId }]));
      }
    }
  }, [proposalId, dispatch]));

  const debouncedSave = useMemo(
    () =>
      debounce(async (...args: unknown[]) => {
        const [sectionId, content] = args as [string, string];
        setSaveStatus('saving');
        try {
          await updateSection({ proposalId, sectionId, content }).unwrap();
          setSaveStatus('saved');
        } catch {
          setSaveStatus('unsaved');
        }
      }, 2000),
    [proposalId, updateSection],
  );

  const handleContentChange = (sectionId: string, content: string) => {
    setSections((prev) => prev.map((s) => (s.id === sectionId ? { ...s, content } : s)));
    setSaveStatus('unsaved');
    debouncedSave(sectionId, content);
  };

  const handleTitleBlur = async () => {
    setEditingTitle(false);
    if (!activeProposal || titleDraft === activeProposal.title) return;
    try {
      await updateTitle({ id: proposalId, title: titleDraft }).unwrap();
    } catch {
      setTitleDraft(activeProposal.title);
    }
  };

  const handleSuggestTitle = async () => {
    if (!activeProposal) return;
    setSuggestingTitle(true);
    try {
      const result = await suggestTitle({
        dealId: activeProposal.dealId,
        contactName: activeProposal.contactName,
      }).unwrap();
      const firstTitle = result.titles?.[0] ?? result.suggestions?.[0];
      if (firstTitle) {
        setTitleDraft(firstTitle);
      }
    } catch {
      // silent
    } finally {
      setSuggestingTitle(false);
    }
  };

  const handleAiEdit = async (prompt: string) => {
    if (!activeSectionId) return;
    setAiLoading(true);
    try {
      const result = await aiEditSection({
        proposalId,
        sectionId: activeSectionId,
        prompt,
      }).unwrap();
      setSections((prev) =>
        prev.map((s) => (s.id === activeSectionId ? { ...s, content: result.content } : s)),
      );
      setSaveStatus('unsaved');
      debouncedSave(activeSectionId, result.content);
    } catch {
      toast.error(t('editor.aiLoading'));
    } finally {
      setAiLoading(false);
    }
  };

  const handleDuplicate = async () => {
    try {
      const result = await duplicateProposal(proposalId).unwrap();
      router.push(`/proposals/${result.proposalId}`);
    } catch {
      toast.error(t('actions.duplicate'));
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeProposal) return;
    try {
      const blob = await pdf(
        <ProposalPdfDocument
          title={activeProposal.title}
          contactName={activeProposal.contactName}
          contactEmail={activeProposal.contactEmail}
          sections={sections}
          pricing={activeProposal.pricing}
        />,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeProposal.title.replace(/[^a-zA-Z0-9-_ ]/g, '')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to generate PDF');
    }
  };

  const activeSection = sections.find((s) => s.id === activeSectionId) ?? null;
  const totalWords = sections.reduce((sum, s) => sum + countWords(s.content), 0);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-neutral-200 border-t-primary-500" />
      </div>
    );
  }

  if (!activeProposal) {
    return (
      <div className="flex h-full items-center justify-center">
        <Typography variant="h3" className="text-neutral-400">
          {t('noResults')}
        </Typography>
      </div>
    );
  }

  if (activeProposal.status === 'generating' || currentStatus === 'generating') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-neutral-100 border-t-primary-500" />
        <Typography variant="h3">{t('editor.generatingState')}</Typography>
        {sections.length > 0 ? (
          <div className="mt-4 w-full max-w-lg space-y-2">
            {sections.map((section) => (
              <div
                key={section.id}
                className="flex items-center gap-2 rounded-lg border border-neutral-100 bg-white px-3 py-2 text-sm animate-fadeIn"
              >
                <Check className="h-3.5 w-3.5 flex-shrink-0 text-green-500" />
                <span className="truncate text-neutral-700">{section.title}</span>
                <span className="ml-auto text-xs text-neutral-400 capitalize">{section.type.replace(/_/g, ' ')}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3 w-full max-w-lg">
            <div className="h-4 w-3/4 animate-shimmer rounded-xl bg-neutral-200" />
            <div className="h-4 w-1/2 animate-shimmer rounded-xl bg-neutral-200" />
            <div className="h-4 w-2/3 animate-shimmer rounded-xl bg-neutral-200" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {activeProposal.status === 'accepted' && activeProposal.acceptedBy && activeProposal.acceptedAt && (
        <div className="flex items-center gap-2 bg-green-50 px-6 py-2 text-sm text-green-700">
          <Check className="h-4 w-4" />
          {t('editor.acceptedBanner')
            .replace('{name}', activeProposal.acceptedBy)
            .replace('{date}', format(new Date(activeProposal.acceptedAt), 'MMM d, yyyy'))}
        </div>
      )}

      {isReadOnly && activeProposal.status !== 'accepted' && (
        <div className="flex items-center justify-between bg-amber-50 px-6 py-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <Typography variant="bodySm" className="text-amber-700">
              {t('editor.readOnly')}
            </Typography>
          </div>
          <Button variant="secondary" size="sm" onClick={handleDuplicate} className="active:scale-95">
            {t('editor.duplicate')}
          </Button>
        </div>
      )}

      <header className="flex items-center gap-3 border-b border-neutral-200 bg-white px-4 py-3">
        <button
          className="flex items-center gap-1.5 text-sm text-neutral-500 transition-all duration-200 hover:text-neutral-800 active:scale-95"
          onClick={() => router.push('/proposals')}
        >
          <ArrowLeft className="h-4 w-4" />
          {t('editor.back')}
        </button>

        <div className="mx-2 h-5 w-px bg-neutral-200" />

        <div className="flex-1">
          {editingTitle ? (
            <div className="flex items-center gap-2">
              <input
                ref={titleInputRef}
                className="flex-1 rounded-lg border-2 border-primary-300 bg-white px-2 py-1 text-lg font-semibold text-neutral-900 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={handleTitleBlur}
                onKeyDown={(e) => { if (e.key === 'Enter') titleInputRef.current?.blur(); }}
              />
              {!isFreeTier && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleSuggestTitle}
                  disabled={suggestingTitle}
                  className="flex-shrink-0 flex items-center gap-1 rounded-lg border-2 border-neutral-200 px-2 py-1 text-xs text-neutral-500 transition-all duration-200 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {suggestingTitle ? '...' : 'Suggest'}
                </button>
              )}
            </div>
          ) : (
            <button
              className="rounded-lg px-2 py-1 text-lg font-semibold text-neutral-900 transition-all duration-200 hover:bg-neutral-50"
              onClick={() => !isReadOnly && setEditingTitle(true)}
              disabled={isReadOnly}
            >
              {activeProposal.title}
            </button>
          )}
        </div>

        <Badge variant={statusBadgeVariant[activeProposal.status]}>
          {t(`status.${activeProposal.status}`)}
        </Badge>

        <Button variant="secondary" size="sm" onClick={() => setShowPreview(true)} className="active:scale-95">
          <Eye className="mr-1.5 h-4 w-4" />
          {t('editor.preview')}
        </Button>

        <Button variant="secondary" size="sm" onClick={handleDownloadPdf} className="active:scale-95">
          <Download className="mr-1.5 h-4 w-4" />
          {t('editor.downloadPdf')}
        </Button>

        {isReadOnly ? (
          <>
            <Button variant="secondary" size="sm" onClick={handleDuplicate} className="active:scale-95">
              <Copy className="mr-1.5 h-4 w-4" />
              {t('editor.duplicate')}
            </Button>
            <Button size="sm" onClick={() => setShowSend(true)} className="active:scale-95">
              <Send className="mr-1.5 h-4 w-4" />
              {t('editor.resend')}
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setShowSend(true)} className="active:scale-95">
            <Send className="mr-1.5 h-4 w-4" />
            {t('editor.send')}
          </Button>
        )}
      </header>

      <div className="flex flex-1 overflow-hidden">
        <ProposalSidebar
          sections={sections}
          activeSectionId={activeSectionId}
          onSelectSection={setActiveSectionId}
        />

        <main className="flex-1 overflow-y-auto bg-neutral-50 p-6">
          {sections.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <Typography variant="bodySm" className="text-neutral-400">
                No sections yet.
              </Typography>
            </div>
          ) : (
            <div className="mx-auto max-w-2xl space-y-6">
              {sections.map((section) => (
                <ProposalSectionEditor
                  key={section.id}
                  section={section}
                  isActive={activeSectionId === section.id}
                  isReadOnly={isReadOnly}
                  pricing={activeProposal.pricing}
                  onContentChange={handleContentChange}
                  onSelect={setActiveSectionId}
                />
              ))}
            </div>
          )}
        </main>

        <aside className="hidden w-72 flex-shrink-0 overflow-y-auto border-l border-neutral-200 bg-white p-4 xl:flex xl:flex-col">
          {isFreeTier ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-neutral-200 bg-neutral-50 p-6 text-center">
              <Typography variant="bodySm" className="font-medium text-neutral-600">
                {t('editor.aiUpgradeTitle')}
              </Typography>
              <Typography variant="bodyXs" className="text-neutral-400">
                {t('editor.aiUpgradeDescription')}
              </Typography>
              <Button size="sm" variant="primary" onClick={() => router.push('/settings/billing')}>
                {t('editor.aiUpgradeCta')}
              </Button>
            </div>
          ) : (
            <AiAssistPanel
              activeSection={isReadOnly ? null : activeSection}
              onApply={handleAiEdit}
              aiLoading={aiLoading}
              t={t}
            />
          )}
        </aside>
      </div>

      <footer className="flex items-center justify-between border-t border-neutral-200 bg-white px-6 py-2">
        <div className="flex items-center gap-4">
          <Typography variant="bodyXs" className={cn(
            'flex items-center gap-1',
            saveStatus === 'saving' && 'text-amber-500',
            saveStatus === 'saved' && 'text-green-600',
            saveStatus === 'unsaved' && 'text-neutral-400',
          )}>
            {saveStatus === 'saving' && t('editor.saving')}
            {saveStatus === 'saved' && (
              <>
                <Check className="h-3 w-3" />
                {t('editor.saved')}
              </>
            )}
            {saveStatus === 'unsaved' && t('editor.unsaved')}
          </Typography>
          <Typography variant="bodyXs" className="text-neutral-400">
            {totalWords} {t('editor.words')}
          </Typography>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowPreview(true)} className="active:scale-95">
            <Eye className="mr-1.5 h-4 w-4" />
            {t('editor.preview')}
          </Button>
          {!isReadOnly && (
            <Button size="sm" onClick={() => setShowSend(true)} className="active:scale-95">
              <Send className="mr-1.5 h-4 w-4" />
              {t('editor.send')}
            </Button>
          )}
        </div>
      </footer>

      {showSend && (
        <SendModal
          proposal={activeProposal}
          onClose={() => setShowSend(false)}
          onSent={() => {
            setShowSend(false);
            router.push('/proposals');
          }}
          t={t}
        />
      )}

      {showPreview && (
        <PreviewModal
          proposal={activeProposal}
          sections={sections}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
}
