import type { Tier } from '@/constants';

export interface AuditLogEntry {
  auditLogId: string;
  workspaceId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  eventType: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
  humanDescription?: string;
  timestamp: string;
  expiresAt?: number;
}

export interface AuditEvent {
  workspaceId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  eventType: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

/** Events that must be written synchronously (security-critical) */
const CRITICAL_EVENTS = new Set([
  'auth.login',
  'auth.login_failed',
  'auth.logout',
  'auth.password_changed',
  'auth.password_reset_completed',
  'auth.session_revoked',
  'member.removed',
  'member.role_changed',
  'workspace.deleted',
  'billing.tier_changed',
  'billing.cancelled',
]);

export function isCriticalEvent(eventType: string): boolean {
  return CRITICAL_EVENTS.has(eventType);
}

/** Audit log TTL in seconds by tier */
export const AUDIT_TTL_SECONDS: Record<Tier, number> = {
  free: 7 * 24 * 60 * 60,
  solo: 30 * 24 * 60 * 60,
  pro: 90 * 24 * 60 * 60,
  team: 365 * 24 * 60 * 60,
};
