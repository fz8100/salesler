import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { followupController } from '@/features/followup/followup.controller';

export const followupRouter = Router();
followupRouter.use(authenticate);

followupRouter.get('/usage', (req, res, next) => followupController.getUsage(req, res, next));
followupRouter.post('/draft', requireTier('solo'), (req, res, next) => followupController.draftFollowup(req, res, next));
followupRouter.get('/draft/:draftId', (req, res, next) => followupController.getDraft(req, res, next));
followupRouter.post('/refine', requireTier('solo'), (req, res, next) => followupController.refineFollowup(req, res, next));
