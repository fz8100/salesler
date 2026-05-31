import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { brandVoiceService } from './brandVoice.service';
import { updateBrandVoiceSchema, brandVoicePreviewSchema } from './brandVoice.schemas';

export const brandVoiceController = {
  async get(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const voice = await brandVoiceService.get(req.auth);
      ok(res, voice);
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateBrandVoiceSchema.parse(req.body);
      const voice = await brandVoiceService.update(req.auth, input);
      ok(res, { brandVoice: voice, cacheInvalidatedAt: new Date().toISOString() });
    } catch (err) {
      next(err);
    }
  },

  async preview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = brandVoicePreviewSchema.parse(req.body);
      const text = await brandVoiceService.preview(req.auth, input);
      ok(res, { preview: text });
    } catch (err) {
      next(err);
    }
  },

  async reset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const voice = await brandVoiceService.reset(req.auth);
      ok(res, { brandVoice: voice });
    } catch (err) {
      next(err);
    }
  },
};
