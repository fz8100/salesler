import { ulid } from 'ulid';
import { publishEvent } from '@/lib/eventbridge';
import { logger } from '@/lib/logger';
import { AuthorizationError } from '@/lib/errors';
import { AUDIT_TTL_SECONDS, isCriticalEvent } from './audit.types';
import { auditRepository } from './audit.repository';
import { describeAuditEvent } from './audit.descriptions';
import type { AuthContext } from '@/features/auth/auth.types';
import type { Tier } from '@/constants';
import type { AuditEvent, AuditLogEntry } from './audit.types';

function buildEntry(event: AuditEvent, tier: Tier): AuditLogEntry {
  const now = new Date().toISOString();
  const ttlSeconds = AUDIT_TTL_SECONDS[tier] ?? AUDIT_TTL_SECONDS.free;
  const entry: AuditLogEntry = {
    auditLogId: `log_${ulid()}`,
    workspaceId: event.workspaceId,
    userId: event.userId,
    userName: event.userName,
    userEmail: event.userEmail,
    eventType: event.eventType,
    entityType: event.entityType,
    entityId: event.entityId,
    ipAddress: event.ipAddress,
    userAgent: event.userAgent,
    sessionId: event.sessionId,
    metadata: event.metadata,
    timestamp: now,
    expiresAt: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  entry.humanDescription = describeAuditEvent(entry);
  return entry;
}

/**
 * Log an audit event. Critical security events are written synchronously;
 * high-volume events are published to EventBridge for async processing.
 */
export async function auditLog(
  ctx: AuthContext,
  event: Omit<AuditEvent, 'workspaceId' | 'userId'> & {
    ipAddress?: string;
    userAgent?: string;
    userName?: string;
    userEmail?: string;
  },
): Promise<void> {
  const fullEvent: AuditEvent = {
    workspaceId: ctx.workspaceId,
    userId: ctx.userId,
    sessionId: ctx.sessionId,
    ...event,
  };
  const entry = buildEntry(fullEvent, ctx.tier as Tier);

  if (isCriticalEvent(event.eventType)) {
    try {
      await auditRepository.create(entry);
      // Also write to user activity log for auth events
      if (event.eventType.startsWith('auth.')) {
        await auditRepository.createUserActivity(ctx.userId, entry);
      }
    } catch (err) {
      logger.error('Failed to write critical audit log', { eventType: event.eventType, error: err });
    }
  } else {
    try {
      const detail: Record<string, unknown> = { ...entry };
      await publishEvent('audit.log', detail);
    } catch (err) {
      logger.error('Failed to publish audit event', { eventType: event.eventType, error: err });
    }
  }
}

export const auditService = {
  async listLogs(
    ctx: AuthContext,
    opts: {
      limit?: number;
      cursor?: string;
      userId?: string;
      eventType?: string;
      entityType?: string;
      entityId?: string;
    },
  ) {
    if (ctx.role !== 'owner') {
      throw new AuthorizationError('Owner role required to view audit logs');
    }
    return auditRepository.list(ctx.workspaceId, opts);
  },

  async exportCsv(
    ctx: AuthContext,
    opts: {
      userId?: string;
      eventType?: string;
      entityType?: string;
      entityId?: string;
    },
  ): Promise<string> {
    const { items } = await auditRepository.list(ctx.workspaceId, { ...opts, limit: 200 });
    const header = 'Timestamp,User,Event,Entity Type,Entity ID,Description,IP Address';
    const rows = items.map((log) => {
      const desc = log.humanDescription ?? describeAuditEvent(log);
      return [
        log.timestamp,
        log.userName ?? log.userId,
        log.eventType,
        log.entityType ?? '',
        log.entityId ?? '',
        `"${desc.replace(/"/g, '""')}"`,
        log.ipAddress ?? '',
      ].join(',');
    });
    return [header, ...rows].join('\n');
  },

  async getUserActivity(userId: string, opts: { limit?: number; cursor?: string } = {}) {
    return auditRepository.listByUser(userId, opts);
  },
};
