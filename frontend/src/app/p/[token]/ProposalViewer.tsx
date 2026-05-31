'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import type { PublicProposalData } from './page';

// ---- Helpers ----

function formatCurrency(cents: number): string {
  if (cents === 0) return '-';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

function renderMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/\n\n/g, '</p><p class="mb-4">')
    .replace(/\n/g, '<br />');
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '';

// ---- Canvas Signature ----

interface CanvasSignatureProps {
  onSignatureChange: (hasSignature: boolean, dataUrl: string) => void;
  onClear: () => void;
}

function CanvasSignature({ onSignatureChange, onClear }: CanvasSignatureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const lastPos = useRef<{ x: number; y: number } | null>(null);

  const getPos = (e: MouseEvent | TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      const touch = e.touches[0];
      return {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
      };
    }
    return {
      x: (e as MouseEvent).clientX - rect.left,
      y: (e as MouseEvent).clientY - rect.top,
    };
  };

  const startDraw = useCallback((e: MouseEvent | TouchEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsDrawing(true);
    lastPos.current = getPos(e, canvas);
  }, []);

  const draw = useCallback(
    (e: MouseEvent | TouchEvent) => {
      e.preventDefault();
      if (!isDrawing) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx || !lastPos.current) return;

      const pos = getPos(e, canvas);
      ctx.beginPath();
      ctx.moveTo(lastPos.current.x, lastPos.current.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      lastPos.current = pos;

      const dataUrl = canvas.toDataURL();
      onSignatureChange(true, dataUrl);
    },
    [isDrawing, onSignatureChange],
  );

  const endDraw = useCallback(() => {
    setIsDrawing(false);
    lastPos.current = null;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', endDraw);
    canvas.addEventListener('mouseleave', endDraw);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    canvas.addEventListener('touchend', endDraw);

    return () => {
      canvas.removeEventListener('mousedown', startDraw);
      canvas.removeEventListener('mousemove', draw);
      canvas.removeEventListener('mouseup', endDraw);
      canvas.removeEventListener('mouseleave', endDraw);
      canvas.removeEventListener('touchstart', startDraw);
      canvas.removeEventListener('touchmove', draw);
      canvas.removeEventListener('touchend', endDraw);
    };
  }, [startDraw, draw, endDraw]);

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onSignatureChange(false, '');
    onClear();
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        width={480}
        height={120}
        className="w-full cursor-crosshair rounded-lg border-2 border-dashed border-slate-300 bg-white touch-none"
        style={{ maxWidth: '100%' }}
      />
      <button
        type="button"
        onClick={handleClear}
        className="mt-2 text-sm text-slate-500 underline hover:text-slate-700"
      >
        Clear
      </button>
    </div>
  );
}

// ---- Sign Modal ----

interface SignModalProps {
  token: string;
  onClose: () => void;
  onAccepted: () => void;
}

