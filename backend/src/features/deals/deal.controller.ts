import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { dealService } from './deal.service';
import { emailRepository } from '@/features/email/email.repository';
import {
  createDealSchema,
  updateDealSchema,
  closeDealSchema,
  addNoteSchema,
  listDealsQuerySchema,
  createStageSchema,
  updateStageSchema,
  reorderStagesSchema,
  snoozeDealSchema,
  bulkUpdateSchema,
  bulkDeleteSchema,
} from './deal.schemas';

export const dealController = {
  // ─── Deals ───

  async listDeals(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listDealsQuerySchema.parse(req.query);
      const result = await dealService.listDeals(req.auth, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deal = await dealService.getDeal(req.auth, req.params.id);
      ok(res, deal);
    } catch (err) {
      next(err);
    }
  },

  async createDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createDealSchema.parse(req.body);
      const deal = await dealService.createDeal(req.auth, input);
      created(res, deal);
    } catch (err) {
      next(err);
    }
  },

  async updateDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateDealSchema.parse(req.body);
      await dealService.updateDeal(req.auth, req.params.id, input);
      ok(res, { message: 'Deal updated' });
    } catch (err) {
      next(err);
    }
  },

  async closeDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = closeDealSchema.parse(req.body);
      await dealService.closeDeal(req.auth, req.params.id, input);
      ok(res, { message: 'Deal closed' });
    } catch (err) {
      next(err);
    }
  },

  async deleteDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await dealService.deleteDeal(req.auth, req.params.id);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async markNotDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      await dealService.markNotDeal(req.auth, req.params.id, reason);
      ok(res, { message: 'Deal archived as not a deal' });
    } catch (err) {
      next(err);
    }
  },

  async getProvenance(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const provenance = await dealService.getProvenance(req.auth, req.params.id);
      ok(res, provenance);
    } catch (err) {
      next(err);
    }
  },

  // ─── Email Context ───

  async getEmailContext(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deal = await dealService.getDeal(req.auth, req.params.id);

      // Find emails linked to this deal
      let emails = await emailRepository.listByDeal(req.auth.workspaceId, req.params.id, 10);

      // If no linked emails, try the source email that created the deal
      if (emails.length === 0 && deal.sourceEmailId) {
        const sourceEmail = await emailRepository.getById(req.auth.workspaceId, deal.sourceEmailId);
        if (sourceEmail) {
          emails = [sourceEmail];
        }
      }

      if (emails.length === 0) {
        ok(res, { hasEmailContext: false });
        return;
      }

      // Get the thread from the most recent email (SK is reverse timestamp, first = newest)
      const latestEmail = emails[0];
      const thread = await emailRepository.listByThread(req.auth.workspaceId, latestEmail.threadId);

      if (thread.length === 0) {
        ok(res, { hasEmailContext: false });
        return;
      }

      // Thread is in chronological order (GSI8 ScanIndexForward=true)
      const lastMessage = thread[thread.length - 1];
      const replyToEmail = lastMessage.direction === 'inbound' ? lastMessage.from : lastMessage.to[0];
      const replySubject = lastMessage.subject.startsWith('Re:')
        ? lastMessage.subject
        : `Re: ${lastMessage.subject}`;

      ok(res, {
        hasEmailContext: true,
        threadId: latestEmail.threadId,
        replyToEmail,
        replySubject,
        fromEmail: lastMessage.integrationEmail,
        inReplyTo: lastMessage.messageId,
      });
    } catch (err) {
      next(err);
    }
  },

  // ─── Snooze / Duplicate / Bulk ───

  async snoozeDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = snoozeDealSchema.parse(req.body);
      await dealService.snoozeDeal(req.auth, req.params.id, input.until);
      ok(res, { message: 'Deal snoozed' });
    } catch (err) {
      next(err);
    }
  },

  async unsnoozeDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await dealService.unsnoozeDeal(req.auth, req.params.id);
      ok(res, { message: 'Deal unsnoozed' });
    } catch (err) {
      next(err);
    }
  },

  async duplicateDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const deal = await dealService.duplicateDeal(req.auth, req.params.id);
      created(res, deal);
    } catch (err) {
      next(err);
    }
  },

  async bulkUpdate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = bulkUpdateSchema.parse(req.body);
      const result = await dealService.bulkUpdate(req.auth, input);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async bulkDelete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = bulkDeleteSchema.parse(req.body);
      const result = await dealService.bulkDelete(req.auth, input);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async exportCSV(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { stage, q } = req.query as { stage?: string; q?: string };
      const csv = await dealService.exportDealsCSV(req.auth, { stage, q });
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="deals.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  },

  // ─── Activities ───

  async listActivities(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await dealService.listActivities(req.auth, req.params.id, {
        cursor: req.query.cursor as string | undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async addNote(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = addNoteSchema.parse(req.body);
      const activity = await dealService.addNote(req.auth, req.params.id, input);
      created(res, activity);
    } catch (err) {
      next(err);
    }
  },

  // ─── Pipeline Stages ───

  async getStages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stages = await dealService.getStages(req.auth);
      ok(res, { stages });
    } catch (err) {
      next(err);
    }
  },

  async createStage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createStageSchema.parse(req.body);
      const stage = await dealService.createStage(req.auth, input);
      created(res, stage);
    } catch (err) {
      next(err);
    }
  },

  async updateStage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateStageSchema.parse(req.body);
      await dealService.updateStage(req.auth, req.params.stageId, input);
      ok(res, { message: 'Stage updated' });
    } catch (err) {
      next(err);
    }
  },

  async deleteStage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await dealService.deleteStage(req.auth, req.params.stageId);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async resetStages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stages = await dealService.resetStages(req.auth);
      ok(res, { stages });
    } catch (err) {
      next(err);
    }
  },

  async reorderStages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = reorderStagesSchema.parse(req.body);
      const stages = await dealService.reorderStages(req.auth, input.stageIds);
      ok(res, { stages });
    } catch (err) {
      next(err);
    }
  },
};
