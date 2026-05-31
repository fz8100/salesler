import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { sendViaUserSmtp } from './smtpSender';
import { emailRepository } from './email.repository';
import { sendEmailSchema, listEmailsQuerySchema } from './email.schemas';

export const emailController = {
  async sendEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = sendEmailSchema.parse(req.body);
      await sendViaUserSmtp(req.auth.workspaceId, input.fromEmail, {
        to: input.to,
        subject: input.subject,
        html: input.html,
        inReplyTo: input.inReplyTo,
      });
      ok(res, { message: 'Email sent' });
    } catch (err) {
      next(err);
    }
  },

  async listEmails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listEmailsQuerySchema.parse(req.query);
      const result = await emailRepository.list(req.auth.workspaceId, query);
      ok(res, { emails: result.items, cursor: result.cursor });
    } catch (err) {
      next(err);
    }
  },

  async getThread(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const emails = await emailRepository.listByThread(
        req.auth.workspaceId,
        req.params.threadId,
      );
      ok(res, { emails });
    } catch (err) {
      next(err);
    }
  },
};
