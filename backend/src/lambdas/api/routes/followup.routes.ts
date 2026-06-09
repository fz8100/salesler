import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { followupController } from '@/features/followup/followup.controller';

export const followupRouter = Router();
followupRouter.use(authenticate);

followupRouter.post('/draft', followupController.draftFollowup);
followupRouter.get('/draft/:draftId', followupController.getDraft);
followupRouter.post('/refine', followupController.refineFollowup);
