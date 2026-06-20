import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { inviteService } from './invite.service';
import { createInviteSchema, updateMemberRoleSchema } from './invite.schemas';

export const inviteController = {
  /** POST /workspaces/:id/invites */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createInviteSchema.parse(req.body);
      const { invite } = await inviteService.create(req.auth, req.params.id, input);
      created(res, {
        id: invite.inviteId,
        email: invite.email,
        role: invite.role,
        expiresAt: new Date(invite.expiresAt * 1000).toISOString(),
        createdAt: invite.createdAt,
      });
    } catch (err) {
      next(err);
    }
  },

  /** GET /workspaces/:id/invites */
  async listByWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const invites = await inviteService.listByWorkspace(req.auth, req.params.id);
      ok(res, {
        invites: invites.map((inv) => ({
          id: inv.inviteId,
          email: inv.email,
          role: inv.role,
          status: inv.status,
          createdAt: inv.createdAt,
          expiresAt: new Date(inv.expiresAt * 1000).toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  },

  /** DELETE /workspaces/:id/invites/:inviteId */
  async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await inviteService.cancel(req.auth, req.params.id, req.params.inviteId);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  /** GET /invites/:token (public — no auth required) */
  async getByToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await inviteService.getByToken(req.params.token);
      ok(res, {
        email: result.invite.email,
        role: result.invite.role,
        workspaceName: result.workspaceName,
        inviterName: result.inviterName,
        expiresAt: new Date(result.invite.expiresAt * 1000).toISOString(),
      });
    } catch (err) {
      next(err);
    }
  },

  /** POST /invites/:token/accept (authenticated) */
  async accept(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await inviteService.accept(req.auth, req.params.token);
      ok(res, {
        workspaceId: result.workspaceId,
        workspaceName: result.workspaceName,
        role: result.role,
        joinedAt: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  },

  /** GET /workspaces/:id/members */
  async listMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await inviteService.listMembers(req.auth, req.params.id);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  /** POST /workspaces/:id/members/:userId/remove */
  async removeMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await inviteService.removeMember(req.auth, req.params.id, req.params.userId);
      ok(res, { message: 'Member removed' });
    } catch (err) {
      next(err);
    }
  },

  /** POST /workspaces/:id/invites/:inviteId/resend */
  async resend(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const invite = await inviteService.resend(req.auth, req.params.id, req.params.inviteId);
      ok(res, {
        id: invite.inviteId,
        email: invite.email,
        role: invite.role,
        status: invite.status,
        createdAt: invite.createdAt,
        expiresAt: new Date(invite.expiresAt * 1000).toISOString(),
      });
    } catch (err) {
      next(err);
    }
  },

  /** POST /workspaces/:id/leave */
  async leave(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await inviteService.leave(req.auth, req.params.id);
      ok(res, { message: 'Left workspace' });
    } catch (err) {
      next(err);
    }
  },

  /** PATCH /workspaces/:id/members/:userId */
  async updateMemberRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { role } = updateMemberRoleSchema.parse(req.body);
      await inviteService.updateMemberRole(
        req.auth,
        req.params.id,
        req.params.userId,
        role,
      );
      ok(res, { userId: req.params.userId, role });
    } catch (err) {
      next(err);
    }
  },
};
