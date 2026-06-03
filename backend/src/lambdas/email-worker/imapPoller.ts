import { ImapFlow } from 'imapflow';
import { decrypt } from '@/lib/crypto';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { emailService } from '@/features/email/email.service';
import { withRetry } from '@/lib/retry';
import { logger } from '@/lib/logger';
import type { IntegrationRecord } from '@/features/integrations/integration.types';

export async function pollAllIntegrations(): Promise<void> {
  const integrations = await integrationRepository.listByType('gmail');

  logger.info('IMAP poller starting', { count: integrations.length });

  const results = await Promise.allSettled(
    integrations.map((integration) =>
      pollOne(integration).catch((err) => {
        logger.error('IMAP poll failed for integration', err, {
          workspaceId: integration.workspaceId,
          email: integration.email,
        });
      }),
    ),
  );

  const succeeded = results.filter((r) => r.status === 'fulfilled').length;
  const failed = results.filter((r) => r.status === 'rejected').length;
  logger.info('IMAP poller complete', { succeeded, failed, total: integrations.length });
}

async function pollOne(integration: IntegrationRecord): Promise<void> {
  if (!integration.encryptedCredentials) {
    logger.warn('Integration missing credentials', {
      workspaceId: integration.workspaceId,
      email: integration.email,
    });
    return;
  }

  const { email, appPassword } = JSON.parse(decrypt(integration.encryptedCredentials)) as {
    email: string;
    appPassword: string;
  };

  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: { user: email, pass: appPassword },
    logger: false,
  });

  try {
    await withRetry(() => client.connect(), { maxAttempts: 2 });
  } catch (err) {
    const failures = await integrationRepository.recordFailure(
      integration.workspaceId,
      'gmail',
      integration.userId,
      integration.email,
      (err as Error).message ?? 'IMAP connection failed',
    );

    if (failures >= 5) {
      logger.warn('Integration marked as error after 5 failures', {
        workspaceId: integration.workspaceId,
        email: integration.email,
      });
    }
    return;
  }

  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      // Poll since last success, or last 30 days for first run
      const since = integration.lastSuccessAt
        ? new Date(integration.lastSuccessAt)
        : new Date(Date.now() - 30 * 24 * 3600 * 1000);

      const uids = await client.search({ since });

      if (!uids || uids.length === 0) {
        await integrationRepository.recordSuccess(
          integration.workspaceId,
          'gmail',
          integration.userId,
          integration.email,
        );
        return;
      }

      // H-36: Cap IMAP fetch batch to prevent memory exhaustion on large mailboxes
      const IMAP_BATCH_LIMIT = 100;
      const batchUids = uids.slice(-IMAP_BATCH_LIMIT); // Take most recent UIDs
      if (uids.length > IMAP_BATCH_LIMIT) {
        logger.warn('IMAP UIDs capped', {
          workspaceId: integration.workspaceId,
          email: integration.email,
          totalUids: uids.length,
          batchSize: IMAP_BATCH_LIMIT,
        });
      }

      let ingested = 0;
      for await (const message of client.fetch(batchUids, { envelope: true, source: true })) {
        const result = await emailService.ingestEmail(
          integration.workspaceId,
          integration.email,
          message as unknown as {
            envelope: {
              messageId?: string;
              from?: Array<{ address?: string; name?: string }>;
              to?: Array<{ address?: string; name?: string }>;
              cc?: Array<{ address?: string; name?: string }>;
              subject?: string;
              date?: Date;
              inReplyTo?: string;
            };
            source: Buffer;
          },
        );
        if (result) ingested++;
      }

      await integrationRepository.recordSuccess(
        integration.workspaceId,
        'gmail',
        integration.userId,
        integration.email,
      );

      logger.info('IMAP poll completed', {
        workspaceId: integration.workspaceId,
        email: integration.email,
        ingested,
      });
    } finally {
      lock.release();
    }
  } catch (err) {
    await integrationRepository.recordFailure(
      integration.workspaceId,
      'gmail',
      integration.userId,
      integration.email,
      (err as Error).message ?? 'IMAP poll error',
    );
    throw err;
  } finally {
    await client.logout();
  }
}
