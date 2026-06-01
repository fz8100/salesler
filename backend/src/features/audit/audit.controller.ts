import type { Request, Response, NextFunction } from 'express';
import { listAuditLogsSchema, exportAuditLogsSchema, userActivitySchema } from './audit.schemas';
import { auditService } from './audit.service';
import { ok, error as errorResponse } from '@/lib/response';
import { AuthorizationError } from '@/lib/errors';

export const auditController = {
  async listLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.auth.role !== 'owner') throw new AuthorizationError('Owner role required');
      if (req.auth.tier !== 'team') {
        errorResponse(res, 403, 'FEATURE_NOT_AVAILABLE', 'Audit logs require Team tier');
        return;
      }
      const query = listAuditLogsSchema.parse(req.query);
      const result = await auditService.listLogs(req.auth, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async exportCsv(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.auth.role !== 'owner') throw new AuthorizationError('Owner role required');
      if (req.auth.tier !== 'team') {
        errorResponse(res, 403, 'FEATURE_NOT_AVAILABLE', 'Audit logs require Team tier');
        return;
      }
      const query = exportAuditLogsSchema.parse(req.query);
      const csv = await auditService.exportCsv(req.auth, query);
      const date = new Date().toISOString().split('T')[0];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="audit-logs-${date}.csv"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  },

  async getUserActivity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = userActivitySchema.parse(req.query);
      const result = await auditService.getUserActivity(req.auth.userId, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },
};
