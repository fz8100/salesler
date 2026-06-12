import type { Request, Response, NextFunction } from 'express';
import { extensionService } from './extension.service';
import {
  ingestSchema,
  updateConversationSchema,
  heartbeatSchema,
  listConversationsQuerySchema,
} from './extension.schemas';
import type { AuthContext } from '@/features/auth/auth.types';

function getCtx(req: Request): AuthContext {
  return (req as Request & { ctx: AuthContext }).ctx;
}

export const extensionController = {
  async ingest(req: Request, res: Response, next: NextFunction) {
    try {
      const ctx = getCtx(req);
      const input = ingestSchema.parse(req.body);
      const result = await extensionService.ingestMessage(ctx, input);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  async listConversations(req: Request, res: Response, next: NextFunction) {
    try {
      const ctx = getCtx(req);
      const query = listConversationsQuerySchema.parse(req.query);
      const result = await extensionService.listConversations(ctx, query);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  async updateConversation(req: Request, res: Response, next: NextFunction) {
    try {
      const ctx = getCtx(req);
      const { source, id } = req.params;
      const input = updateConversationSchema.parse(req.body);
      await extensionService.updateConversation(ctx, source!, id!, input);
      res.json({ success: true });
    } catch (err) {
      next(err);
    }
  },

  async heartbeat(req: Request, res: Response, next: NextFunction) {
    try {
      const ctx = getCtx(req);
      const input = heartbeatSchema.parse(req.body);
      const result = extensionService.heartbeat(ctx, input);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
};
