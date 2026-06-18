import type { Request, Response, NextFunction } from 'express';
import { ulid } from 'ulid';
import { z } from 'zod';
import { ok } from '@/lib/response';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { canUseFeature } from '@/constants';
import type { Tier } from '@/constants';
import { sendViaUserSmtp } from './smtpSender';
import { emailRepository } from './email.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
import { onboardingAnalyticsService } from '@/features/onboarding/analytics.service';
import { sendEmailSchema, listEmailsQuerySchema, updateEmailSchema, snoozeEmailSchema, createDealFromEmailSchema } from './email.schemas';
import { dealService } from '@/features/deals/deal.service';
import { dealExtractionService } from '@/features/ai/dealExtraction.service';
import { dealRepository } from '@/features/deals/deal.repository';
import { getSignedDownloadUrl } from '@/lib/s3';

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
        }).catch((err: unknown) => { logger.warn('Failed to record email_sent activity', { err }); });
      }

      // Fix 5.7: Track aha moment (fire-and-forget)
      onboardingAnalyticsService
        .recordAhaMoment(req.auth.userId, 'first_email_sent', { to: input.to })
        .catch((err: unknown) => { logger.warn('Failed to record aha moment', { err }); });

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
        sortBy: query.sortBy,
        sortOrder: query.sortOrder,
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

  async archiveEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }
      await emailRepository.archive(req.auth.workspaceId, email.SK);
      ok(res, { message: 'Email archived' });
    } catch (err) {
      next(err);
    }
  },

  async getAttachment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }

      const attachment = email.attachments?.find((a) => a.attachmentId === req.params.attachmentId);
      if (!attachment) {
        throw new NotFoundError('Attachment not found');
      }

      const signedUrl = await getSignedDownloadUrl(attachment.s3Key);
      ok(res, { url: signedUrl });
    } catch (err) {
      next(err);
    }
  },

  async snoozeEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { until } = snoozeEmailSchema.parse(req.body);
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }
      await emailRepository.snooze(req.auth.workspaceId, email.SK, until);
      ok(res, { message: 'Email snoozed' });
    } catch (err) {
      next(err);
    }
  },

  async unlinkDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }
      await emailRepository.linkToDeal(req.auth.workspaceId, email.SK, null);
      ok(res, { message: 'Deal unlinked' });
    } catch (err) {
      next(err);
    }
  },

  async createDealFromEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createDealFromEmailSchema.parse(req.body);
      const email = await emailRepository.getById(req.auth.workspaceId, req.params.id);
      if (!email) {
        throw new NotFoundError('Email not found');
      }

      const dealName = input.name || email.subject || 'Deal from email';
      const deal = await dealService.createDeal(req.auth, {
        name: dealName,
        value: 0,
        stage: input.stage || 'new',
        contactName: email.fromName || email.from,
        tags: [],
      });

      // Link the email to the new deal (include deal name for inbox display)
      await emailRepository.linkToDeal(req.auth.workspaceId, email.SK, deal.dealId, deal.name);

      ok(res, { deal });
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
        originalClassification: correctedClass === 'sales' ? 'not_sales' : 'sales',
        userCorrection: correctedClass,
        userId: req.auth.userId,
      });

      // S11.06: Mark-as-sales → trigger deal extraction (Solo+ only)
      if (correctedClass === 'sales' && email.direction === 'inbound' && canUseFeature(req.auth.tier as Tier, 'auto_built_pipeline')) {
        dealExtractionService.extractAndCreateDeal({
          workspaceId: req.auth.workspaceId,
          emailId: email.emailId,
          messageId: email.messageId,
          threadId: email.threadId,
          from: email.from,
          fromName: email.fromName,
          subject: email.subject,
          bodyText: email.bodyText,
          integrationEmail: email.integrationEmail,
        }).then((deal) => {
          if (deal) {
            logger.info('Deal created from feedback correction', {
              workspaceId: req.auth.workspaceId,
              dealId: deal.dealId,
              emailId: email.emailId,
            });
          }
        }).catch((err: unknown) => {
          logger.warn('Deal extraction from feedback failed', { err, emailId: email.emailId });
        });
      }

      // S11.07: Mark-as-not-sales → archive linked auto-created deal
      if (correctedClass === 'not_sales' && email.dealId) {
        const linkedDeal = await dealRepository.getById(req.auth.workspaceId, email.dealId);
        if (linkedDeal && linkedDeal.source === 'auto_email' && !linkedDeal.userArchived) {
          dealRepository.update(req.auth.workspaceId, email.dealId, {
            userArchived: true,
            updatedAt: new Date().toISOString(),
          }).catch((err: unknown) => {
            logger.warn('Failed to archive deal from feedback', { err, dealId: email.dealId });
          });
        }
      }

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
