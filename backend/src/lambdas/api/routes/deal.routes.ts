import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { dealController } from '@/features/deals/deal.controller';
import { followupController } from '@/features/followup/followup.controller';

export const dealRouter = Router();
dealRouter.use(authenticate);

// Pipeline stages — must be registered before /:id parametric routes
// so that /stages/* is not swallowed by /:id with id='stages'
dealRouter.get('/stages/list', dealController.getStages);
dealRouter.post('/stages', dealController.createStage);
dealRouter.patch('/stages/:stageId', dealController.updateStage);
dealRouter.delete('/stages/:stageId', dealController.deleteStage);
dealRouter.post('/stages/reorder', dealController.reorderStages);
dealRouter.post('/stages/reset', dealController.resetStages);

// Bulk operations — must be before /:id parametric routes
dealRouter.post('/bulk-update', dealController.bulkUpdate);
dealRouter.post('/bulk-delete', dealController.bulkDelete);
dealRouter.get('/export', dealController.exportCSV);

// Deals CRUD
dealRouter.get('/', dealController.listDeals);
dealRouter.post('/', dealController.createDeal);
dealRouter.get('/:id', dealController.getDeal);
dealRouter.patch('/:id', dealController.updateDeal);
dealRouter.delete('/:id', dealController.deleteDeal);
dealRouter.post('/:id/close', dealController.closeDeal);
dealRouter.post('/:id/mark-not-deal', dealController.markNotDeal);
dealRouter.post('/:id/snooze', dealController.snoozeDeal);
dealRouter.post('/:id/unsnooze', dealController.unsnoozeDeal);
dealRouter.post('/:id/duplicate', dealController.duplicateDeal);
dealRouter.get('/:id/provenance', dealController.getProvenance);
dealRouter.get('/:id/email-context', dealController.getEmailContext);

// Deal activities
dealRouter.get('/:id/activities', dealController.listActivities);
dealRouter.post('/:id/activities/note', dealController.addNote);

// Spec-compliant alias: POST /deals/:id/draft-followup → followup draft handler
dealRouter.post('/:id/draft-followup', followupController.draftFollowup);
