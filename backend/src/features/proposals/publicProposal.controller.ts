import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { proposalService } from './proposal.service';
import { signProposalSchema, declineProposalSchema } from './proposal.schemas';
import { stripDdbFields } from '@/lib/ddb';
import { quotaService } from '@/features/ai/quota.service';

export const publicProposalController = {
  // GET /p/:token
  async getProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;
      const { proposal, share } = await proposalService.getProposalByToken(token);

      // Strip internal DDB fields before returning to public caller
      const sanitized = stripDdbFields(proposal as unknown as Record<string, unknown>);

      // Remove fields that should never be public
      const {
        brief: _brief,
        aiCostCents: _aiCostCents,
        aiModel: _aiModel,
        generationError: _generationError,
        _search: __search,
        ...publicProposal
      } = sanitized as Record<string, unknown>;

      ok(res, {
        proposal: publicProposal,
        expiresAt: share.expiresAt,
        recipientName: share.recipientName,
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /p/:token/view-event
  async recordView(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;

      // Extract client IP — support proxied requests
      const rawIp = req.headers['x-forwarded-for'];
      const ip =
        typeof rawIp === 'string'
          ? rawIp.split(',')[0]?.trim()
          : Array.isArray(rawIp)
            ? rawIp[0]
            : req.ip;

      const userAgent = req.headers['user-agent'];
      const referrer =
        typeof req.headers['referer'] === 'string' ? req.headers['referer'] : undefined;

      await proposalService.recordViewEvent(
        token,
        ip,
        userAgent,
        referrer,
      );

      ok(res, { recorded: true });
    } catch (err) {
      next(err);
    }
  },

  // POST /p/:token/sign
  async signProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;
      const input = signProposalSchema.parse(req.body);

      // Resolve the share to get workspaceId, then enforce tier gate
      const { share } = await proposalService.getProposalByToken(token);
      await quotaService.checkESignatureAllowed(share.workspaceId);

      const rawIp = req.headers['x-forwarded-for'];
      const ip =
        typeof rawIp === 'string'
          ? rawIp.split(',')[0]?.trim()
          : Array.isArray(rawIp)
            ? rawIp[0]
            : req.ip;

      const userAgent = req.headers['user-agent'];

      const result = await proposalService.acceptProposal(
        token,
        {
          name: input.name,
          email: input.email,
          title: input.title,
          signatureBase64: input.signatureBase64,
          agreed: input.agreed,
        },
        ip,
        userAgent,
      );

      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // POST /p/:token/decline
  async declineProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;
      const input = declineProposalSchema.parse(req.body);

      const result = await proposalService.declineProposal(token, input.reason);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },
};
