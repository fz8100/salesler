import { Router } from 'express';
import { publicProposalController } from '@/features/proposals/publicProposal.controller';

export const publicRouter = Router();

// No auth middleware — token-based access for proposal recipients

publicRouter.get('/:token', publicProposalController.getProposal);
publicRouter.post('/:token/view-event', publicProposalController.recordView);
publicRouter.post('/:token/scroll-depth', publicProposalController.recordScrollDepth);
publicRouter.post('/:token/sign', publicProposalController.signProposal);
publicRouter.post('/:token/decline', publicProposalController.declineProposal);
