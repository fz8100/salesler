'use client';

import { useRouter } from 'next/navigation';
import { useAppSelector } from '@/store/hooks';
import NewProposalWizard from './NewProposalWizard';

export default function NewProposalPage() {
  const router = useRouter();
  const tier = useAppSelector((s) => s.auth.user?.tier ?? 'free');

  if (tier === 'free') {
    router.replace('/proposals');
    return null;
  }

  return <NewProposalWizard />;
}
