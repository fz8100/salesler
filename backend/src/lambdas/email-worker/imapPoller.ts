import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ImapFlow } from 'imapflow';
import { decrypt } from '@/lib/crypto';
import { ddb, TABLE } from '@/lib/ddb';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { emailService } from '@/features/email/email.service';
import { publishEvent } from '@/lib/eventbridge';
import { withRetry } from '@/lib/retry';
import { logger } from '@/lib/logger';
import { reverseTs } from '@/lib/timestamps';
import { getEffectiveLimit } from '@/constants';
import type { IntegrationRecord } from '@/features/integrations/integration.types';
import type { Tier } from '@/constants';

export async function pollAllIntegrations(): Promise<void> {
  const integrations = await integrationRepository.listByTypeForSync('gmail');

  logger.info('IMAP poller starting', { count: integrations.length });

  const results = await Promise.allSettled(
    integrations.map((integration) =>
      pollOne(integration).catch((err: unknown) => {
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

async function getWorkspaceTier(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
}

async function isWorkspaceActive(workspaceId: string): Promise<boolean> {
  // Check WebSocket connections
  const connections = await ddb.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'PK = :pk',
    ExpressionAttributeValues: { ':pk': `CHANSUB#workspace:${workspaceId}` },
    Limit: 1,
  }));
  if ((connections.Items?.length ?? 0) > 0) return true;

  // Check recent audit logs (last 15 minutes)
  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const recentAudit = await ddb.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'PK = :pk AND SK >= :sk',
    ExpressionAttributeValues: {
      ':pk': `WS#${workspaceId}`,
      ':sk': `AUDIT#${reverseTs(new Date(cutoff).getTime())}`,
    },
    Limit: 1,
  }));
  return (recentAudit.Items?.length ?? 0) > 0;
}

export async function pollOne(integration: IntegrationRecord): Promise<void> {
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
    connectionTimeout: 15000,  // 15 seconds
    socketTimeout: 30000,      // 30 seconds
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
    // Use All Mail to capture archived/labeled emails, not just INBOX.
    // Try [Gmail]/All Mail first; fall back to INBOX for non-Gmail or
    // localized Gmail folder names.
    let mailbox = '[Gmail]/All Mail';
    let lock;
    try {
      lock = await client.getMailboxLock(mailbox);
      logger.info('Opened mailbox', { mailbox, workspaceId: integration.workspaceId });
    } catch (mailboxErr) {
      logger.warn('Failed to open All Mail, falling back to INBOX', {
        workspaceId: integration.workspaceId,
        error: (mailboxErr as Error).message,
      });
      mailbox = 'INBOX';
      lock = await client.getMailboxLock(mailbox);
    }
    try {
      // Poll since last success, or configurable initial window (default 30 days)
      const initialDays = integration.initialSyncDays ?? 30;
      let since = integration.lastSuccessAt
        ? new Date(integration.lastSuccessAt)
        : new Date(Date.now() - initialDays * 24 * 3600 * 1000);

      // Enforce tier-based email history limit
      const tier = await getWorkspaceTier(integration.workspaceId);
      const maxDays = getEffectiveLimit(tier, 'email_history_days', 1);
      if (maxDays !== null) {
        const maxSince = new Date(Date.now() - maxDays * 24 * 3600 * 1000);
        if (since < maxSince) since = maxSince;
      }

      // For free tier, only poll if workspace is actively being used
      if (tier === 'free') {
        const active = await isWorkspaceActive(integration.workspaceId);
        if (!active) {
          logger.info('Skipping poll for inactive free workspace', {
            workspaceId: integration.workspaceId,
            email: integration.email,
          });
          return;
        }
      }

      const uids = await client.search({ since });

      logger.info('IMAP search results', {
        workspaceId: integration.workspaceId,
        mailbox,
        since: since.toISOString(),
        uidCount: Array.isArray(uids) ? uids.length : 0,
      });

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
      const IMAP_BATCH_LIMIT = 500;
      const batchUids = uids.slice(-IMAP_BATCH_LIMIT); // Take most recent UIDs
      if (uids.length > IMAP_BATCH_LIMIT) {
        logger.warn('IMAP UIDs capped', {
          workspaceId: integration.workspaceId,
          email: integration.email,
          totalUids: uids.length,
          batchSize: IMAP_BATCH_LIMIT,
        });
      }

      // Collect ingested email IDs for batch classification
      const ingestedEmailIds: string[] = [];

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
          { skipClassificationEvent: true },
        );
        if (result) {
          ingested++;
          if (result.direction === 'inbound') {
            ingestedEmailIds.push(result.emailId);
          }
        }
      }

      // Fire a single batch classification event for all new inbound emails,
      // instead of one event per email. This lets the ai-worker classify
      // them in batched API calls (10 per request), cutting token usage ~60%.
      if (ingestedEmailIds.length > 0) {
        await publishEvent('email.batch_classify', {
          workspaceId: integration.workspaceId,
          emailIds: ingestedEmailIds,
          integrationEmail: integration.email,
        });

        logger.info('Batch classification event published', {
          workspaceId: integration.workspaceId,
          emailCount: ingestedEmailIds.length,
        });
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
