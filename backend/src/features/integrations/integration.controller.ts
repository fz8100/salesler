import type { Request, Response, NextFunction } from 'express';
import { ok, created, noContent } from '@/lib/response';
import { gmailService } from './gmail.service';
import { gmailConnectSchema, gmailConfigUpdateSchema } from './integration.schemas';
import { integrationRepository } from './integration.repository';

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

  async syncNow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = req.query.email as string;
      await gmailService.triggerSync(req.auth, email);
      ok(res, { message: 'Sync triggered' });
    } catch (err) {
      next(err);
    }
  },

  async getSyncLog(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = req.query.email as string;
      const limit = req.query.limit ? Number(req.query.limit) : 20;
      const events = await integrationRepository.listSyncEvents(req.auth.workspaceId, email, limit);
      ok(res, { events });
    } catch (err) {
      next(err);
    }
  },

  async updateGmailConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = req.query.email as string;
      const input = gmailConfigUpdateSchema.parse(req.body);
      await integrationRepository.updateConfig(
        req.auth.workspaceId,
        'gmail',
        req.auth.userId,
        email,
        input,
      );
      ok(res, { message: 'Config updated' });
    } catch (err) {
      next(err);
    }
  },
};
