'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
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

// ---- Types ----

interface ProposalSection {
  id: string;
  type: 'cover' | 'text' | 'pricing' | 'terms' | 'signature';
  title: string;
  content: string;
  order: number;
}

interface ProposalDetail {
  proposalId: string;
  title: string;
  template: string;
  status: 'generating' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected';
  contactName?: string;
  contactEmail?: string;
  dealName?: string;
  sections: ProposalSection[];
  pricing: {
    totalCents: number;
    mode?: string;
    lineItems?: Array<{ description: string; quantity: number; unitPriceCents: number; totalCents: number }>;
  };
  viewCount: number;
  sentAt?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  shareToken?: string;
}

type SaveStatus = 'unsaved' | 'saving' | 'saved';

// ---- Helpers ----

function formatCurrency(cents: number): string {
  if (cents === 0) return '-';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(cents / 100);
}

function debounce<T extends (...args: unknown[]) => unknown>(fn: T, ms: number): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

// ---- Status Badge ----

function StatusBadge({ status, t }: { status: ProposalDetail['status']; t: (key: string) => string }) {
  const classes: Record<ProposalDetail['status'], string> = {
    generating: 'bg-slate-100 text-slate-600',
    draft: 'bg-slate-100 text-slate-600',
    sent: 'bg-blue-100 text-blue-700',
    viewed: 'bg-amber-100 text-amber-700',
    accepted: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700',
  };
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', classes[status])}>
      {t(`status.${status}`)}
    </span>
  );
}

// ---- Send Modal ----

interface SendModalProps {
  proposal: ProposalDetail;
  onClose: () => void;
  onSent: () => void;
  t: (key: string) => string;
}

