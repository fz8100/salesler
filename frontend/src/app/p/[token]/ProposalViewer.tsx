'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import DOMPurify from 'dompurify';
import { CheckCircle, Printer, Download } from 'lucide-react';
import { pdf } from '@react-pdf/renderer';
import ProposalPdfDocument from '@/components/proposal-pdf/ProposalPdfDocument';
import type { PublicProposalData } from './page';
import SignModal from './SignModal';
import DeclineModal from './DeclineModal';
import PricingTable from './PricingTable';
import Typography from '@/components/Typography';
import BlockRenderer from '@/components/proposal-blocks/web/BlockRenderer';
import type { ContentBlock } from '@/components/proposal-blocks/types';

function renderMarkdown(text: string): string {
  const html = text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p class="mb-4">')
    .replace(/\n/g, '<br />');
  return DOMPurify.sanitize(html);
}

import { useRecordScrollDepthMutation, useRecordViewEventMutation } from '@/store/api/publicProposalApi';

interface ProposalViewerProps {
  token: string;
  initialData: PublicProposalData;
  fetchError?: 'expired' | 'revoked';
  brandColor?: string;
}

interface ProposalBlock {
  id: string;
  type: string;
  content?: string;
  chartData?: Record<string, unknown>;
  tableData?: Record<string, unknown>;
  metrics?: Record<string, unknown>[];
  timelineItems?: Record<string, unknown>[];
  calloutVariant?: string;
  comparisonColumns?: Record<string, unknown>[];
  layout?: string;
}

