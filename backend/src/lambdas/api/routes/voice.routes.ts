import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';
import { voiceController } from '@/features/voice/voice.controller';

export const voiceRouter = Router();
voiceRouter.use(authenticate);

voiceRouter.get('/usage', (req, res, next) => voiceController.getUsage(req, res, next));
voiceRouter.post('/start', requireTier('solo'), (req, res, next) => voiceController.startRecording(req, res, next));
voiceRouter.post('/:memoId/finalize', requireTier('solo'), (req, res, next) => voiceController.finalizeRecording(req, res, next));
voiceRouter.get('/:memoId', (req, res, next) => voiceController.getById(req, res, next));
voiceRouter.get('/', (req, res, next) => voiceController.list(req, res, next));
voiceRouter.patch('/:memoId', (req, res, next) => voiceController.update(req, res, next));
voiceRouter.delete('/:memoId', (req, res, next) => voiceController.deleteMemo(req, res, next));
