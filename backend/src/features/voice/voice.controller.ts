import type { Request, Response, NextFunction } from 'express';
import { ok, noContent } from '@/lib/response';
import { voiceMemoService } from './voiceMemo.service';
import {
  startRecordingSchema,
  finalizeRecordingSchema,
  updateMemoSchema,
  listMemosSchema,
} from './voice.schemas';

export const voiceController = {
  // GET /voice/usage
  async getUsage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const usage = await voiceMemoService.getUsage(req.auth.workspaceId);
      ok(res, usage);
    } catch (err) {
      next(err);
    }
  },

  // POST /voice/start
  async startRecording(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = startRecordingSchema.parse(req.body);
      const result = await voiceMemoService.startRecording(req.auth, input);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // POST /voice/:memoId/finalize
  async finalizeRecording(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = finalizeRecordingSchema.parse(req.body);
      await voiceMemoService.finalizeRecording(req.auth, req.params.memoId, input);
      ok(res, { status: 'processing' });
    } catch (err) {
      next(err);
    }
  },

  // GET /voice/:memoId
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const memo = await voiceMemoService.getById(req.auth, req.params.memoId);
      ok(res, memo);
    } catch (err) {
      next(err);
    }
  },

  // GET /voice
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = listMemosSchema.parse(req.query);
      if (input.dealId) {
        const memos = await voiceMemoService.listByDeal(req.auth, input.dealId, input.limit);
        ok(res, { memos });
      } else {
        const result = await voiceMemoService.list(req.auth, input.limit, input.cursor);
        ok(res, result);
      }
    } catch (err) {
      next(err);
    }
  },

  // PATCH /voice/:memoId
  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateMemoSchema.parse(req.body);
      await voiceMemoService.update(req.auth, req.params.memoId, input);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  // DELETE /voice/:memoId
  async deleteMemo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await voiceMemoService.deleteMemo(req.auth, req.params.memoId);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },
};
