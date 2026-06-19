import { pollOne } from '@/lambdas/email-worker/imapPoller';
import { ImapFlow } from 'imapflow';
import { encrypt } from '@/lib/crypto';
import {
  ExternalServiceError,
  ConflictError,
  NotFoundError,
  TierLimitError,
  ValidationError,
} from '@/lib/errors';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rateLimit';
import { integrationRepository } from './integration.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { GmailConnectInput } from './integration.schemas';
import type { IntegrationRecord } from './integration.types';

// Tier limits for Gmail accounts (Team limit is per seat — resolved at check time)
const GMAIL_TIER_LIMITS: Record<string, number> = {
  free: 1,
  solo: 3,
  team: 5,  // per seat — multiplied by seat count at check time
};

interface TestResult {
  success: boolean;
  messagesFound?: number;
  errorCode?: 'auth_failed' | 'imap_disabled' | 'connection_failed' | 'unknown';
  errorMessage?: string;
}

export const gmailService = {
  /**
   * Test IMAP connection without saving. Returns message count on success.
   */
  async testConnection(input: GmailConnectInput, ctx?: AuthContext): Promise<TestResult> {
    if (ctx?.workspaceId) {
      await checkRateLimit(`testConn:${ctx.workspaceId}`, 10, 60);
    }

    const client = new ImapFlow({
      host: 'imap.gmail.com',
      port: 993,
      secure: true,
      auth: { user: input.email, pass: input.appPassword },
      logger: false,
      connectionTimeout: 15000,  // 15 seconds
      socketTimeout: 30000,      // 30 seconds
    });

    try {
      await client.connect();

      // Count messages in inbox to confirm access
      const lock = await client.getMailboxLock('INBOX');
      let messagesFound = 0;
      try {
        const mailbox = client.mailbox;
        messagesFound = mailbox && typeof mailbox === 'object' ? (mailbox.exists ?? 0) : 0;
      } finally {
        lock.release();
      }

      await client.logout();
      return { success: true, messagesFound };
    } catch (err) {
      const message = (err as Error).message ?? '';
      const lower = message.toLowerCase();

      if (lower.includes('auth') || lower.includes('login') || lower.includes('credentials')) {
        return {
          success: false,
          errorCode: 'auth_failed',
          errorMessage: 'Authentication failed. Check your email and app password.',
        };
      }
      if (lower.includes('imap') || lower.includes('disabled')) {
        return {
          success: false,
          errorCode: 'imap_disabled',
          errorMessage: 'IMAP is not enabled on this Gmail account.',
        };
      }

      logger.warn('Gmail IMAP test failed with unknown error', { email: input.email }, err);
      return {
        success: false,
        errorCode: 'connection_failed',
        errorMessage: 'Could not connect to Gmail servers.',
      };
    }
  },

  async connect(ctx: AuthContext, input: GmailConnectInput): Promise<IntegrationRecord> {
    // Check tier limit
    const existingIntegrations = await integrationRepository.listByWorkspaceAndUser(
      ctx.workspaceId,
      ctx.userId,
      'gmail',
    );
    const connectedCount = existingIntegrations.filter((i) => i.status === 'connected').length;
    let limit = GMAIL_TIER_LIMITS[ctx.tier] ?? 1;
    // Team tier: per-seat limit — multiply by seat count
    if (ctx.tier === 'team') {
      const { membershipRepository } = await import('@/features/workspaces/membership.repository');
      const seatCount = await membershipRepository.countMembers(ctx.workspaceId);
      limit = limit * Math.max(seatCount, 2);
    }
    if (connectedCount >= limit) {
      throw new TierLimitError(
        `Your ${ctx.tier} plan allows ${limit} Gmail account${limit === 1 ? '' : 's'}. Upgrade to connect more.`,
      );
    }

    // Check if already connected with this email
    const existing = await integrationRepository.get(
      ctx.workspaceId,
      'gmail',
      ctx.userId,
      input.email,
    );
    if (existing && existing.status === 'connected') {
      throw new ConflictError('Gmail account already connected');
    }

    // Verify credentials by testing connection first
    const testResult = await this.testConnection(input);
    if (!testResult.success) {
      throw new ExternalServiceError(
        testResult.errorMessage ?? 'Gmail IMAP verification failed',
      );
    }

    // Encrypt and store
    const now = new Date().toISOString();
    const integration: IntegrationRecord = {
      workspaceId: ctx.workspaceId,
      type: 'gmail',
      userId: ctx.userId,
      email: input.email,
      status: 'connected',
      encryptedCredentials: encrypt(
        JSON.stringify({ email: input.email, appPassword: input.appPassword }),
      ),
      consecutiveFailures: 0,
      initialSyncDays: ctx.tier === 'free' ? 30 : 90,
      connectedAt: now,
      connectedBy: ctx.userId,
      createdAt: now,
      updatedAt: now,
    };

    await integrationRepository.upsert(integration);
    logger.info('Gmail connected', { workspaceId: ctx.workspaceId, email: input.email });

    // Return without credentials
    return { ...integration, encryptedCredentials: undefined };
  },

  async disconnect(ctx: AuthContext, email: string): Promise<void> {
    if (!email) {
      throw new ValidationError('Email is required');
    }

    const existing = await integrationRepository.get(
      ctx.workspaceId,
      'gmail',
      ctx.userId,
      email,
    );
    if (!existing || existing.status === 'disconnected') {
      throw new NotFoundError('Gmail integration not found');
    }

    await integrationRepository.markDisconnected(
      ctx.workspaceId,
      'gmail',
      ctx.userId,
      email,
    );

    logger.info('Gmail disconnected', { workspaceId: ctx.workspaceId, email });
  },

  async triggerSync(ctx: AuthContext, email: string): Promise<void> {
    if (!email) {
      throw new ValidationError('Email is required');
    }

    const existing = await integrationRepository.get(ctx.workspaceId, 'gmail', ctx.userId, email);
    if (!existing || existing.status !== 'connected') {
      throw new NotFoundError('Active Gmail integration not found');
    }

    // Poll the integration directly instead of publishing an orphan EventBridge event
    try {
      await pollOne(existing);
      logger.info('Manual sync completed', { workspaceId: ctx.workspaceId, email });
    } catch (err: unknown) {
      logger.error('Manual sync failed', { workspaceId: ctx.workspaceId, email, err });
      throw new ExternalServiceError('gmail', (err as Error).message ?? 'Sync failed');
    }
  },

  async getStatus(ctx: AuthContext): Promise<
    (Omit<IntegrationRecord, 'encryptedCredentials' | 'status'> & { status: string })[]
  > {
    const integrations = await integrationRepository.listByWorkspaceAndUser(
      ctx.workspaceId,
      ctx.userId,
      'gmail',
    );

    // Strip encrypted credentials and map internal status to API status.
    // Backend stores 'connected' but the API contract uses 'active'.
    return integrations.map((i) => {
      const { encryptedCredentials: _, ...rest } = i;
      return { ...rest, status: i.status === 'connected' ? 'active' : i.status };
    });
  },
};
