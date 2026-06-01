import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { apiKeyService } from './apiKey.service';
import { createApiKeySchema, listApiKeysSchema } from './apiKey.schemas';

export const apiKeyController = {
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createApiKeySchema.parse(req.body);
      const result = await apiKeyService.createKey(req.auth, input);
      created(res, result);
    } catch (err) {
      next(err);
    }
  },

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listApiKeysSchema.parse(req.query);
      const keys = await apiKeyService.listKeys(req.auth, query.limit);
      ok(res, { keys });
    } catch (err) {
      next(err);
    }
  },

  async revoke(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await apiKeyService.revokeKey(req.auth, req.params.id);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },
};
