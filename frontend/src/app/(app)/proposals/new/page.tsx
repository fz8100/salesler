'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import NewProposalWizard from './NewProposalWizard';

export default function NewProposalPage() {
  const router = useRouter();
  const tier = useAppSelector((s) => s.auth.user?.tier ?? 'free');

  useEffect(() => {
    if (tier === 'free') {
      router.replace('/proposals');
    }
  }, [tier, router]);

  if (tier === 'free') return null;

  return <NewProposalWizard />;
}
