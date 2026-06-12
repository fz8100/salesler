import type { Request, Response, NextFunction } from 'express';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { ok } from '@/lib/response';
import { ddb, TABLE } from '@/lib/ddb';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { followupDraftService } from './followupDraft.service';
import { draftFollowupSchema, refineFollowupSchema } from './followup.schemas';

export const followupController = {
  // GET /followup/usage — pre-emptive quota check
  async getUsage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { workspaceId, tier } = req.auth;
      const limit = getEffectiveLimit(tier as Tier, 'ai_followup_drafts');
      const yearMonth = new Date().toISOString().slice(0, 7);

      const result = await ddb.send(
        new GetCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: `FOLLOWUP_USAGE#${yearMonth}` },
          ProjectionExpression: '#count',
          ExpressionAttributeNames: { '#count': 'count' },
        }),
      );

      const used = ((result.Item as { count?: number } | undefined)?.count) ?? 0;
      ok(res, {
        used,
        limit,
        remaining: limit === null ? null : Math.max(0, limit - used),
        tier,
      });
    } catch (err) {
      next(err);
    }
  },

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
