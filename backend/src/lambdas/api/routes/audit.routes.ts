import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { auditController } from '@/features/audit/audit.controller';

export const auditRouter = Router();
auditRouter.use(authenticate);

auditRouter.get('/', (req, res, next) => auditController.listLogs(req, res, next));
auditRouter.get('/export', (req, res, next) => auditController.exportCsv(req, res, next));
auditRouter.get('/me', (req, res, next) => auditController.getUserActivity(req, res, next));
