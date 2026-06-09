import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { dealController } from '@/features/deals/deal.controller';

export const dealRouter = Router();
dealRouter.use(authenticate);

// Pipeline stages — must be registered before /:id parametric routes
// so that /stages/* is not swallowed by /:id with id='stages'
dealRouter.get('/stages/list', dealController.getStages);
dealRouter.post('/stages', dealController.createStage);
dealRouter.patch('/stages/:stageId', dealController.updateStage);
dealRouter.delete('/stages/:stageId', dealController.deleteStage);
dealRouter.post('/stages/reorder', dealController.reorderStages);

// Deals CRUD
dealRouter.get('/', dealController.listDeals);
dealRouter.post('/', dealController.createDeal);
dealRouter.get('/:id', dealController.getDeal);
dealRouter.patch('/:id', dealController.updateDeal);
dealRouter.delete('/:id', dealController.deleteDeal);
dealRouter.post('/:id/close', dealController.closeDeal);
dealRouter.post('/:id/mark-not-deal', dealController.markNotDeal);
dealRouter.get('/:id/provenance', dealController.getProvenance);
dealRouter.get('/:id/email-context', dealController.getEmailContext);

// Deal activities
dealRouter.get('/:id/activities', dealController.listActivities);
dealRouter.post('/:id/activities/note', dealController.addNote);
