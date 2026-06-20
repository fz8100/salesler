import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { billingService } from './billing.service';
import { dodoEventService } from './dodoEvent.service';
import { z } from 'zod';
import { checkoutSchema, cancelSchema, changeCycleSchema, invoiceListSchema } from './billing.schemas';

const downgradeSchema = z.object({
  tier: z.enum(['solo', 'free']),
});

export const billingController = {
  async getSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.getSubscription(req.auth.workspaceId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async createCheckout(req: Request, res: Response, next: NextFunction) {
    try {
      const body = checkoutSchema.parse(req.body);
      const data = await billingService.createCheckout(
        req.auth.workspaceId,
        req.auth.userId,
        body.tier,
        body.billingCycle,
        body.seatCount,
      );
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async createPortalSession(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.createPortalSession(req.auth.workspaceId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async cancelSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const body = cancelSchema.parse(req.body);
      const data = await billingService.cancelSubscription(
        req.auth.workspaceId,
        body.reason,
        body.feedback,
      );
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async reactivateSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.reactivateSubscription(req.auth.workspaceId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async changeBillingCycle(req: Request, res: Response, next: NextFunction) {
    try {
      const body = changeCycleSchema.parse(req.body);
      const data = await billingService.changeBillingCycle(req.auth.workspaceId, body.billingCycle);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  // G9: Downgrade subscription to a lower tier
  async downgradeSubscription(req: Request, res: Response, next: NextFunction) {
    try {
      const body = downgradeSchema.parse(req.body);
      const data = await billingService.downgradeSubscription(req.auth.workspaceId, body.tier);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async addSeat(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.addSeat(req.auth.workspaceId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async removeSeat(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.removeSeat(req.auth.workspaceId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  async listInvoices(req: Request, res: Response, next: NextFunction) {
    try {
      const query = invoiceListSchema.parse(req.query);
      const data = await billingService.listInvoices(req.auth.workspaceId, query.limit, query.cursor);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  // GAP-46: Start 14-day Solo trial
  async startTrial(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.startTrial(req.auth.workspaceId, req.auth.userId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  // GAP-48: Extend trial by 7 days
  async extendTrial(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await billingService.extendTrial(req.auth.workspaceId);
      ok(res, data);
      return;
    } catch (err) { return next(err); }
  },

  /** Dodo webhook handler — raw body, signature verified */
  async handleWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const rawBody = ((req as Request & { rawBody?: Buffer }).rawBody ?? req.body as Buffer).toString('utf8');
      const headers: Record<string, string> = {};
      for (const [key, val] of Object.entries(req.headers)) {
        if (typeof val === 'string') headers[key] = val;
      }

      const { eventId, payload } = dodoEventService.verifyAndParse(rawBody, headers);

      // Acknowledge fast
      res.status(200).json({ received: true });

      // Process asynchronously
      dodoEventService.process(eventId, payload).catch(() => {
        // Already logged inside process()
      });
    } catch (err) { return next(err); }
  },
};
