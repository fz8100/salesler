import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { integrationController } from '@/features/integrations/integration.controller';

export const integrationRouter = Router();
integrationRouter.use(authenticate);

// Gmail IMAP
integrationRouter.post('/gmail/test', (req, res, next) => integrationController.testGmail(req, res, next));
integrationRouter.post('/gmail/connect', (req, res, next) => integrationController.connectGmail(req, res, next));
integrationRouter.delete('/gmail/disconnect', (req, res, next) => integrationController.disconnectGmail(req, res, next));
integrationRouter.get('/gmail/status', (req, res, next) => integrationController.getGmailStatus(req, res, next));
integrationRouter.post('/gmail/sync-now', (req, res, next) => integrationController.syncNow(req, res, next));
integrationRouter.get('/gmail/sync-log', (req, res, next) => integrationController.getSyncLog(req, res, next));
integrationRouter.put('/gmail/config', (req, res, next) => integrationController.updateGmailConfig(req, res, next));
