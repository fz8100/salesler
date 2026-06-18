import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { dealController } from '@/features/deals/deal.controller';
import { followupController } from '@/features/followup/followup.controller';

export const dealRouter = Router();
dealRouter.use(authenticate);

// Pipeline stages — must be registered before /:id parametric routes
// so that /stages/* is not swallowed by /:id with id='stages'
dealRouter.get('/stages/list', (req, res, next) => dealController.getStages(req, res, next));
dealRouter.post('/stages', (req, res, next) => dealController.createStage(req, res, next));
dealRouter.patch('/stages/:stageId', (req, res, next) => dealController.updateStage(req, res, next));
dealRouter.delete('/stages/:stageId', (req, res, next) => dealController.deleteStage(req, res, next));
dealRouter.post('/stages/reorder', (req, res, next) => dealController.reorderStages(req, res, next));
dealRouter.post('/stages/reset', (req, res, next) => dealController.resetStages(req, res, next));

// Bulk operations — must be before /:id parametric routes
dealRouter.post('/bulk-update', (req, res, next) => dealController.bulkUpdate(req, res, next));
dealRouter.post('/bulk-delete', (req, res, next) => dealController.bulkDelete(req, res, next));
dealRouter.get('/export', (req, res, next) => dealController.exportCSV(req, res, next));

// Deals CRUD
dealRouter.get('/', (req, res, next) => dealController.listDeals(req, res, next));
dealRouter.post('/', (req, res, next) => dealController.createDeal(req, res, next));
dealRouter.get('/:id', (req, res, next) => dealController.getDeal(req, res, next));
dealRouter.patch('/:id', (req, res, next) => dealController.updateDeal(req, res, next));
dealRouter.delete('/:id', (req, res, next) => dealController.deleteDeal(req, res, next));
dealRouter.post('/:id/close', (req, res, next) => dealController.closeDeal(req, res, next));
dealRouter.post('/:id/mark-not-deal', (req, res, next) => dealController.markNotDeal(req, res, next));
dealRouter.post('/:id/snooze', (req, res, next) => dealController.snoozeDeal(req, res, next));
dealRouter.post('/:id/unsnooze', (req, res, next) => dealController.unsnoozeDeal(req, res, next));
dealRouter.post('/:id/duplicate', (req, res, next) => dealController.duplicateDeal(req, res, next));
dealRouter.get('/:id/provenance', (req, res, next) => dealController.getProvenance(req, res, next));
dealRouter.get('/:id/email-context', (req, res, next) => dealController.getEmailContext(req, res, next));

// Deal activities
dealRouter.get('/:id/activities', (req, res, next) => dealController.listActivities(req, res, next));
dealRouter.post('/:id/activities/note', (req, res, next) => dealController.addNote(req, res, next));

// Spec-compliant alias: POST /deals/:id/draft-followup → followup draft handler
dealRouter.post('/:id/draft-followup', (req, res, next) => followupController.draftFollowup(req, res, next));