export default function ProposalViewer({ token, initialData, fetchError, brandColor }: ProposalViewerProps) {
  const t = useTranslations('proposals.public');
  const [recordScrollDepth] = useRecordScrollDepthMutation();
  const [recordViewEvent] = useRecordViewEventMutation();
  const [data] = useState<PublicProposalData>(initialData);
  const [signState, setSignState] = useState<'idle' | 'sign-modal' | 'decline-modal' | 'accepted' | 'declined'>('idle');
  const viewEventSent = useRef(false);

  useEffect(() => {
    if (viewEventSent.current || fetchError) return;
    if (data.status === 'accepted' || data.status === 'rejected') return;
    viewEventSent.current = true;
    recordViewEvent({ token }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!token || fetchError) return;
    if (data.status === 'accepted' || data.status === 'rejected') return;
    const interval = setInterval(() => {
      recordViewEvent({ token, type: 'heartbeat' }).catch(() => { /* silent */ });
    }, 30000);
    return () => clearInterval(interval);
  }, [token, data.status, fetchError]);

  // S12.07: Scroll depth tracking via dedicated endpoint
  useEffect(() => {
    if (!token) return;
    const reported = new Set<number>();
    const milestones = [25, 50, 75, 100];
    const pageLoadTime = Date.now();

    const handleScroll = () => {
      const scrolled = window.scrollY + window.innerHeight;
      const total = document.documentElement.scrollHeight;
      const percent = Math.round((scrolled / total) * 100);
      for (const milestone of milestones) {
        if (percent >= milestone && !reported.has(milestone)) {
          reported.add(milestone);
          recordScrollDepth({
            token,
            scrollDepth: milestone,
            timeOnPageMs: Date.now() - pageLoadTime,
          }).catch(() => {});
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [token]);

  // S12.09: Section-level visibility tracking via Intersection Observer
  const sectionTimers = useRef<Map<string, number>>(new Map());
  const reportedSections = useRef<Set<string>>(new Set());

  const sectionRef = useCallback((el: HTMLDivElement | null) => {
    if (!el || !token) return;
    const sectionId = el.dataset.sectionId;
    if (!sectionId) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!sectionTimers.current.has(sectionId)) {
              sectionTimers.current.set(sectionId, Date.now());
            }
          } else {
            const startTime = sectionTimers.current.get(sectionId);
            if (startTime && !reportedSections.current.has(sectionId)) {
              const dwellMs = Date.now() - startTime;
              if (dwellMs >= 2000) {
                reportedSections.current.add(sectionId);
                recordScrollDepth({
                  token,
                  scrollDepth: 0,
                  timeOnPageMs: dwellMs,
                }).catch(() => {});
              }
              sectionTimers.current.delete(sectionId);
            }
          }
        }
      },
      { threshold: 0.3 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [token]);

  if (fetchError === 'expired' || data.status === 'expired') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 p-8 text-center">
        <div className="mb-4 text-5xl">⏰</div>
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-neutral-900">{t('expired.heading')}</Typography>
        <Typography variant="bodyMd" className="text-neutral-500">{t('expired.description')}</Typography>
        <Typography variant="bodyXs" className="mt-8 text-neutral-400">{t('poweredBy')}</Typography>
      </div>
    );
  }

  if (fetchError === 'revoked' || data.status === 'revoked') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 p-8 text-center">
        <div className="mb-4 text-5xl">🔒</div>
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-neutral-900">{t('revoked.heading')}</Typography>
        <Typography variant="bodyMd" className="text-neutral-500">{t('revoked.description')}</Typography>
        <Typography variant="bodyXs" className="mt-8 text-neutral-400">{t('poweredBy')}</Typography>
      </div>
    );
  }

  if (signState === 'accepted' || data.status === 'accepted') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-green-50 p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <CheckCircle className="h-8 w-8 text-green-600" />
        </div>
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-neutral-900">{t('accepted.heading')}</Typography>
        <Typography variant="bodyMd" className="max-w-sm text-neutral-600">
          {t('accepted.description')}
        </Typography>
        {data.status === 'accepted' && (
          <button className="mt-6 text-sm text-primary-600 underline" onClick={() => setSignState('idle')}>
            {t('accepted.action')}
          </button>
        )}
        <Typography variant="bodyXs" className="mt-10 text-neutral-400">{t('poweredBy')}</Typography>
      </div>
    );
  }

  if (signState === 'declined') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-50 p-8 text-center">
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-neutral-900">{t('declined.heading')}</Typography>
        <Typography variant="bodyMd" className="text-neutral-500">{t('declined.description')}</Typography>
        <button className="mt-6 text-sm text-primary-600 underline" onClick={() => setSignState('idle')}>
          {t('declined.action')}
        </button>
        <Typography variant="bodyXs" className="mt-10 text-neutral-400">{t('poweredBy')}</Typography>
      </div>
    );
  }


  const sortedSections = [...(data.sections || [])].sort((a, b) => a.order - b.order);
  const nonSignableStatuses = ['accepted', 'rejected', 'expired', 'revoked'];
  const canSign = !nonSignableStatuses.includes(data.status as string);
  const isPricingType = (type: string) => type === 'pricing' || type === 'investment';

  const handleDownloadPdf = async () => {
    try {
      const blob = await pdf(
        <ProposalPdfDocument
          title={data.title}
          contactName={data.contactName}
          contactEmail={data.contactEmail}
          preparedBy={data.preparedBy}
          workspaceName={data.workspaceName}
          sections={data.sections}
          pricing={data.pricing}
        />,
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.title.replace(/[^a-zA-Z0-9-_ ]/g, '')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // silent — PDF generation failed
    }
  };

  return (
    <>
      <div className="min-h-screen bg-neutral-50 print:bg-white">
        <header className="border-b border-neutral-200 bg-white px-6 py-4 print:border-none">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            <div className="flex items-center gap-3">
              {data.workspaceLogo && (
                <img src={data.workspaceLogo} alt={data.workspaceName ?? 'Logo'} className="h-8 w-auto object-contain" />
              )}
              {data.workspaceName && (
                <Typography variant="h4" className="text-neutral-900">{data.workspaceName}</Typography>
              )}
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <button
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 rounded-lg border-2 border-neutral-200 px-3 py-1.5 text-sm text-neutral-600 transition-all duration-200 hover:bg-neutral-50 active:scale-95"
              >
                <Download className="h-4 w-4" />
                {t('downloadPdf')}
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg border-2 border-neutral-200 px-3 py-1.5 text-sm text-neutral-600 transition-all duration-200 hover:bg-neutral-50 active:scale-95"
              >
                <Printer className="h-4 w-4" />
                {t('print')}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-6 py-10">
          <div className="mb-10 rounded-2xl bg-gradient-to-br from-primary-50/60 via-white to-white p-8 shadow-sm">
            <Typography variant="displayMd" className="mb-6 tracking-tighter text-neutral-900">{data.title}</Typography>
            <div className="flex flex-wrap gap-4">
              {data.contactName && (
                <div className="rounded-xl border border-neutral-200 bg-white/90 px-5 py-3 shadow-sm">
                  <Typography variant="bodySm" className="font-medium text-neutral-700">{t('preparedFor')}</Typography>
                  <Typography variant="bodyMd" className="text-neutral-900">{data.contactName}</Typography>
                  {data.contactEmail && <Typography variant="bodySm" className="text-neutral-500">{data.contactEmail}</Typography>}
                </div>
              )}
              {data.preparedBy && (
                <div className="rounded-xl border border-neutral-200 bg-white/90 px-5 py-3 shadow-sm">
                  <Typography variant="bodySm" className="font-medium text-neutral-700">{t('preparedBy')}</Typography>
                  <Typography variant="bodyMd" className="text-neutral-900">{data.preparedBy}</Typography>
                </div>
              )}
            </div>
          </div>

          <div className="mb-10 h-px w-full bg-gradient-to-r from-primary-200/60 via-primary-200/30 to-transparent" />

          <div className="space-y-16">
            {sortedSections.map((section) => {
              const isPricing = section.type === 'pricing' || section.type === 'investment';
              return (
                <div key={section.id} ref={sectionRef} data-section-id={section.id}>
                  <Typography variant="h2" className="text-neutral-900">{section.title}</Typography>
                  <div className="mt-1.5 mb-4 h-px w-6 bg-primary-500/60" />
                  {isPricing ? (
                    <PricingTable pricing={data.pricing} />
                  ) : section.blocks && section.blocks.length > 0 ? (
                    <div className="space-y-4">
                      {section.blocks.map((block: ProposalBlock) => (
                        <BlockRenderer key={block.id} block={block as ContentBlock} accentColor={brandColor} />
                      ))}
                    </div>
                  ) : section.content ? (
                    <div className="prose prose-slate max-w-none leading-relaxed text-neutral-700" dangerouslySetInnerHTML={{ __html: renderMarkdown(section.content) }} />
                  ) : null}
                </div>
              );
            })}
          </div>

          {canSign && signState === 'idle' && (
            <div className="mt-12 rounded-2xl border-2 border-neutral-200 bg-white p-8 text-center print:hidden">
              <Typography variant="h2" className="mb-2 text-neutral-900">{t('acceptHeading')}</Typography>
              <Typography variant="bodySm" className="mb-6 text-neutral-500">{t('acceptDescription')}</Typography>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  onClick={() => setSignState('sign-modal')}
                  className="w-full rounded-xl bg-gradient-to-r from-green-500 to-green-600 px-6 py-3 text-base font-semibold text-white transition-all duration-200 hover:from-green-600 hover:to-green-700 active:scale-95 shadow-sm hover:shadow-md sm:w-auto"
                >
                  {t('accept')}
                </button>
                <button
                  onClick={() => setSignState('decline-modal')}
                  className="w-full rounded-xl border-2 border-neutral-300 px-6 py-3 text-base font-medium text-neutral-700 transition-all duration-200 hover:bg-neutral-50 active:scale-95 sm:w-auto"
                >
                  {t('decline')}
                </button>
              </div>
            </div>
          )}

          {data.status === 'rejected' && (
            <div className="mt-12 rounded-2xl border border-red-100 bg-red-50 p-6 text-center">
              <Typography variant="bodyMd" className="font-medium text-red-700">{t('declinedStatus')}</Typography>
            </div>
          )}
        </main>

        <footer className="border-t border-neutral-200 bg-white py-6 text-center print:mt-8">
          <Typography variant="bodyXs" className="text-neutral-400">
            {t('questions')} &nbsp;·&nbsp; {t('poweredBy')}
          </Typography>
        </footer>
      </div>

      {signState === 'sign-modal' && (
        <SignModal token={token} proposalData={data} onClose={() => setSignState('idle')} onAccepted={() => setSignState('accepted')} />
      )}

      {signState === 'decline-modal' && (
        <DeclineModal token={token} onClose={() => setSignState('idle')} onDeclined={() => setSignState('declined')} />
      )}
    </>
  );
}