function SignModal({ token, onClose, onAccepted }: SignModalProps) {
  const t = useTranslations('proposals.public');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSignatureChange = (hasSig: boolean, dataUrl: string) => {
    setHasSignature(hasSig);
    setSignatureDataUrl(dataUrl);
  };

  const canSubmit = name.trim().length > 0 && email.trim().length > 0 && hasSignature && agreed;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiUrl}/p/${token}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          jobTitle: jobTitle.trim() || undefined,
          signatureBase64: signatureDataUrl,
        }),
      });
      if (!res.ok) throw new Error();
      onAccepted();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-2xl bg-white p-6 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-5 text-xl font-semibold text-slate-900">{t('signModal.title')}</h3>

        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {t('signModal.drawSignature')}
            </label>
            <CanvasSignature
              onSignatureChange={handleSignatureChange}
              onClear={() => setHasSignature(false)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {t('signModal.name')} <span className="text-red-500">*</span>
              </label>
              <input
                className="h-10 w-full rounded border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder="Jane Smith"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {t('signModal.email')} <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                className="h-10 w-full rounded border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder="jane@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {t('signModal.jobTitle')}
            </label>
            <input
              className="h-10 w-full rounded border border-slate-300 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              placeholder="Head of Marketing"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span className="text-sm text-slate-600">
              {t('signModal.legalText')}
            </span>
          </label>

          {error && (
            <p className="text-sm text-red-600">{error}</p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {t('signModal.cancel')}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit || submitting}
              className="rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Signing...' : t('signModal.submit')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- Decline Modal ----

interface DeclineModalProps {
  token: string;
  onClose: () => void;
  onDeclined: () => void;
}

function DeclineModal({ token, onClose, onDeclined }: DeclineModalProps) {
  const t = useTranslations('proposals.public');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleDecline = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`${apiUrl}/p/${token}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() || undefined }),
      });
      if (!res.ok) throw new Error();
      onDeclined();
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 text-xl font-semibold text-slate-900">{t('declineModal.title')}</h3>
        <p className="mb-5 text-sm text-slate-500">{t('declineModal.subtitle')}</p>

        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            {t('declineModal.reason')}
          </label>
          <textarea
            rows={3}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            placeholder="Budget constraints, different direction..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t('declineModal.cancel')}
          </button>
          <button
            type="button"
            onClick={handleDecline}
            disabled={submitting}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            {submitting ? 'Declining...' : t('declineModal.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- Pricing Table ----

function PricingTable({ pricing }: { pricing: PublicProposalData['pricing'] }) {
  const hasLineItems = pricing.lineItems && pricing.lineItems.length > 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {hasLineItems && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-left">
              <th className="px-4 py-3 font-medium text-slate-600">Description</th>
              <th className="w-16 px-4 py-3 font-medium text-slate-600">Qty</th>
              <th className="w-28 px-4 py-3 font-medium text-slate-600">Unit Price</th>
              <th className="w-24 px-4 py-3 font-medium text-slate-600 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {pricing.lineItems!.map((item, i) => (
              <tr key={i} className="border-b border-slate-50">
                <td className="px-4 py-3 text-slate-700">{item.description}</td>
                <td className="px-4 py-3 text-slate-600">{item.quantity}</td>
                <td className="px-4 py-3 text-slate-600">{formatCurrency(item.unitPriceCents)}</td>
                <td className="px-4 py-3 text-right font-medium text-slate-800">{formatCurrency(item.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="border-t border-slate-100 px-4 py-3">
        {pricing.discountCents && pricing.discountCents > 0 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">Discount</span>
            <span className="text-green-600">-{formatCurrency(pricing.discountCents)}</span>
          </div>
        )}
        {pricing.taxCents && pricing.taxCents > 0 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">Tax</span>
            <span className="text-slate-700">{formatCurrency(pricing.taxCents)}</span>
          </div>
        )}
        <div className="flex items-center justify-between text-base font-semibold">
          <span className="text-slate-800">Total</span>
          <span className="text-slate-900">{formatCurrency(pricing.totalCents)}</span>
        </div>
      </div>
    </div>
  );
}

// ---- Main ProposalViewer ----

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

  // Track view event once on mount
  useEffect(() => {
    if (viewEventSent.current) return;
    if (fetchError) return;
    if (data.status === 'accepted' || data.status === 'rejected') return;

    viewEventSent.current = true;
    fetch(`${apiUrl}/p/${token}/view-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    }).catch(() => {
      // Fire and forget - don't block rendering
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Heartbeat: send every 30s while page is active (F4)
  useEffect(() => {
    if (!token || viewEventSent.current === false) return;
    const interval = setInterval(async () => {
      try {
        await fetch(`${apiUrl}/p/${token}/view-event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'heartbeat' }),
        });
      } catch {
        // silent
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [token]);

  // Scroll depth tracking (F4)
  useEffect(() => {
    if (!token) return;
    const reported = new Set<number>();
    const milestones = [25, 50, 75, 100];

    const handleScroll = () => {
      const scrolled = window.scrollY + window.innerHeight;
      const total = document.documentElement.scrollHeight;
      const percent = Math.round((scrolled / total) * 100);

      for (const milestone of milestones) {
        if (percent >= milestone && !reported.has(milestone)) {
          reported.add(milestone);
          fetch(`${apiUrl}/p/${token}/view-event`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'scroll_depth', percent: milestone }),
          }).catch(() => {});
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [token]);

  // ---- Error states ----
  if (fetchError === 'expired' || data.status === 'expired') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <div className="mb-4 text-5xl">⏰</div>
        <h1 className="mb-2 text-2xl font-semibold text-slate-900">This proposal link has expired.</h1>
        <p className="text-slate-500">Please contact the sender for a new link.</p>
        <p className="mt-8 text-xs text-slate-400">{t('poweredBy')}</p>
      </div>
    );
  }

  if (fetchError === 'revoked' || data.status === 'revoked') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <div className="mb-4 text-5xl">🔒</div>
        <h1 className="mb-2 text-2xl font-semibold text-slate-900">This link is no longer valid.</h1>
        <p className="text-slate-500">Please contact the sender for assistance.</p>
        <p className="mt-8 text-xs text-slate-400">{t('poweredBy')}</p>
      </div>
    );
  }

  // ---- Accepted/Declined states ----
  if (signState === 'accepted' || data.status === 'accepted') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-green-50 p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <svg className="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        </div>
        <h1 className="mb-2 text-2xl font-semibold text-slate-900">Proposal accepted!</h1>
        <p className="max-w-sm text-slate-600">
          Thank you! The sender has been notified and will be in touch shortly.
        </p>
        {data.status === 'accepted' && (
          <button
            className="mt-6 text-sm text-blue-600 underline"
            onClick={() => setSignState('idle')}
          >
            View proposal
          </button>
        )}
        <p className="mt-10 text-xs text-slate-400">{t('poweredBy')}</p>
      </div>
    );
  }

  if (signState === 'declined') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <h1 className="mb-2 text-2xl font-semibold text-slate-900">Thanks for letting us know</h1>
        <p className="text-slate-500">The sender has been notified.</p>
        <button
          className="mt-6 text-sm text-blue-600 underline"
          onClick={() => setSignState('idle')}
        >
          View proposal
        </button>
        <p className="mt-10 text-xs text-slate-400">{t('poweredBy')}</p>
      </div>
    );
  }

  const sortedSections = [...(data.sections || [])].sort((a, b) => a.order - b.order);
  const nonSignableStatuses = ['accepted', 'rejected', 'expired', 'revoked'];
  const canSign = !nonSignableStatuses.includes(data.status as string);

  return (
    <>
      <div className="min-h-screen bg-slate-50 print:bg-white">
        {/* Header */}
        <header className="border-b border-slate-200 bg-white px-6 py-4 print:border-none">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            <div className="flex items-center gap-3">
              {data.workspaceLogo && (
                <img
                  src={data.workspaceLogo}
                  alt={data.workspaceName ?? 'Logo'}
                  className="h-8 w-auto object-contain"
                />
              )}
              {data.workspaceName && (
                <span className="text-base font-semibold text-slate-900">{data.workspaceName}</span>
              )}
            </div>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50 print:hidden"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231c-.662 0-1.18-.568-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.056 48.056 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Zm-3 0h.008v.008H15V10.5Z" />
              </svg>
              Print
            </button>
          </div>
        </header>

        {/* Proposal content */}
        <main className="mx-auto max-w-3xl px-6 py-10">
          {/* Proposal title + meta */}
          <div className="mb-10">
            <h1 className="mb-4 text-3xl font-bold text-slate-900">{data.title}</h1>
            <div className="flex flex-wrap gap-6 text-sm text-slate-500">
              {data.contactName && (
                <div>
                  <span className="font-medium text-slate-700">Prepared for: </span>
                  {data.contactName}
                  {data.contactEmail && <span className="ml-1">({data.contactEmail})</span>}
                </div>
              )}
              {data.preparedBy && (
                <div>
                  <span className="font-medium text-slate-700">Prepared by: </span>
                  {data.preparedBy}
                </div>
              )}
            </div>
          </div>

          {/* Sections */}
          <div className="space-y-10">
            {sortedSections.map((section) => (
              <div key={section.id}>
                <h2 className="mb-4 text-xl font-semibold text-slate-900">{section.title}</h2>
                {section.type === 'pricing' ? (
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

          {/* Accept / Decline section */}
          {canSign && signState === 'idle' && (
            <div className="mt-12 rounded-2xl border border-slate-200 bg-white p-8 text-center print:hidden">
              <h2 className="mb-2 text-xl font-semibold text-slate-900">Accept this proposal</h2>
              <p className="mb-6 text-sm text-slate-500">
                Review the proposal above, then sign to accept.
              </p>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  onClick={() => setSignState('sign-modal')}
                  className="w-full rounded-xl bg-green-600 px-6 py-3 text-base font-semibold text-white hover:bg-green-700 sm:w-auto"
                >
                  {t('accept')}
                </button>
                <button
                  onClick={() => setSignState('decline-modal')}
                  className="w-full rounded-xl border border-slate-300 px-6 py-3 text-base font-medium text-slate-700 hover:bg-slate-50 sm:w-auto"
                >
                  {t('decline')}
                </button>
              </div>
            </div>
          )}

          {data.status === 'rejected' && (
            <div className="mt-12 rounded-2xl border border-red-100 bg-red-50 p-6 text-center">
              <p className="font-medium text-red-700">This proposal has been declined.</p>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 bg-white py-6 text-center print:mt-8">
          <p className="text-xs text-slate-400">
            {t('questions')} &nbsp;·&nbsp; {t('poweredBy')}
          </p>
        </footer>
      </div>

      {/* Modals */}
      {signState === 'sign-modal' && (
        <SignModal
          token={token}
          onClose={() => setSignState('idle')}
          onAccepted={() => setSignState('accepted')}
        />
      )}

      {signState === 'decline-modal' && (
        <DeclineModal
          token={token}
          onClose={() => setSignState('idle')}
          onDeclined={() => setSignState('declined')}
        />
      )}
    </>
  );
}
