import { Router } from 'express';
import { publicProposalController } from '@/features/proposals/publicProposal.controller';

export const publicRouter = Router();

// No auth middleware — token-based access for proposal recipients

publicRouter.get('/:token', (req, res, next) => publicProposalController.getProposal(req, res, next));
publicRouter.post('/:token/view-event', (req, res, next) => publicProposalController.recordView(req, res, next));
publicRouter.post('/:token/scroll-depth', (req, res, next) => publicProposalController.recordScrollDepth(req, res, next));
publicRouter.post('/:token/sign', (req, res, next) => publicProposalController.signProposal(req, res, next));
publicRouter.post('/:token/decline', (req, res, next) => publicProposalController.declineProposal(req, res, next));
