'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import { useGetContactQuery } from '@/store/api/contactsApi';
import { useGetDealQuery } from '@/store/api/dealsApi';
import {
  useGenerateProposalMutation,
  useGetProposalQuery,
  proposalsApi,
} from '@/store/api/proposalsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Card from '@/components/Card';

import StepIndicator from './StepIndicator';
import Step1Context from './Step1Context';
import Step2Brief from './Step2Brief';
import Step3Generating from './Step3Generating';
import { calcTotalCents } from './newProposal.helpers';
import type { Step, WizardState } from './newProposal.types';

export default function NewProposalPage() {
  const t = useTranslations('proposals');
  const router = useRouter();
  const tier = useAppSelector((s) => s.auth.user?.tier ?? 'free');
  if (tier === 'free') {
    router.replace('/proposals');
    return;
  }
  useSetPageHeader({
    title: t('new.title'),
    showBackButton: true,
    onBack: () => router.push('/proposals'),
  });
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const initialDealId = searchParams.get('dealId') || '';
  const initialContactId = searchParams.get('contactId') || '';

  const [step, setStep] = useState<Step>(1);
  const [state, setState] = useState<WizardState>({
    title: '',
    template: (['service', 'project', 'retainer'] as const).includes(
      searchParams.get('template') as 'service' | 'project' | 'retainer',
    )
      ? (searchParams.get('template') as WizardState['template'])
      : '',
    contactId: initialContactId,
    contactName: '',
    contactEmail: '',
    dealId: initialDealId,
    dealName: '',
    brief: '',
    tone: 'professional',
    pricingMode: 'fixed',
    lineItems: [],
    fixedPriceCents: 0,
    hourlyRateCents: 0,
    estimatedHours: 0,
    proposalId: '',
    generationStatus: 'idle',
    generationStep: '',
    generationError: '',
    generationPercent: 0,
  });

  const { data: dealData } = useGetDealQuery(initialDealId, { skip: !initialDealId });
  const { data: contactPrefillData } = useGetContactQuery(initialContactId, {
    skip: !initialContactId || !!initialDealId,
  });

  const dealPrefillApplied = useRef(false);
  useEffect(() => {
    if (!dealData || dealPrefillApplied.current) return;
    dealPrefillApplied.current = true;
    setState((prev) => ({
      ...prev,
      dealId: initialDealId,
      dealName: dealData.name,
      contactId: dealData.contactId ?? prev.contactId,
      contactName: dealData.contactName ?? prev.contactName,
    }));
  }, [dealData, initialDealId]);

  const contactPrefillApplied = useRef(false);
  useEffect(() => {
    if (!contactPrefillData || contactPrefillApplied.current) return;
    contactPrefillApplied.current = true;
    setState((prev) => ({
      ...prev,
      contactId: initialContactId,
      contactName: `${contactPrefillData.firstName} ${contactPrefillData.lastName ?? ''}`.trim(),
      contactEmail: contactPrefillData.email ?? prev.contactEmail,
    }));
  }, [contactPrefillData, initialContactId]);

  const user = useAppSelector((s) => s.auth.user);
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';

  const [generateProposal] = useGenerateProposalMutation();

  // Track streamed sections for progressive display
  const [streamedSections, setStreamedSections] = useState<Array<{ id: string; title: string; type: string }>>([]);

  const { data: generatingProposalData } = useGetProposalQuery(state.proposalId, {
    skip: !state.proposalId || state.generationStatus !== 'generating',
    pollingInterval: state.generationStatus === 'generating' ? 3000 : 0,
  });

  useEffect(() => {
    if (!generatingProposalData) return;
    const status = (generatingProposalData as { status: string }).status;
    if (status === 'done' || status === 'draft') {
      setState((prev) => ({ ...prev, generationStatus: 'done' }));
      router.push(`/proposals/${state.proposalId}`);
    } else if (status === 'error') {
      setState((prev) => ({ ...prev, generationStatus: 'error' }));
    }
  }, [generatingProposalData, state.proposalId, router]);

  useRealtime(realtimeChannel, useCallback((msg) => {
    if (msg.type === 'proposal.streaming') {
      const data = msg as unknown as {
        proposalId: string;
        section: { id: string; title: string; type: string };
        sectionIndex: number;
        totalExpected: number;
        percent: number;
      };
      if (data.proposalId === state.proposalId) {
        setStreamedSections((prev) => {
          if (prev.some((s) => s.id === data.section.id)) return prev;
          return [...prev, data.section];
        });
        setState((prev) => ({
          ...prev,
          generationStep: `Writing: ${data.section.title}`,
          generationPercent: data.percent,
        }));
      }
    }
    if (msg.type === 'proposal.generation.progress') {
      const data = msg as unknown as { proposalId: string; message: string; percent: number };
      if (data.proposalId === state.proposalId) {
        setState((prev) => ({
          ...prev,
          generationStep: data.message,
          generationPercent: data.percent,
        }));
      }
    }
    if (msg.type === 'proposal.generation.complete') {
      const data = msg as unknown as { proposalId: string };
      if (data.proposalId === state.proposalId) {
        dispatch(proposalsApi.util.invalidateTags(['Proposals', { type: 'ProposalDetail', id: data.proposalId }]));
        router.push(`/proposals/${data.proposalId}`);
      }
    }
    if (msg.type === 'proposal.generation.failed') {
      const data = msg as unknown as { proposalId: string; error?: string };
      if (data.proposalId === state.proposalId) {
        setState((prev) => ({
          ...prev,
          generationStatus: 'error',
          generationError: data.error || '',
        }));
      }
    }
  }, [state.proposalId, router, dispatch])); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGenerate = async () => {
    setStep(3);
    setStreamedSections([]);
    setState((prev) => ({
      ...prev,
      generationStatus: 'generating',
      generationStep: '',
      generationPercent: 0,
    }));

    try {
      const totalCents = calcTotalCents(state);
      const payload = {
        title: state.title,
        template: state.template as string,
        contactId: state.contactId || undefined,
        dealId: state.dealId || undefined,
        brief: state.brief,
        tone: state.tone,
        pricing: {
          mode: state.pricingMode,
          lineItems: state.pricingMode === 'itemized' ? state.lineItems : undefined,
          fixedPriceCents: state.pricingMode === 'fixed' ? state.fixedPriceCents : undefined,
          hourlyRateCents: state.pricingMode === 'hourly' ? state.hourlyRateCents : undefined,
          estimatedHours: state.pricingMode === 'hourly' ? state.estimatedHours : undefined,
          subtotalCents: totalCents,
          totalCents,
        },
      };

      const res = await generateProposal(payload).unwrap();
      setState((prev) => ({ ...prev, proposalId: res.proposalId }));
    } catch {
      setState((prev) => ({
        ...prev,
        generationStatus: 'error',
        generationError: '',
      }));
    }
  };

  const handleCancel = () => {
    setStep(2);
    setState((prev) => ({
      ...prev,
      generationStatus: 'idle',
      generationStep: '',
      generationPercent: 0,
      proposalId: '',
    }));
  };

  const handleTryAgain = () => {
    setStep(2);
    setState((prev) => ({
      ...prev,
      generationStatus: 'idle',
      generationStep: '',
      generationPercent: 0,
    }));
  };

  const onChange = (patch: Partial<WizardState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  };

  return (
    <section className="flex min-h-full flex-col items-center bg-slate-50 p-6">
      <div className="w-full max-w-2xl">
        <Typography variant="bodySm" className="mb-8 text-slate-500">
          {t('new.stepOf', { step })}
        </Typography>

        <Card className="p-8">
          <StepIndicator step={step} t={t} />

          {step === 1 && (
            <Step1Context
              state={state}
              onChange={onChange}
              onContinue={() => setStep(2)}
              t={t}
            />
          )}

          {step === 2 && (
            <Step2Brief
              state={state}
              onChange={onChange}
              onBack={() => setStep(1)}
              onGenerate={handleGenerate}
              t={t}
            />
          )}

          {step === 3 && (
            <Step3Generating
              state={state}
              streamedSections={streamedSections}
              onCancel={handleCancel}
              onTryAgain={handleTryAgain}
              t={t}
            />
          )}
        </Card>
      </div>
    </section>
  );
}
