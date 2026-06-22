'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { pdf } from '@react-pdf/renderer';
import { useSignProposalMutation } from '@/store/api/publicProposalApi';
import ProposalPdfDocument from '@/components/proposal-pdf/ProposalPdfDocument';
import CanvasSignature from './CanvasSignature';
import type { PublicProposalData } from './page';
import Typography from '@/components/Typography';

interface SignModalProps {
  token: string;
  proposalData: PublicProposalData;
  onClose: () => void;
  onAccepted: () => void;
}

export default function SignModal({ token, proposalData, onClose, onAccepted }: SignModalProps) {
  const t = useTranslations('proposals.public');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [hasSignature, setHasSignature] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [signProposal, { isLoading: submitting }] = useSignProposalMutation();
  const [error, setError] = useState('');

  const handleSignatureChange = (hasSig: boolean, dataUrl: string) => {
    setHasSignature(hasSig);
    setSignatureDataUrl(dataUrl);
  };

  const canSubmit = name.trim().length > 0 && email.trim().length > 0 && hasSignature && agreed;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setError('');
    try {
      await signProposal({
        token,
        name: name.trim(),
        email: email.trim(),
        jobTitle: jobTitle.trim() || undefined,
        signatureBase64: signatureDataUrl,
      }).unwrap();

      // Generate and auto-download signed PDF
      try {
        const signatureData = {
          name: name.trim(),
          email: email.trim(),
          jobTitle: jobTitle.trim() || undefined,
          signatureBase64: signatureDataUrl,
          signedAt: new Date().toISOString(),
        };
        const blob = await pdf(
          <ProposalPdfDocument
            title={proposalData.title}
            contactName={proposalData.contactName}
            contactEmail={proposalData.contactEmail}
            preparedBy={proposalData.preparedBy}
            workspaceName={proposalData.workspaceName}
            sections={proposalData.sections}
            pricing={proposalData.pricing}
            signatureData={signatureData}
          />,
        ).toBlob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${proposalData.title.replace(/[^a-zA-Z0-9-_ ]/g, '')} - Signed.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } catch {
        // Signed PDF download failed silently — the acceptance still succeeded
      }

      onAccepted();
    } catch (err) {
      // S12.05: Detect tier limit error and show upgrade prompt
      const apiError = err as { status?: number; data?: { error?: { code?: string; message?: string } } };
      if (apiError.status === 402 || apiError.data?.error?.code === 'TIER_LIMIT_REACHED') {
        setError(
          apiError.data?.error?.message ??
          'E-signature requires the sender to upgrade their plan. Please contact them to enable signing.',
        );
      } else {
        setError(t('signModal.error'));
      }
    }
  };

  const inputClass = 'h-12 min-h-[48px] w-full rounded-lg border-2 border-neutral-300 px-3 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-scale-in w-full max-w-lg rounded-t-2xl bg-white p-6 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Typography variant="h3" className="mb-5 text-neutral-900">{t('signModal.title')}</Typography>

        <div className="space-y-4">
          <div>
            <Typography variant="label" as="label" className="mb-1.5 block">
              {t('signModal.drawSignature')}
            </Typography>
            <CanvasSignature
              onSignatureChange={handleSignatureChange}
              onClear={() => setHasSignature(false)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('signModal.name')} <span className="text-red-500">*</span>
              </Typography>
              <input className={inputClass} placeholder="Jane Smith" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('signModal.email')} <span className="text-red-500">*</span>
              </Typography>
              <input type="email" className={inputClass} placeholder="jane@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>

          <div>
            <Typography variant="label" as="label" className="mb-1.5 block">
              {t('signModal.jobTitle')}
            </Typography>
            <input className={inputClass} placeholder="Head of Marketing" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
          </div>

          <Typography variant="bodySm" as="label" className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-neutral-300 accent-primary-600"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span className="text-sm text-neutral-600">{t('signModal.legalText')}</span>
          </Typography>

          {error && <Typography variant="bodySm" className="text-red-600">{error}</Typography>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border-2 border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition-all duration-200 hover:bg-neutral-50 active:scale-95"
            >
              {t('signModal.cancel')}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSubmit || submitting}
              className="rounded-lg bg-gradient-to-r from-green-500 to-green-600 px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:from-green-600 hover:to-green-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? t('signModal.signing') : t('signModal.signButton')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
