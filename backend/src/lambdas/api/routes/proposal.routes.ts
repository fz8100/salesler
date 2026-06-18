import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { proposalController } from '@/features/proposals/proposal.controller';

export const proposalRouter = Router();
proposalRouter.use(authenticate);

// Stats and utilities — must be before /:id to avoid route conflicts
proposalRouter.get('/stats', proposalController.getStats);
proposalRouter.get('/usage', proposalController.getUsage);
proposalRouter.post('/suggest-title', requireTier('solo'), proposalController.suggestTitle);
proposalRouter.post('/generate', requireTier('solo'), proposalController.generate);

// S12.03: Proposal templates — must be before /:id to avoid route conflicts
proposalRouter.get('/templates', proposalController.listTemplates);
proposalRouter.post('/templates', proposalController.createTemplate);
proposalRouter.get('/templates/:templateId', proposalController.getTemplate);
proposalRouter.delete('/templates/:templateId', proposalController.deleteTemplate);

// Create proposal from a saved template
proposalRouter.post('/create-from-template', proposalController.createFromTemplate);

// List
proposalRouter.get('/', proposalController.list);

// Single proposal CRUD
proposalRouter.get('/:id', proposalController.getProposal);
proposalRouter.patch('/:id', proposalController.updateProposal);
proposalRouter.delete('/:id', proposalController.deleteProposal);

// Section operations
proposalRouter.patch('/:id/sections/:sectionId', proposalController.updateSection);
proposalRouter.post('/:id/ai-edit', requireTier('solo'), proposalController.aiEditSection);

// Sharing and lifecycle
proposalRouter.post('/:id/send', proposalController.sendProposal);
proposalRouter.post('/:id/get-link', proposalController.getShareLink);
proposalRouter.post('/:id/duplicate', proposalController.duplicateProposal);
