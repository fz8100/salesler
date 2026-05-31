import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { proposalController } from '@/features/proposals/proposal.controller';

export const proposalRouter = Router();
proposalRouter.use(authenticate);

// Stats and utilities — must be before /:id to avoid route conflicts
proposalRouter.get('/stats', proposalController.getStats);
proposalRouter.post('/suggest-title', proposalController.suggestTitle);
proposalRouter.post('/generate', proposalController.generate);

// List
proposalRouter.get('/', proposalController.list);

// Single proposal CRUD
proposalRouter.get('/:id', proposalController.getProposal);
proposalRouter.patch('/:id', proposalController.updateProposal);
proposalRouter.delete('/:id', proposalController.deleteProposal);

// Section operations
proposalRouter.patch('/:id/sections/:sectionId', proposalController.updateSection);
proposalRouter.post('/:id/ai-edit', proposalController.aiEditSection);

// Sharing and lifecycle
proposalRouter.post('/:id/send', proposalController.sendProposal);
proposalRouter.post('/:id/get-link', proposalController.getShareLink);
proposalRouter.post('/:id/duplicate', proposalController.duplicateProposal);
