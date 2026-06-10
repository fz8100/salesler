import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ok } from '@/lib/response';
import { proposalService } from './proposal.service';
import { signProposalSchema, declineProposalSchema } from './proposal.schemas';

// S12.07: Scroll depth tracking schema
const scrollDepthSchema = z.object({
  scrollDepth: z.number().min(0).max(100),
  timeOnPageMs: z.number().min(0),
});
import { stripDdbFields } from '@/lib/ddb';
import { quotaService } from '@/features/ai/quota.service';

// S12.06: Bot user-agent patterns to filter from view tracking
const BOT_UA_PATTERNS = [
  /bot/i, /crawl/i, /spider/i, /slurp/i, /mediapartners/i,
  /facebookexternalhit/i, /linkedinbot/i, /twitterbot/i, /whatsapp/i,
  /telegrambot/i, /discordbot/i, /slack/i, /preview/i, /fetcher/i,
  /HeadlessChrome/i, /PhantomJS/i, /Lighthouse/i, /GTmetrix/i,
  /pingdom/i, /uptimerobot/i, /statuspage/i, /curl/i, /wget/i,
  /python-requests/i, /Go-http-client/i, /axios/i, /node-fetch/i,
];

function isBot(userAgent?: string): boolean {
  if (!userAgent) return true; // No UA = likely bot
  return BOT_UA_PATTERNS.some((p) => p.test(userAgent));
}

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

      // S12.06: Filter bot views to prevent inflated analytics
      if (isBot(userAgent)) {
        ok(res, { recorded: false, reason: 'bot_filtered' });
        return;
      }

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

  // S12.07: POST /p/:token/scroll-depth
  async recordScrollDepth(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;
      const { scrollDepth, timeOnPageMs } = scrollDepthSchema.parse(req.body);

      const userAgent = req.headers['user-agent'];
      if (isBot(userAgent)) {
        ok(res, { recorded: false });
        return;
      }

      const rawIp = req.headers['x-forwarded-for'];
      const ip =
        typeof rawIp === 'string'
          ? rawIp.split(',')[0]?.trim()
          : Array.isArray(rawIp)
            ? rawIp[0]
            : req.ip;

      await proposalService.recordScrollDepth(token, {
        scrollDepth: Math.round(scrollDepth),
        timeOnPageMs: Math.round(timeOnPageMs),
        ip,
        userAgent,
      });

      ok(res, { recorded: true });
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
