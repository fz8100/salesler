/**
 * Barrel file — composes deal service sub-modules into a single export.
 *
 * The original single-file deal.service.ts was split for maintainability:
 *   - deal.service.crud.ts       — createDeal, getDeal, listDeals, updateDeal, deleteDeal
 *   - deal.service.lifecycle.ts  — closeDeal, markNotDeal, snoozeDeal, unsnoozeDeal,
 *                                  duplicateDeal, bulkUpdate, bulkDelete
 *   - deal.service.context.ts    — listActivities, addNote, getProvenance, exportDealsCSV
 *   - deal.service.stages.ts     — getStages, createStage, updateStage, deleteStage,
 *                                  resetStages, reorderStages
 *   - deal.helpers.ts            — buildSearchField helper
 *
 * The exported `dealService` shape is identical to the pre-split version.
 */
import { dealCrudService } from './deal.service.crud';
import { dealLifecycleService } from './deal.service.lifecycle';
import { dealContextService } from './deal.service.context';
import { dealStagesService } from './deal.service.stages';

export const dealService = {
  // ─── Basic CRUD ───
  createDeal: dealCrudService.createDeal,
  getDeal: dealCrudService.getDeal,
  listDeals: dealCrudService.listDeals,
  updateDeal: dealCrudService.updateDeal,
  deleteDeal: dealCrudService.deleteDeal,

  // ─── Lifecycle ───
  closeDeal: dealLifecycleService.closeDeal,
  markNotDeal: dealLifecycleService.markNotDeal,
  snoozeDeal: dealLifecycleService.snoozeDeal,
  unsnoozeDeal: dealLifecycleService.unsnoozeDeal,
  duplicateDeal: dealLifecycleService.duplicateDeal,
  bulkUpdate: dealLifecycleService.bulkUpdate,
  bulkDelete: dealLifecycleService.bulkDelete,

  // ─── Activity / Context ───
  listActivities: dealContextService.listActivities,
  addNote: dealContextService.addNote,
  getProvenance: dealContextService.getProvenance,
  exportDealsCSV: dealContextService.exportDealsCSV,

  // ─── Pipeline Stages ───
  getStages: dealStagesService.getStages,
  createStage: dealStagesService.createStage,
  updateStage: dealStagesService.updateStage,
  deleteStage: dealStagesService.deleteStage,
  resetStages: dealStagesService.resetStages,
  reorderStages: dealStagesService.reorderStages,
};
