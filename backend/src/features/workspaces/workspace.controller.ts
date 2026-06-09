import type { Request, Response, NextFunction } from 'express';
import { ok, created } from '@/lib/response';
import { workspaceService } from './workspace.service';
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  switchWorkspaceSchema,
} from './workspace.schemas';

export const workspaceController = {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspaces = await workspaceService.listForUser(req.auth.userId);
      ok(res, workspaces);
    } catch (err) {
      next(err);
    }
  },

  async get(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const workspace = await workspaceService.get(req.auth, req.params.id);
      ok(res, workspace);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createWorkspaceSchema.parse(req.body);
      const workspace = await workspaceService.create(req.auth, input);
      created(res, workspace);
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateWorkspaceSchema.parse(req.body);
      await workspaceService.update(req.auth, req.params.id, input);
      ok(res, { message: 'Workspace updated' });
    } catch (err) {
      next(err);
    }
  },

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { password } = req.body as { password?: string };
      if (!password) {
        res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Password is required' } });
        return;
      }
      await workspaceService.delete(req.auth, req.params.id, password);
      ok(res, { message: 'Workspace deleted' });
    } catch (err) {
      next(err);
    }
  },

  async switchWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { workspaceId } = switchWorkspaceSchema.parse(req.body);
      const result = await workspaceService.switchWorkspace(req.auth, workspaceId);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },
};
