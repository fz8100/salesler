import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { env } from './env';
import { logger } from './logger';
import { sesService as sesTemplates } from './ses.templates';

const ses = new SESClient({ region: env.AWS_REGION });

const FROM_EMAIL = env.FROM_EMAIL ?? `noreply@${new URL(env.APP_URL).hostname}`;
// S19.13: Separate sender for notification emails (falls back to general FROM_EMAIL)
const NOTIFICATION_FROM_EMAIL = env.NOTIFICATION_FROM_EMAIL ?? FROM_EMAIL;

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

export const sesService = {
  NOTIFICATION_FROM_EMAIL,

  async sendEmail({ to, subject, html, from }: SendEmailParams): Promise<void> {
    try {
      await ses.send(
        new SendEmailCommand({
          Source: from ?? FROM_EMAIL,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: { Html: { Data: html, Charset: 'UTF-8' } },
          },
        }),
      );
      logger.info('Email sent', { to, subject });
    } catch (err) {
      // In dev/sandbox mode, SES may fail for unverified recipients.
      // Log but don't throw — auth flows should still complete.
      logger.error('Failed to send email', err, { to, subject });
      if (env.STAGE === 'prod') throw err;
    }
  },

  templates: sesTemplates.templates,
};
