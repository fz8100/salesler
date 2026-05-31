import type { ScheduledEvent, EventBridgeEvent } from 'aws-lambda';
import { pollAllIntegrations } from './imapPoller';
import { logger } from '@/lib/logger';

interface EmailSendDetail {
  workspaceId: string;
  integrationEmail: string;
  to: string;
  subject: string;
  html: string;
  inReplyTo?: string;
}

export async function handler(
  event: ScheduledEvent | EventBridgeEvent<'email.send', EmailSendDetail>,
): Promise<void> {
  try {
    if ('detail-type' in event && event['detail-type'] === 'email.send') {
      // Handle outbound email send via EventBridge
      const { sendViaUserSmtp } = await import('@/features/email/smtpSender');
      const detail = event.detail as EmailSendDetail;
      await sendViaUserSmtp(detail.workspaceId, detail.integrationEmail, {
        to: detail.to,
        subject: detail.subject,
        html: detail.html,
        inReplyTo: detail.inReplyTo,
      });
      logger.info('Email sent via SMTP', {
        workspaceId: detail.workspaceId,
        to: detail.to,
      });
    } else {
      // Scheduled poll — run IMAP poller for all connected integrations
      await pollAllIntegrations();
    }
  } catch (err) {
    logger.error('Email worker failed', err);
    throw err;
  }
}
