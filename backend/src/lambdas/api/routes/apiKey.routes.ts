import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/requireOwner';
import { requireTier } from '../middleware/requireTier';
import { apiKeyController } from '@/features/apiKeys/apiKey.controller';

export const apiKeyRouter = Router();
apiKeyRouter.use(authenticate);
apiKeyRouter.use(requireOwner);
apiKeyRouter.use(requireTier('team'));

apiKeyRouter.post('/', apiKeyController.create);
apiKeyRouter.get('/', apiKeyController.list);
apiKeyRouter.delete('/:id', apiKeyController.revoke);