function SendModal({ proposal, onClose, onSent, t }: SendModalProps) {
  const [recipientEmail, setRecipientEmail] = useState(proposal.contactEmail || '');
  const [recipientName, setRecipientName] = useState(proposal.contactName || '');
  const [message, setMessage] = useState('');
  const [expiryDays, setExpiryDays] = useState(30);
  const [sending, setSending] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const handleSend = async () => {
    setSending(true);
    try {
      const res = await apiClient.post<{ shareUrl: string }>(`/proposals/${proposal.proposalId}/send`, {
        recipientEmail,
        recipientName,
        message: message || undefined,
        expiryDays,
      });
      setShareUrl(res.shareUrl);
      toast.success(t('editor.sendModal.sent'));
      onSent();
    } catch {
      toast.error(t('editor.sendModal.title'));
    } finally {
      setSending(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <Card
        className="w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <Typography variant="h3" className="mb-5">
          {t('editor.sendModal.title')}
        </Typography>

        {shareUrl ? (
          <div>
            <Typography variant="bodySm" className="mb-4 text-green-600">
              {t('editor.sendModal.sent')}
            </Typography>
            <Typography variant="label" as="label" className="mb-1.5 block">
              {t('editor.sendModal.shareUrl')}
            </Typography>
            <div className="flex gap-2">
              <Input value={shareUrl} readOnly className="flex-1 text-xs" />
              <Button variant="secondary" size="md" onClick={handleCopy}>
                {copied ? '✓' : 'Copy'}
              </Button>
            </div>
            <div className="mt-4 flex justify-end">
              <Button onClick={onClose}>{t('editor.sendModal.cancel')}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('editor.sendModal.recipientEmail')}
              </Typography>
              <Input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="recipient@company.com"
              />
            </div>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('editor.sendModal.recipientName')}
              </Typography>
              <Input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="John Smith"
              />
            </div>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('editor.sendModal.message')}
              </Typography>
              <textarea
                rows={3}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                placeholder={t('editor.sendModal.messagePlaceholder')}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Typography variant="label" as="label">
                {t('editor.sendModal.expiry')}
              </Typography>
              <Input
                type="number"
                min={1}
                max={365}
                className="w-20"
                value={expiryDays}
                onChange={(e) => setExpiryDays(parseInt(e.target.value) || 30)}
              />
              <Typography variant="bodySm" className="text-slate-500">
                {t('editor.sendModal.days')}
              </Typography>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={onClose}>
                {t('editor.sendModal.cancel')}
              </Button>
              <Button
                onClick={handleSend}
                loading={sending}
                disabled={!recipientEmail.trim()}
              >
                {t('editor.sendModal.send')}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

// ---- Preview Modal ----

interface PreviewModalProps {
  proposal: ProposalDetail;
  sections: ProposalSection[];
  onClose: () => void;
  t: (key: string) => string;
}

function renderMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br />');
}

function PreviewModal({ proposal, sections, onClose, t }: PreviewModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10"
      onClick={onClose}
    >
      <Card
        className="w-full max-w-3xl p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-6 flex items-center justify-between">
          <Typography variant="h2">{proposal.title}</Typography>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100"
          >
            <svg className="h-5 w-5 text-slate-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="space-y-6">
          {[...sections].sort((a, b) => a.order - b.order).map((section) => (
            <div key={section.id}>
              <Typography variant="h4" className="mb-3 text-slate-700">
                {section.title}
              </Typography>
              {section.type === 'pricing' ? (
                <div className="rounded-lg border border-slate-200 p-4">
                  <Typography variant="bodySm" className="font-medium">
                    {formatCurrency(proposal.pricing.totalCents)}
                  </Typography>
                  {proposal.pricing.lineItems && proposal.pricing.lineItems.length > 0 && (
                    <table className="mt-3 w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-left">
                          <th className="pb-2 font-medium text-slate-600">Description</th>
                          <th className="pb-2 font-medium text-slate-600">Qty</th>
                          <th className="pb-2 font-medium text-slate-600">Price</th>
                          <th className="pb-2 font-medium text-slate-600">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {proposal.pricing.lineItems.map((item, i) => (
                          <tr key={i} className="border-b border-slate-50">
                            <td className="py-1.5">{item.description}</td>
                            <td className="py-1.5">{item.quantity}</td>
                            <td className="py-1.5">{formatCurrency(item.unitPriceCents)}</td>
                            <td className="py-1.5">{formatCurrency(item.totalCents)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : (
                <div
                  className="prose prose-sm max-w-none text-slate-700"
                  dangerouslySetInnerHTML={{
                    __html: `<p>${renderMarkdown(section.content)}</p>`,
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

// ---- AI Assist Panel ----

interface AiAssistPanelProps {
  activeSection: ProposalSection | null;
  onApply: (prompt: string) => Promise<void>;
  aiLoading: boolean;
  t: (key: string) => string;
}

function AiAssistPanel({ activeSection, onApply, aiLoading, t }: AiAssistPanelProps) {
  const [customPrompt, setCustomPrompt] = useState('');

  const textPresets = [
    { labelKey: 'editor.aiPresets.shorter', prompt: 'Make this section shorter and more concise.' },
    { labelKey: 'editor.aiPresets.formal', prompt: 'Make this section more formal and professional.' },
    { labelKey: 'editor.aiPresets.casual', prompt: 'Make this section more casual and approachable.' },
    { labelKey: 'editor.aiPresets.confident', prompt: 'Make this section more confident and assertive.' },
    { labelKey: 'editor.aiPresets.value', prompt: 'Emphasize the value and benefits to the client.' },
  ];

  const termsPresets = [
    { labelKey: 'editor.aiPresets.friendly', prompt: 'Make the terms friendlier and easier to understand.' },
    { labelKey: 'editor.aiPresets.cancellation', prompt: 'Add a clear cancellation clause to the terms.' },
  ];

  const presets = activeSection?.type === 'terms' ? termsPresets : textPresets;

  return (
    <div className="flex h-full flex-col">
      <Typography variant="h5" className="mb-4 text-slate-700">
        {t('editor.aiAssist')}
      </Typography>
      {!activeSection ? (
        <Typography variant="bodySm" className="text-slate-400">
          Select a section to use AI assist.
        </Typography>
      ) : (
        <>
          <div className="mb-4 space-y-2">
            {presets.map(({ labelKey, prompt }) => (
              <button
                key={labelKey}
                disabled={aiLoading}
                onClick={() => onApply(prompt)}
                className={cn(
                  'w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 transition-colors',
                  'hover:border-accent-300 hover:bg-accent-50 hover:text-accent-700',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                )}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
          <div className="mt-auto space-y-2">
            <textarea
              rows={3}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
              placeholder={t('editor.aiCustomPrompt')}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              disabled={aiLoading}
            />
            <Button
              size="sm"
              className="w-full"
              loading={aiLoading}
              disabled={!customPrompt.trim() || aiLoading}
              onClick={() => {
                onApply(customPrompt);
                setCustomPrompt('');
              }}
            >
              {aiLoading ? t('editor.aiLoading') : t('editor.aiApply')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

// ---- Main Editor ----

export default function ProposalEditorPage() {
  const t = useTranslations('proposals');
  const router = useRouter();
  const params = useParams();
  const proposalId = params.id as string;

  const [proposal, setProposal] = useState<ProposalDetail | null>(null);
  const [sections, setSections] = useState<ProposalSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [aiLoading, setAiLoading] = useState(false);
  const [showSend, setShowSend] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [suggestingTitle, setSuggestingTitle] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const user = getUser();
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';

  const isReadOnly = proposal
    ? ['sent', 'viewed', 'accepted', 'rejected'].includes(proposal.status)
    : false;

  const loadProposal = useCallback(async () => {
    try {
      const res = await apiClient.get<ProposalDetail>(`/proposals/${proposalId}`);
      setProposal(res);
      setTitleDraft(res.title);
      setSections(res.sections ? [...res.sections].sort((a, b) => a.order - b.order) : []);
      if (!activeSectionId && res.sections && res.sections.length > 0) {
        setActiveSectionId(res.sections[0].id);
      }
    } catch {
      toast.error('Failed to load proposal');
    } finally {
      setLoading(false);
    }
  }, [proposalId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadProposal();
  }, [loadProposal]);

  // Poll while generating
  const pollRef = useRef<ReturnType<typeof setInterval>>(null);
  useEffect(() => {
    if (!proposal || proposal.status !== 'generating') {
      if (pollRef.current) clearInterval(pollRef.current);
      return;
    }
    pollRef.current = setInterval(async () => {
      try {
        const res = await apiClient.get<ProposalDetail>(`/proposals/${proposalId}`);
        if (res.status !== 'generating') {
          clearInterval(pollRef.current!);
          setProposal(res);
          setSections([...res.sections].sort((a, b) => a.order - b.order));
          if (res.sections.length > 0) setActiveSectionId(res.sections[0].id);
        }
      } catch {
        // keep polling
      }
    }, 3000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [proposal?.status, proposalId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Real-time updates
  useRealtime(realtimeChannel, useCallback((msg) => {
    if (
      (msg.type === 'proposal.viewed' ||
        msg.type === 'proposal.accepted' ||
        msg.type === 'proposal.rejected') &&
      (msg as { proposalId?: string }).proposalId === proposalId
    ) {
      loadProposal();
    }
  }, [proposalId, loadProposal]));

  // Debounced save
  const debouncedSave = useMemo(
    () =>
      debounce(async (...args: unknown[]) => {
        const [sectionId, content] = args as [string, string];
        setSaveStatus('saving');
        try {
          await apiClient.patch(`/proposals/${proposalId}/sections/${sectionId}`, { content });
          setSaveStatus('saved');
        } catch {
          setSaveStatus('unsaved');
        }
      }, 2000),
    [proposalId],
  );

  const handleContentChange = (sectionId: string, content: string) => {
    setSections((prev) => prev.map((s) => (s.id === sectionId ? { ...s, content } : s)));
    setSaveStatus('unsaved');
    debouncedSave(sectionId, content);
  };

  const handleTitleBlur = async () => {
    setEditingTitle(false);
    if (!proposal || titleDraft === proposal.title) return;
    try {
      await apiClient.patch(`/proposals/${proposalId}`, { title: titleDraft });
      setProposal((prev) => prev ? { ...prev, title: titleDraft } : prev);
    } catch {
      setTitleDraft(proposal.title);
    }
  };

  const handleSuggestTitle = async () => {
    if (!proposal) return;
    setSuggestingTitle(true);
    try {
      const result = await apiClient.post<{ titles: string[] }>(`/proposals/suggest-title`, {
        dealId: (proposal as ProposalDetail & { dealId?: string }).dealId,
        contactName: proposal.contactName,
      });
      if (result.titles[0]) {
        setTitleDraft(result.titles[0]);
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
      const result = await apiClient.post<{ content: string }>(`/proposals/${proposalId}/ai-edit`, {
        sectionId: activeSectionId,
        prompt,
      });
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
      const result = await apiClient.post<{ proposalId: string }>(`/proposals/${proposalId}/duplicate`, {});
      router.push(`/proposals/${result.proposalId}`);
    } catch {
      toast.error(t('actions.duplicate'));
    }
  };

  const activeSection = sections.find((s) => s.id === activeSectionId) ?? null;

  const totalWords = sections.reduce((sum, s) => sum + countWords(s.content), 0);

  // ---- Generating state ----
  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-accent-500" />
      </div>
    );
  }

  if (!proposal) {
    return (
      <div className="flex h-full items-center justify-center">
        <Typography variant="h3" className="text-slate-400">
          {t('noResults')}
        </Typography>
      </div>
    );
  }

  if (proposal.status === 'generating') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-slate-100 border-t-accent-500" />
        <Typography variant="h3">{t('editor.generatingState')}</Typography>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Accepted banner */}
      {proposal.status === 'accepted' && proposal.acceptedBy && proposal.acceptedAt && (
        <div className="flex items-center gap-2 bg-green-50 px-6 py-2 text-sm text-green-700">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          {t('editor.acceptedBanner')
            .replace('{name}', proposal.acceptedBy)
            .replace('{date}', format(new Date(proposal.acceptedAt), 'MMM d, yyyy'))}
        </div>
      )}

      {/* Read-only banner */}
      {isReadOnly && proposal.status !== 'accepted' && (
        <div className="flex items-center justify-between bg-amber-50 px-6 py-2">
          <Typography variant="bodySm" className="text-amber-700">
            {t('editor.readOnly')}
          </Typography>
          <Button variant="secondary" size="sm" onClick={handleDuplicate}>
            {t('editor.duplicate')}
          </Button>
        </div>
      )}

      {/* Top toolbar */}
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <button
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
          onClick={() => router.push('/proposals')}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
          </svg>
          {t('editor.back')}
        </button>

        <div className="mx-2 h-5 w-px bg-slate-200" />

        {/* Editable title */}
        <div className="flex-1">
          {editingTitle ? (
            <div className="flex items-center gap-2">
              <input
                ref={titleInputRef}
                className="flex-1 rounded border border-accent-300 bg-white px-2 py-1 text-lg font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={handleTitleBlur}
                onKeyDown={(e) => { if (e.key === 'Enter') titleInputRef.current?.blur(); }}
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleSuggestTitle}
                disabled={suggestingTitle}
                className="flex-shrink-0 rounded border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:border-accent-300 hover:bg-accent-50 hover:text-accent-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {suggestingTitle ? '...' : '✨ Suggest'}
              </button>
            </div>
          ) : (
            <button
              className="rounded px-2 py-1 text-lg font-semibold text-slate-900 hover:bg-slate-50"
              onClick={() => !isReadOnly && setEditingTitle(true)}
              disabled={isReadOnly}
            >
              {proposal.title}
            </button>
          )}
        </div>

        <StatusBadge status={proposal.status} t={t} />

        <Button variant="secondary" size="sm" onClick={() => setShowPreview(true)}>
          {t('editor.preview')}
        </Button>

        {isReadOnly ? (
          <>
            <Button variant="secondary" size="sm" onClick={handleDuplicate}>
              {t('editor.duplicate')}
            </Button>
            <Button size="sm" onClick={() => setShowSend(true)}>
              {t('editor.resend')}
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setShowSend(true)}>
            {t('editor.send')}
          </Button>
        )}
      </header>

      {/* Main 3-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Section navigator */}
        <aside className="hidden w-48 flex-shrink-0 overflow-y-auto border-r border-slate-200 bg-white p-3 md:block">
          <Typography variant="h6" className="mb-3 px-2">
            {t('editor.sections')}
          </Typography>
          <nav className="space-y-0.5">
            {sections.map((section) => (
              <button
                key={section.id}
                onClick={() => setActiveSectionId(section.id)}
                className={cn(
                  'w-full rounded-lg px-2 py-2 text-left text-sm font-medium transition-colors',
                  activeSectionId === section.id
                    ? 'bg-accent-50 text-accent-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                )}
              >
                <span className="block truncate">{section.title}</span>
                <span className="text-xs font-normal text-slate-400 capitalize">{section.type}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Center: Editor */}
        <main className="flex-1 overflow-y-auto bg-slate-50 p-6">
          {sections.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <Typography variant="bodySm" className="text-slate-400">
                No sections yet.
              </Typography>
            </div>
          ) : (
            <div className="mx-auto max-w-2xl space-y-6">
              {sections.map((section) => (
                <Card
                  key={section.id}
                  className={cn(
                    'overflow-hidden transition-shadow',
                    activeSectionId === section.id ? 'ring-2 ring-accent-500/30' : '',
                  )}
                  onClick={() => setActiveSectionId(section.id)}
                >
                  <div className="border-b border-slate-100 bg-slate-50 px-4 py-2">
                    <Typography variant="label" className="text-slate-600 capitalize">
                      {section.title}
                    </Typography>
                  </div>
                  {section.type === 'pricing' ? (
                    <div className="p-4">
                      <Typography variant="bodySm" className="mb-2 font-medium text-slate-700">
                        {formatCurrency(proposal.pricing.totalCents)}
                      </Typography>
                      {proposal.pricing.lineItems && proposal.pricing.lineItems.length > 0 && (
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 text-left">
                              <th className="pb-2 font-medium text-slate-500">Description</th>
                              <th className="pb-2 font-medium text-slate-500">Qty</th>
                              <th className="pb-2 font-medium text-slate-500">Unit</th>
                              <th className="pb-2 font-medium text-slate-500">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {proposal.pricing.lineItems.map((item, i) => (
                              <tr key={i} className="border-b border-slate-50">
                                <td className="py-1.5 text-slate-700">{item.description}</td>
                                <td className="py-1.5 text-slate-600">{item.quantity}</td>
                                <td className="py-1.5 text-slate-600">{formatCurrency(item.unitPriceCents)}</td>
                                <td className="py-1.5 font-medium text-slate-700">{formatCurrency(item.totalCents)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      <Typography variant="bodyXs" className="mt-3 text-slate-400">
                        Pricing is set during proposal creation.
                      </Typography>
                    </div>
                  ) : (
                    <textarea
                      rows={8}
                      className="w-full resize-none bg-white px-4 py-3 text-sm text-slate-800 placeholder-slate-400 focus:outline-none"
                      value={section.content}
                      onChange={(e) => !isReadOnly && handleContentChange(section.id, e.target.value)}
                      readOnly={isReadOnly}
                      onFocus={() => setActiveSectionId(section.id)}
                    />
                  )}
                </Card>
              ))}
            </div>
          )}
        </main>

        {/* Right: AI Assist */}
        <aside className="hidden w-72 flex-shrink-0 overflow-y-auto border-l border-slate-200 bg-white p-4 xl:flex xl:flex-col">
          <AiAssistPanel
            activeSection={isReadOnly ? null : activeSection}
            onApply={handleAiEdit}
            aiLoading={aiLoading}
            t={t}
          />
        </aside>
      </div>

      {/* Bottom status bar */}
      <footer className="flex items-center justify-between border-t border-slate-200 bg-white px-6 py-2">
        <div className="flex items-center gap-4">
          <Typography variant="bodyXs" className={cn(
            'text-slate-500',
            saveStatus === 'saving' && 'text-amber-500',
            saveStatus === 'saved' && 'text-green-600',
            saveStatus === 'unsaved' && 'text-slate-400',
          )}>
            {saveStatus === 'saving' && t('editor.saving')}
            {saveStatus === 'saved' && `${t('editor.saved')} ✓`}
            {saveStatus === 'unsaved' && t('editor.unsaved')}
          </Typography>
          <Typography variant="bodyXs" className="text-slate-400">
            {totalWords} {t('editor.words')}
          </Typography>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setShowPreview(true)}>
            {t('editor.preview')}
          </Button>
          {!isReadOnly && (
            <Button size="sm" onClick={() => setShowSend(true)}>
              {t('editor.send')}
            </Button>
          )}
        </div>
      </footer>

      {/* Modals */}
      {showSend && (
        <SendModal
          proposal={proposal}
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
          proposal={proposal}
          sections={sections}
          onClose={() => setShowPreview(false)}
          t={t}
        />
      )}
    </div>
  );
}
