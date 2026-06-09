import type { Request, Response, NextFunction } from 'express';
import { ulid } from 'ulid';
import { z } from 'zod';
import { ok } from '@/lib/response';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { sendViaUserSmtp } from './smtpSender';
import { emailRepository } from './email.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
import { onboardingAnalyticsService } from '@/features/onboarding/analytics.service';
import { sendEmailSchema, listEmailsQuerySchema, updateEmailSchema } from './email.schemas';

const feedbackSchema = z.object({
  correctedClass: z.enum(['sales', 'not_sales']),
});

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

      // Record deal activity if dealId was provided (e.g. from followup modal)
      if (input.dealId) {
        activityRepository.create({
          activityId: ulid(),
          dealId: input.dealId,
          workspaceId: req.auth.workspaceId,
          type: 'email_sent',
          title: `Follow-up sent to ${input.to}`,
          description: input.subject,
          metadata: { to: input.to, fromEmail: input.fromEmail },
          userId: req.auth.userId,
          createdAt: new Date().toISOString(),
        }).catch((err) => logger.warn('Failed to record email_sent activity', { err }));
      }

      // Fix 5.7: Track aha moment (fire-and-forget)
      onboardingAnalyticsService
        .recordAhaMoment(req.auth.userId, 'first_email_sent', { to: input.to })
        .catch((err) => logger.warn('Failed to record aha moment', { err }));

      ok(res, { message: 'Email sent' });
    } catch (err) {
      next(err);
    }
  },

  async listEmails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listEmailsQuerySchema.parse(req.query);
      const result = await emailRepository.list(req.auth.workspaceId, {
        limit: query.limit,
        cursor: query.cursor,
        unread: query.unread,
        linked: query.linked,
        search: query.q,
        isSalesEmail: query.isSalesEmail,
      });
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

  async updateEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateEmailSchema.parse(req.body);
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }

      if (input.isRead !== undefined) {
        await emailRepository.markRead(req.auth.workspaceId, email.SK, input.isRead);
      }

      if (input.dealId !== undefined) {
        await emailRepository.linkToDeal(req.auth.workspaceId, email.SK, input.dealId);
      }

      ok(res, { message: 'Email updated' });
    } catch (err) {
      next(err);
    }
  },

  async getEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }
      ok(res, email);
    } catch (err) {
      next(err);
    }
  },

  async submitFeedback(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { correctedClass } = feedbackSchema.parse(req.body);
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }

      await emailClassificationService.storeFeedback({
        workspaceId: req.auth.workspaceId,
        emailMessageId: email.messageId,
        // For now, treat any correction as flipping the class
        originalClassification: correctedClass === 'sales' ? 'not_sales' : 'sales',
        userCorrection: correctedClass,
        userId: req.auth.userId,
      });

      ok(res, { success: true });
    } catch (err) {
      if (err instanceof z.ZodError) {
        next(new ValidationError('Invalid feedback', err.errors));
        return;
      }
      next(err);
    }
  },
};
