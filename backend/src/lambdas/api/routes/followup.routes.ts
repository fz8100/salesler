import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { followupController } from '@/features/followup/followup.controller';

export const followupRouter = Router();
followupRouter.use(authenticate);

followupRouter.get('/usage', followupController.getUsage);
followupRouter.post('/draft', requireTier('solo'), followupController.draftFollowup);
followupRouter.get('/draft/:draftId', followupController.getDraft);
followupRouter.post('/refine', requireTier('solo'), followupController.refineFollowup);
