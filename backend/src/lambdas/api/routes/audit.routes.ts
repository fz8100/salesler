import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { auditController } from '@/features/audit/audit.controller';

export const auditRouter = Router();
auditRouter.use(authenticate);

auditRouter.get('/', auditController.listLogs);
auditRouter.get('/export', auditController.exportCsv);
auditRouter.get('/me', auditController.getUserActivity);
