import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { integrationController } from '@/features/integrations/integration.controller';

export const integrationRouter = Router();
integrationRouter.use(authenticate);

// Gmail IMAP
integrationRouter.post('/gmail/test', integrationController.testGmail);
integrationRouter.post('/gmail/connect', integrationController.connectGmail);
integrationRouter.delete('/gmail/disconnect', integrationController.disconnectGmail);
integrationRouter.get('/gmail/status', integrationController.getGmailStatus);
integrationRouter.post('/gmail/sync-now', integrationController.syncNow);
integrationRouter.get('/gmail/sync-log', integrationController.getSyncLog);
integrationRouter.put('/gmail/config', integrationController.updateGmailConfig);
