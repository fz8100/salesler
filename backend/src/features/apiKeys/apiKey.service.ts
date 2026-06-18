import { randomBytes, createHash } from 'node:crypto';
import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, AuthenticationError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { apiKeyRepository } from './apiKey.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { ApiKeyRecord } from './apiKey.types';

const DEFAULT_SCOPES = [
  'contacts:read',
  'contacts:write',
  'deals:read',
  'deals:write',
  'extension:read',
  'extension:write',
];

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

export const apiKeyService = {
  async createKey(
    ctx: AuthContext,
    input: { name: string; expiresInDays?: number },
  ): Promise<{ key: Omit<ApiKeyRecord, 'tokenHash'>; rawToken: string }> {
    const keyId = `ak_${ulid()}`;
    const rawHex = randomBytes(32).toString('hex');
    const rawToken = `apikey_${rawHex}`;
    const tokenHash = hashToken(rawToken);
    const prefix = rawToken.slice(0, 14); // "apikey_" + first 7 hex
    const now = new Date().toISOString();
    const expiresInDays = input.expiresInDays ?? 90; // Default 90-day expiry
    const expiresAt = Math.floor((Date.now() + expiresInDays * 24 * 3600 * 1000) / 1000);

    const record: ApiKeyRecord = {
      keyId,
      workspaceId: ctx.workspaceId,
      name: input.name,
      tokenHash,
      prefix,
      scopes: DEFAULT_SCOPES,
      createdBy: ctx.userId,
      tier: ctx.tier,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await apiKeyRepository.create(record);

    auditLog(ctx, {
      eventType: 'apiKey.created',
      entityType: 'apiKey',
      entityId: keyId,
      metadata: { keyName: input.name },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('API key created', { keyId, workspaceId: ctx.workspaceId });

    const { tokenHash: _hash, ...safeRecord } = record;
    return { key: safeRecord, rawToken };
  },

  async listKeys(
    ctx: AuthContext,
    limit: number,
  ): Promise<Omit<ApiKeyRecord, 'tokenHash'>[]> {
    const keys = await apiKeyRepository.listByWorkspace(ctx.workspaceId, limit);

    return keys
      .filter((k) => !k.revokedAt)
      .map(({ tokenHash: _hash, ...rest }) => rest);
  },

  async revokeKey(ctx: AuthContext, keyId: string): Promise<void> {
    const key = await apiKeyRepository.getById(ctx.workspaceId, keyId);
    if (!key) throw new NotFoundError('API key not found');
    if (key.revokedAt) throw new NotFoundError('API key already revoked');

    const now = new Date().toISOString();
    await apiKeyRepository.revoke(ctx.workspaceId, keyId, key.tokenHash, now);

    auditLog(ctx, {
      eventType: 'apiKey.revoked',
      entityType: 'apiKey',
      entityId: keyId,
      metadata: { keyName: key.name },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('API key revoked', { keyId, workspaceId: ctx.workspaceId });
  },

  /** Resolve API key from hash — used by auth middleware */
  async resolveFromHash(tokenHash: string): Promise<ApiKeyRecord> {
    const key = await apiKeyRepository.getByHash(tokenHash);
    if (!key || key.revokedAt) throw new AuthenticationError();
    // Check expiration (expiresAt is Unix seconds)
    if (key.expiresAt && key.expiresAt < Math.floor(Date.now() / 1000)) {
      throw new AuthenticationError('API key has expired');
    }
    return key;
  },
};
