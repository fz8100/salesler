'use client';

import { useParams, useRouter } from 'next/navigation';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import ProposalEditor from './ProposalEditor';

export default function ProposalEditorPage() {
  const params = useParams();
  const router = useRouter();
  const proposalId = params.id as string;

  useSetPageHeader({
    title: 'Proposal',
    showBackButton: true,
    onBack: () => router.push('/proposals'),
  });

  return <ProposalEditor proposalId={proposalId} />;
}
