import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { healthRouter } from './routes/health.routes';
import { authRouter } from './routes/auth.routes';
import { workspaceRouter } from './routes/workspace.routes';
import { inviteRouter } from './routes/invite.routes';
import { onboardingRouter } from './routes/onboarding.routes';
import { contactRouter } from './routes/contact.routes';
import { companyRouter } from './routes/company.routes';
import { dealRouter } from './routes/deal.routes';
import { integrationRouter } from './routes/integration.routes';
import { emailRouter } from './routes/email.routes';
import { proposalRouter } from './routes/proposal.routes';
import { followupRouter } from './routes/followup.routes';
import { voiceRouter } from './routes/voice.routes';
import { publicRouter } from './routes/public.routes';
import { dashboardRouter } from './routes/dashboard.routes';
import { calendarRouter } from './routes/calendar.routes';
import { slackRouter } from './routes/slack.routes';
import { extensionRouter } from './routes/extension.routes';
import { billingRouter } from './routes/billing.routes';
import { notificationRouter } from './routes/notification.routes';
import { searchRouter } from './routes/search.routes';
import { auditRouter } from './routes/audit.routes';
import { apiKeyRouter } from './routes/apiKey.routes';
import { adminRouter } from './routes/admin.routes';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { env } from '@/lib/env';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: ([env.APP_URL, env.ADMIN_URL].filter(Boolean) as string[]),
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        // Preserve raw body for webhook signature verification (Slack, Dodo)
        (req as typeof req & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());
  app.use(requestLogger);

  app.use('/health', healthRouter);
  app.use('/auth', authRouter);
  app.use('/workspaces', workspaceRouter);
  app.use('/invites', inviteRouter);
  app.use('/onboarding', onboardingRouter);
  app.use('/contacts', contactRouter);
  app.use('/companies', companyRouter);
  app.use('/deals', dealRouter);
  app.use('/integrations', integrationRouter);
  app.use('/email', emailRouter);
  app.use('/proposals', proposalRouter);
  app.use('/followup', followupRouter);
  app.use('/voice', voiceRouter);
  app.use('/p', publicRouter);
  app.use('/dashboard', dashboardRouter);
  app.use('/calendar', calendarRouter);
  app.use('/slack', slackRouter);
  app.use('/extension', extensionRouter);
  app.use('/billing', billingRouter);
  app.use('/notifications', notificationRouter);
  app.use('/search', searchRouter);
  app.use('/audit-logs', auditRouter);
  app.use('/api-keys', apiKeyRouter);
  app.use('/admin', adminRouter);

  app.use(errorHandler);
  return app;
}
