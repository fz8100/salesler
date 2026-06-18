import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { extensionController } from '@/features/extension/extension.controller';

export const extensionRouter = Router();

// Chrome extension requires Solo plan or higher (Free tier excluded)
extensionRouter.use(authenticate);
extensionRouter.use(requireTier('solo'));

extensionRouter.post('/ingest', (req, res, next) => extensionController.ingest(req, res, next));
extensionRouter.get('/conversations', (req, res, next) => extensionController.listConversations(req, res, next));
extensionRouter.patch('/conversations/:source/:id', (req, res, next) => extensionController.updateConversation(req, res, next));
extensionRouter.post('/heartbeat', (req, res, next) => extensionController.heartbeat(req, res, next));
