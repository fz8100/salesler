import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/requireOwner';
import { requireTier } from '../middleware/requireTier';
import { apiKeyController } from '@/features/apiKeys/apiKey.controller';

export const apiKeyRouter = Router();
apiKeyRouter.use(authenticate);
apiKeyRouter.use(requireOwner);
apiKeyRouter.use(requireTier('team'));

apiKeyRouter.post('/', (req, res, next) => apiKeyController.create(req, res, next));
apiKeyRouter.get('/', (req, res, next) => apiKeyController.list(req, res, next));
apiKeyRouter.delete('/:id', (req, res, next) => apiKeyController.revoke(req, res, next));
