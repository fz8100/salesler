import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { extensionController } from '@/features/extension/extension.controller';

export const extensionRouter = Router();

// Chrome extension requires Solo plan or higher (Free tier excluded)
extensionRouter.use(authenticate);
extensionRouter.use(requireTier('solo'));

extensionRouter.post('/ingest', extensionController.ingest);
extensionRouter.get('/conversations', extensionController.listConversations);
extensionRouter.patch('/conversations/:source/:id', extensionController.updateConversation);
extensionRouter.post('/heartbeat', extensionController.heartbeat);
