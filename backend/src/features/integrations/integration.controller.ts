import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { gmailService } from './gmail.service';
import { gmailConnectSchema } from './integration.schemas';

export const integrationController = {
  async testGmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = gmailConnectSchema.parse(req.body);
      const result = await gmailService.testConnection(input, req.auth);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async connectGmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = gmailConnectSchema.parse(req.body);
      const integration = await gmailService.connect(req.auth, input);
      created(res, integration);
    } catch (err) {
      next(err);
    }
  },

  async disconnectGmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = req.query.email as string;
      await gmailService.disconnect(req.auth, email);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async getGmailStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const integrations = await gmailService.getStatus(req.auth);
      ok(res, { integrations });
    } catch (err) {
      next(err);
    }
  },
};
