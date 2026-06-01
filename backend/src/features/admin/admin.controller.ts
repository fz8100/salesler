import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { adminService } from './admin.service';
import {
  listWorkspacesSchema,
  listUsersSchema,
  adminAuditSchema,
  suspendWorkspaceSchema,
  unsuspendWorkspaceSchema,
  lockUserSchema,
  unlockUserSchema,
  forcePasswordResetSchema,
  resendVerificationSchema,
} from './admin.schemas';

export const adminController = {
  async getOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.getOverview(req.auth);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async listWorkspaces(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listWorkspacesSchema.parse(req.query);
      const data = await adminService.listWorkspaces(req.auth, query);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async getWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.getWorkspaceDetail(req.auth, req.params.id);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async suspendWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = suspendWorkspaceSchema.parse(req.body);
      await adminService.confirmPassword(req.auth, body.password);
      await adminService.suspendWorkspace(req.auth, req.params.id, body.reason);
      ok(res, { suspended: true });
    } catch (err) { next(err); }
  },

  async unsuspendWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = unsuspendWorkspaceSchema.parse(req.body);
      await adminService.confirmPassword(req.auth, body.password);
      await adminService.unsuspendWorkspace(req.auth, req.params.id);
      ok(res, { suspended: false });
    } catch (err) { next(err); }
  },

  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listUsersSchema.parse(req.query);
      const data = await adminService.listUsers(req.auth, query);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async getUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.getUserDetail(req.auth, req.params.id);
      ok(res, data);
    } catch (err) { next(err); }
  },

  async lockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = lockUserSchema.parse(req.body);
      await adminService.confirmPassword(req.auth, body.password);
      await adminService.lockUser(req.auth, req.params.id, body.reason);
      ok(res, { locked: true });
    } catch (err) { next(err); }
  },

  async unlockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = unlockUserSchema.parse(req.body);
      await adminService.confirmPassword(req.auth, body.password);
      await adminService.unlockUser(req.auth, req.params.id);
      ok(res, { locked: false });
    } catch (err) { next(err); }
  },

  async forcePasswordReset(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = forcePasswordResetSchema.parse(req.body);
      await adminService.confirmPassword(req.auth, body.password);
      await adminService.forcePasswordReset(req.auth, req.params.id);
      ok(res, { success: true });
    } catch (err) { next(err); }
  },

  async resendVerification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = resendVerificationSchema.parse(req.body);
      await adminService.confirmPassword(req.auth, body.password);
      await adminService.resendVerification(req.auth, req.params.id);
      ok(res, { success: true });
    } catch (err) { next(err); }
  },

  async listAudit(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = adminAuditSchema.parse(req.query);
      const audit = await adminService.listAudit(req.auth, {
        limit: query.limit,
        cursor: query.cursor,
        type: query.type,
        workspace: query.workspace,
        actor: query.actor,
        from: query.from,
        to: query.to,
      });
      ok(res, audit);
    } catch (err) { next(err); }
  },

  async getSystemInfo(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.getSystemInfo();
      ok(res, data);
    } catch (err) { next(err); }
  },

  async getHealth(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.getHealth();
      ok(res, data);
    } catch (err) { next(err); }
  },
};
