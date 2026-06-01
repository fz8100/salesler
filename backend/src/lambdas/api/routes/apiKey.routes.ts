import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/requireOwner';
import { apiKeyController } from '@/features/apiKeys/apiKey.controller';

export const apiKeyRouter = Router();
apiKeyRouter.use(authenticate);
apiKeyRouter.use(requireOwner);

apiKeyRouter.post('/', apiKeyController.create);
apiKeyRouter.get('/', apiKeyController.list);
apiKeyRouter.delete('/:id', apiKeyController.revoke);
