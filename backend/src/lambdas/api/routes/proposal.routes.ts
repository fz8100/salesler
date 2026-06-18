import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { proposalController } from '@/features/proposals/proposal.controller';

export const proposalRouter = Router();
proposalRouter.use(authenticate);

// Stats and utilities — must be before /:id to avoid route conflicts
proposalRouter.get('/stats', (req, res, next) => proposalController.getStats(req, res, next));
proposalRouter.get('/usage', (req, res, next) => proposalController.getUsage(req, res, next));
proposalRouter.post('/suggest-title', requireTier('solo'), (req, res, next) => proposalController.suggestTitle(req, res, next));
proposalRouter.post('/generate', requireTier('solo'), (req, res, next) => proposalController.generate(req, res, next));

// S12.03: Proposal templates — must be before /:id to avoid route conflicts
proposalRouter.get('/templates', (req, res, next) => proposalController.listTemplates(req, res, next));
proposalRouter.post('/templates', (req, res, next) => proposalController.createTemplate(req, res, next));
proposalRouter.get('/templates/:templateId', (req, res, next) => proposalController.getTemplate(req, res, next));
proposalRouter.delete('/templates/:templateId', (req, res, next) => proposalController.deleteTemplate(req, res, next));

// Create proposal from a saved template
proposalRouter.post('/create-from-template', (req, res, next) => proposalController.createFromTemplate(req, res, next));

// List
proposalRouter.get('/', (req, res, next) => proposalController.list(req, res, next));

// Single proposal CRUD
proposalRouter.get('/:id', (req, res, next) => proposalController.getProposal(req, res, next));
proposalRouter.patch('/:id', (req, res, next) => proposalController.updateProposal(req, res, next));
proposalRouter.delete('/:id', (req, res, next) => proposalController.deleteProposal(req, res, next));

// Section operations
proposalRouter.patch('/:id/sections/:sectionId', (req, res, next) => proposalController.updateSection(req, res, next));
proposalRouter.post('/:id/ai-edit', requireTier('solo'), (req, res, next) => proposalController.aiEditSection(req, res, next));

// Sharing and lifecycle
proposalRouter.post('/:id/send', (req, res, next) => proposalController.sendProposal(req, res, next));
proposalRouter.post('/:id/get-link', (req, res, next) => proposalController.getShareLink(req, res, next));
proposalRouter.post('/:id/duplicate', (req, res, next) => proposalController.duplicateProposal(req, res, next));
