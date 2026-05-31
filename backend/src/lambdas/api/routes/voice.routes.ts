import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { voiceController } from '@/features/voice/voice.controller';

export const voiceRouter = Router();
voiceRouter.use(authenticate);

voiceRouter.get('/usage', voiceController.getUsage);
voiceRouter.post('/start', voiceController.startRecording);
voiceRouter.post('/:memoId/finalize', voiceController.finalizeRecording);
voiceRouter.get('/:memoId', voiceController.getById);
voiceRouter.get('/', voiceController.list);
voiceRouter.patch('/:memoId', voiceController.update);
voiceRouter.delete('/:memoId', voiceController.deleteMemo);
