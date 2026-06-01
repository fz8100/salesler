import type { Request, Response, NextFunction } from 'express';
import { searchQuerySchema } from './search.schemas';
import { searchService } from './search.service';
import { ok } from '@/lib/response';

export const searchController = {
  async search(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = searchQuerySchema.parse(req.query);
      const result = await searchService.search(req.auth, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },
};
