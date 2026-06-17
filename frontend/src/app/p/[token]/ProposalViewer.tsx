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

function renderMarkdown(text: string): string {
  const html = text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p class="mb-4">')
    .replace(/\n/g, '<br />');
  return DOMPurify.sanitize(html);
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '';

interface ProposalViewerProps {
  token: string;
  initialData: PublicProposalData;
  fetchError?: 'expired' | 'revoked';
}

export default function ProposalViewer({ token, initialData, fetchError }: ProposalViewerProps) {
  const t = useTranslations('proposals.public');
  const [data] = useState<PublicProposalData>(initialData);
  const [signState, setSignState] = useState<'idle' | 'sign-modal' | 'decline-modal' | 'accepted' | 'declined'>('idle');
  const viewEventSent = useRef(false);

  useEffect(() => {
    if (viewEventSent.current || fetchError) return;
    if (data.status === 'accepted' || data.status === 'rejected') return;
    viewEventSent.current = true;
    fetch(`${apiUrl}/p/${token}/view-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!token || fetchError) return;
    if (data.status === 'accepted' || data.status === 'rejected') return;
    const interval = setInterval(async () => {
      try {
        await fetch(`${apiUrl}/p/${token}/view-event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'heartbeat' }),
        });
      } catch { /* silent */ }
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
          fetch(`${apiUrl}/p/${token}/scroll-depth`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              scrollDepth: milestone,
              timeOnPageMs: Date.now() - pageLoadTime,
            }),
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
                fetch(`${apiUrl}/p/${token}/scroll-depth`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ scrollDepth: 0, timeOnPageMs: dwellMs }),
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <div className="mb-4 text-5xl">⏰</div>
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-slate-900">This proposal link has expired.</Typography>
        <Typography variant="bodyMd" className="text-slate-500">Please contact the sender for a new link.</Typography>
        <Typography variant="bodyXs" className="mt-8 text-slate-400">{t('poweredBy')}</Typography>
      </div>
    );
  }

  if (fetchError === 'revoked' || data.status === 'revoked') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <div className="mb-4 text-5xl">🔒</div>
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-slate-900">This link is no longer valid.</Typography>
        <Typography variant="bodyMd" className="text-slate-500">Please contact the sender for assistance.</Typography>
        <Typography variant="bodyXs" className="mt-8 text-slate-400">{t('poweredBy')}</Typography>
      </div>
    );
  }

  if (signState === 'accepted' || data.status === 'accepted') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-green-50 p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <CheckCircle className="h-8 w-8 text-green-600" />
        </div>
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-slate-900">Proposal accepted!</Typography>
        <Typography variant="bodyMd" className="max-w-sm text-slate-600">
          Thank you! The sender has been notified and will be in touch shortly.
        </Typography>
        {data.status === 'accepted' && (
          <button className="mt-6 text-sm text-accent-600 underline" onClick={() => setSignState('idle')}>
            View proposal
          </button>
        )}
        <Typography variant="bodyXs" className="mt-10 text-slate-400">{t('poweredBy')}</Typography>
      </div>
    );
  }

  if (signState === 'declined') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <Typography variant="h1" className="mb-2 text-2xl font-semibold text-slate-900">Thanks for letting us know</Typography>
        <Typography variant="bodyMd" className="text-slate-500">The sender has been notified.</Typography>
        <button className="mt-6 text-sm text-accent-600 underline" onClick={() => setSignState('idle')}>
          View proposal
        </button>
        <Typography variant="bodyXs" className="mt-10 text-slate-400">{t('poweredBy')}</Typography>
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
      <div className="min-h-screen bg-slate-50 print:bg-white">
        <header className="border-b border-slate-200 bg-white px-6 py-4 print:border-none">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            <div className="flex items-center gap-3">
              {data.workspaceLogo && (
                <img src={data.workspaceLogo} alt={data.workspaceName ?? 'Logo'} className="h-8 w-auto object-contain" />
              )}
              {data.workspaceName && (
                <Typography variant="h4" className="text-slate-900">{data.workspaceName}</Typography>
              )}
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <button
                onClick={handleDownloadPdf}
                className="flex items-center gap-1.5 rounded-lg border-2 border-slate-200 px-3 py-1.5 text-sm text-slate-600 transition-all duration-200 hover:bg-slate-50 active:scale-95"
              >
                <Download className="h-4 w-4" />
                {t('downloadPdf')}
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 rounded-lg border-2 border-slate-200 px-3 py-1.5 text-sm text-slate-600 transition-all duration-200 hover:bg-slate-50 active:scale-95"
              >
                <Printer className="h-4 w-4" />
                Print
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-6 py-10">
          <div className="mb-10">
            <Typography variant="displayMd" className="mb-4 text-slate-900">{data.title}</Typography>
            <div className="flex flex-wrap gap-6 text-sm text-slate-500">
              {data.contactName && (
                <div>
                  <Typography variant="bodySm" className="font-medium text-slate-700">Prepared for: </Typography>
                  {data.contactName}
                  {data.contactEmail && <Typography variant="bodySm" className="ml-1">({data.contactEmail})</Typography>}
                </div>
              )}
              {data.preparedBy && (
                <div>
                  <Typography variant="bodySm" className="font-medium text-slate-700">Prepared by: </Typography>
                  {data.preparedBy}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-10">
            {sortedSections.map((section) => (
              <div key={section.id} ref={sectionRef} data-section-id={section.id}>
                <Typography variant="h2" className="mb-4 text-slate-900">{section.title}</Typography>
                {isPricingType(section.type) ? (
                  <PricingTable pricing={data.pricing} />
                ) : (
                  <div
                    className="prose prose-slate max-w-none text-slate-700"
                    dangerouslySetInnerHTML={{
                      __html: `<p class="mb-4">${renderMarkdown(section.content)}</p>`,
                    }}
                  />
                )}
              </div>
            ))}
          </div>

          {canSign && signState === 'idle' && (
            <div className="mt-12 rounded-2xl border-2 border-slate-200 bg-white p-8 text-center print:hidden">
              <Typography variant="h2" className="mb-2 text-slate-900">Accept this proposal</Typography>
              <Typography variant="bodySm" className="mb-6 text-slate-500">Review the proposal above, then sign to accept.</Typography>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  onClick={() => setSignState('sign-modal')}
                  className="w-full rounded-xl bg-gradient-to-r from-green-500 to-green-600 px-6 py-3 text-base font-semibold text-white transition-all duration-200 hover:from-green-600 hover:to-green-700 active:scale-95 shadow-sm hover:shadow-md sm:w-auto"
                >
                  {t('accept')}
                </button>
                <button
                  onClick={() => setSignState('decline-modal')}
                  className="w-full rounded-xl border-2 border-slate-300 px-6 py-3 text-base font-medium text-slate-700 transition-all duration-200 hover:bg-slate-50 active:scale-95 sm:w-auto"
                >
                  {t('decline')}
                </button>
              </div>
            </div>
          )}

          {data.status === 'rejected' && (
            <div className="mt-12 rounded-2xl border border-red-100 bg-red-50 p-6 text-center">
              <Typography variant="bodyMd" className="font-medium text-red-700">This proposal has been declined.</Typography>
            </div>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white py-6 text-center print:mt-8">
          <Typography variant="bodyXs" className="text-slate-400">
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
