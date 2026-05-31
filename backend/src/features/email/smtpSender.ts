import nodemailer from 'nodemailer';
import { decrypt } from '@/lib/crypto';
import { NotFoundError, ExternalServiceError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { integrationRepository } from '@/features/integrations/integration.repository';

interface SendOptions {
  to: string;
  subject: string;
  html: string;
  inReplyTo?: string;
}

export async function sendViaUserSmtp(
  workspaceId: string,
  integrationEmail: string,
  opts: SendOptions,
): Promise<void> {
  // Find the integration for this email across all users in the workspace
  const integrations = await integrationRepository.listByWorkspace(workspaceId, 'gmail');
  const integration = integrations.find((i) => i.email === integrationEmail);

  if (!integration || !integration.encryptedCredentials) {
    throw new NotFoundError('Gmail integration not found for this email');
  }

  const { email, appPassword } = JSON.parse(decrypt(integration.encryptedCredentials)) as {
    email: string;
    appPassword: string;
  };

  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: email, pass: appPassword },
  });

  try {
    await transport.sendMail({
      from: email,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      ...(opts.inReplyTo
        ? { inReplyTo: opts.inReplyTo, references: opts.inReplyTo }
        : {}),
    });

    logger.info('SMTP email sent', { from: email, to: opts.to });
  } catch (err) {
    logger.error('SMTP send failed', err, { from: email, to: opts.to });
    throw new ExternalServiceError('SMTP send failed');
  } finally {
    transport.close();
  }
}
