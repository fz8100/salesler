import { proposalGenerationService } from '@/features/ai/proposalGeneration.service';

export interface ProposalGenerateDetail {
  workspaceId: string;
  proposalId: string;
}

export async function handleProposalGenerate(detail: ProposalGenerateDetail): Promise<void> {
  const { workspaceId, proposalId } = detail;
  await proposalGenerationService.generateProposal(workspaceId, proposalId);
}
