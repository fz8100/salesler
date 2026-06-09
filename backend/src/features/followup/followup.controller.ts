import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { followupDraftService } from './followupDraft.service';
import { draftFollowupSchema, refineFollowupSchema } from './followup.schemas';

export const followupController = {
  // POST /followup/draft
  async draftFollowup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = draftFollowupSchema.parse(req.body);
      await followupDraftService.checkAndIncrementQuota(req.auth.workspaceId);
      const draftId = await followupDraftService.requestDraft(req.auth, input);
      ok(res, { draftId, status: 'generating' });
    } catch (err) {
      next(err);
    }
  },

  // GET /followup/draft/:draftId
  async getDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { draftId } = req.params;
      const draft = await followupDraftService.getDraft(req.auth.workspaceId, draftId!);
      if (!draft) {
        ok(res, { draftId, status: 'generating' });
        return;
      }
      ok(res, draft);
    } catch (err) {
      next(err);
    }
  },

  // POST /followup/refine
  async refineFollowup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = refineFollowupSchema.parse(req.body);
      const refinedText = await followupDraftService.refineDraft(req.auth, input);
      ok(res, { refinedText });
    } catch (err) {
      next(err);
    }
  },
};
