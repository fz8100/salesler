import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { extensionController } from '@/features/extension/extension.controller';

export const extensionRouter = Router();

// Chrome extension is available for all tiers (Free included)
extensionRouter.use(authenticate);

extensionRouter.post('/ingest', extensionController.ingest);
extensionRouter.get('/conversations', extensionController.listConversations);
extensionRouter.patch('/conversations/:source/:id', extensionController.updateConversation);
extensionRouter.post('/heartbeat', extensionController.heartbeat);
